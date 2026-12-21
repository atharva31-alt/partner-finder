const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const request = require('supertest');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
delete process.env.GOOGLE_CLIENT_ID;
const api = request(require('../app'));
const Match = require('../models/Match');
const Message = require('../models/Message');
const User = require('../models/User');
const password = 'fixture-only';
const profile = (name) => ({ name, username: name, email: name + '@example.test', password });
const register = async (name) => (await api.post('/api/auth/register').send(profile(name)).expect(201)).body;
const call = (account, method, path) => api[method]('/api/' + path).auth(account.token, { type: 'bearer' });
const event = {
  title: 'Practice',
  sport: 'Tennis',
  venue: 'Court',
  slots: '2',
  time: new Date(Date.now() + 3600000).toISOString(),
};
let db, host, a, b;
before(
  async () => {
    db = await MongoMemoryReplSet.create({
      binary: {
        version: '8.2.11',
        downloadDir: require('node:path').resolve(__dirname, '../node_modules/.cache/test-mongodb'),
      },
      replSet: { count: 1, ip: '127.0.0.1' },
    });
    await mongoose.connect(db.getUri('partner_test'));
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    [host, a, b] = await Promise.all(['owner', 'alpha', 'bravo'].map(register));
  },
  { timeout: 300000 },
);
after(async () => {
  await mongoose.disconnect();
  await db?.stop();
});

async function create() {
  const { body } = await call(host, 'post', 'matches').send(event).expect(201);
  assert.deepEqual(
    body.players.map((p) => p._id),
    [host.user.id],
  );
  assert.equal(body.slots, 2);
  return 'matches/' + body._id;
}
test('registration hashes the password and rejects duplicates', async () => {
  assert.ok(!('password' in host.user));
  const stored = await User.findById(host.user.id).select('+password');
  assert.notEqual(stored.password, password);
  await api.post('/api/auth/register').send(profile('owner')).expect(409);
  await api
    .post('/api/auth/register')
    .send({ ...profile('invalid'), email: 'bad' })
    .expect(400);
});
test('login accepts email or username and protects the account endpoint', async () => {
  for (const identifier of ['owner', host.user.email]) {
    const r = await api.post('/api/auth/login').send({ identifier, password }).expect(200);
    const me = await call(r.body, 'get', 'auth/me').expect(200);
    assert.equal(me.body.user.id, host.user.id);
  }
  await api.post('/api/auth/login').send({ identifier: 'owner', password: 'wrong' }).expect(401);
  await api.post('/api/auth/google').send({ credential: 'test' }).expect(503);
});
test('missing, malformed and expired sessions fail', async () => {
  await api.get('/api/matches').expect(401);
  for (const token of ['invalid', jwt.sign({ id: a.user.id }, process.env.JWT_SECRET, { expiresIn: -1 })])
    await call({ token }, 'get', 'users/connections').expect(401);
});
test('two contenders for the last slot produce exactly one stored winner', async () => {
  const path = await create();
  const results = await Promise.all([a, b].map((u) => call(u, 'post', path + '/join')));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
  const stored = await Match.findById(path.split('/')[1]);
  assert.deepEqual(stored.players.map(String), [
    host.user.id,
    [a, b][results.findIndex((r) => r.status === 200)].user.id,
  ]);
});
test('duplicate joins are idempotent, leaving releases capacity, hosts stay', async () => {
  const path = await create();
  await Promise.all([1, 2].map(() => call(a, 'post', path + '/join').expect(200)));
  const again = await call(a, 'post', path + '/join').expect(200);
  assert.equal(again.body.players.length, 2);
  await call(b, 'post', path + '/join').expect(400);
  await call(host, 'post', path + '/leave').expect(400);
  await call(a, 'post', path + '/leave').expect(200);
  await call(b, 'post', path + '/join').expect(200);
});
test('chat membership, latest 200 in order and host-only cancellation', async () => {
  const path = await create();
  const chat = path + '/messages';
  await call(b, 'get', chat).expect(403);
  await call(b, 'post', chat).send({ text: 'hello' }).expect(403);
  await call(host, 'post', chat).send({ text: 'first' }).expect(201);
  await Message.insertMany(
    Array.from({ length: 200 }, (_, i) => ({
      match: path.split('/')[1],
      user: host.user.id,
      text: String(i),
      createdAt: new Date(Date.now() + 100 + i),
    })),
  );
  const { body } = await call(host, 'get', chat).expect(200);
  assert.deepEqual(
    body.map((m) => m.text),
    Array.from({ length: 200 }, (_, i) => String(i)),
  );
  await call(a, 'delete', path).expect(403);
  await call(host, 'delete', path).expect(200);
  assert.equal(await Message.countDocuments({ match: path.split('/')[1] }), 0);
  await call(a, 'post', path + '/join').expect(404);
});
test('invalid IDs, malformed JSON and invalid match data return JSON', async () => {
  await call(a, 'post', 'matches/bad/join').expect(400);
  await api.post('/api/auth/register').type('json').send('{').expect(400).expect('Content-Type', /json/);
  for (const fields of [
    { slots: 31 },
    { slots: 2.5 },
    { title: ' ' },
    { skill: 'bad' },
    { time: '2001-01-01' },
  ]) {
    const r = await call(a, 'post', 'matches')
      .send({ ...event, ...fields })
      .expect(400);
    assert.ok(r.body.message);
  }
});
test('a skipped player cannot force a mutual match by repeating the decision', async () => {
  const swipe = (u, v, action) => call(u, 'post', 'users/swipe').send({ to: v.user.id, action }).expect(200);
  await swipe(a, b, 'skip');
  await swipe(b, a, 'like');
  assert.equal((await swipe(a, b, 'like')).body.matched, false);
  await swipe(host, a, 'like');
  assert.equal((await swipe(a, host, 'like')).body.matched, true);
  await call(a, 'post', 'users/block/' + host.user.id).expect(200);
  assert.deepEqual((await call(host, 'get', 'users/connections').expect(200)).body, []);
});

test('Google subject is stable and email alone does not link a local account', async (t) => {
  const { OAuth2Client } = require('google-auth-library');
  process.env.GOOGLE_CLIENT_ID = 'test-client';
  t.after(() => {
    delete process.env.GOOGLE_CLIENT_ID;
  });
  const payload = { name: 'Demo', email: host.user.email, sub: 'subject', email_verified: true };
  t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async ({ audience }) => {
    assert.equal(audience, 'test-client');
    return { getPayload: () => payload };
  });
  const google = () => api.post('/api/auth/google').send({ credential: 'fixture' });
  await google().expect(409);
  payload.email = 'demo@example.test';
  const first = await google().expect(200);
  assert.equal((await google().expect(200)).body.user.id, first.body.user.id);
  payload.sub = 'different';
  await google().expect(409);
  payload.email_verified = false;
  await google().expect(401);
});
test('profile and discovery do not expose raw location to other players', async () => {
  await call(b, 'patch', 'users/profile').send({ name: {} }).expect(400);
  await call(b, 'patch', 'users/profile').send({ age: 8 }).expect(400);
  await call(b, 'patch', 'users/profile')
    .send({ sports: ['Tennis'], lat: 10, lng: 20 })
    .expect(200);
  const { body } = await call(host, 'get', 'users/discover').expect(200);
  const player = body.users.find((u) => u.id === b.user.id);
  assert.ok(player);
  for (const key of ['lat', 'lng', 'email', 'password']) assert.ok(!(key in player));
});

test('strict inputs, no admin or operator queries, expiry and reporting', async () => {
  await api.get('/admin').expect(404);
  await api.get('/api/admin').expect(404);
  await api
    .post('/api/auth/register')
    .send({ ...profile('rogue'), role: 'admin' })
    .expect(400);
  await api
    .post('/api/auth/register')
    .send({ ...profile('rogue'), username: '<script>' })
    .expect(400);
  await api
    .post('/api/auth/login')
    .send({ identifier: { $ne: null }, password })
    .expect(400);
  await call(a, 'get', 'users/discover?limit[$gt]=1').expect(400);
  await call(a, 'patch', 'users/profile').send({ bio: '<script>bad()</script>' }).expect(400);
  await call(a, 'patch', 'users/profile').send({ blocked: [] }).expect(400);
  await call(a, 'post', 'matches')
    .send({ ...event, slots: -2 })
    .expect(400);
  await call(a, 'post', 'matches')
    .send({ ...event, title: '<script>' })
    .expect(400);
  await call(a, 'post', 'social/' + b.user.id + '/report')
    .send({ reason: 'Spam' })
    .expect(201);
  const path = await create();
  await Match.updateOne({ _id: path.split('/')[1] }, { time: new Date(0) });
  await call(b, 'post', path + '/join').expect(400);
});
test('private conversations require a live connection, serialize retries and respect reads and blocks', async () => {
  const like = (u, v) => call(u, 'post', 'users/swipe').send({ to: v.user.id, action: 'like' }).expect(200);
  await like(host, b);
  const {
    body: { connectionId },
  } = await like(b, host);
  await like(host, b);
  const path = 'social/' + connectionId + '/direct';
  const msg = { nonce: crypto.randomUUID(), text: 'Court 1' };
  await call(a, 'get', path).expect(403);
  await call(a, 'post', path).send(msg).expect(403);
  await call(b, 'post', path)
    .send({ ...msg, text: '<script>' })
    .expect(400);
  await Promise.all([1, 2].map(() => call(host, 'post', path).send(msg).expect(200)));
  const inbox = (await call(b, 'get', 'social/inbox').expect(200)).body;
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].unread, 1);
  const messages = (await call(b, 'get', path).expect(200)).body;
  assert.equal(messages.length, 1);
  await call(b, 'post', 'social/' + connectionId + '/read')
    .send({ through: messages[0].seq })
    .expect(204);
  assert.equal((await call(host, 'get', path)).body[0].read, true);
  await call(b, 'post', 'users/block/' + host.user.id).expect(200);
  await call(host, 'get', path).expect(403);
  await call(b, 'post', path).send(msg).expect(403);
  assert.equal(await mongoose.model('Direct').countDocuments({ room: connectionId }), 1);
  assert.deepEqual((await call(host, 'get', 'social/inbox')).body, []);
  const blocked = (await call(b, 'get', 'users/blocked').expect(200)).body;
  assert.deepEqual(blocked, [{ _id: host.user.id, username: host.user.username }]);
  await call(host, 'post', 'users/unblock/' + b.user.id).expect(204);
  await call(host, 'post', 'users/swipe').send({ to: b.user.id, action: 'like' }).expect(403);
  await call(b, 'post', 'users/unblock/' + host.user.id).expect(204);
  await call(b, 'get', path).expect(403);
  assert.equal((await like(host, b)).body.matched, false);
  const fresh = (await like(b, host)).body.connectionId;
  assert.ok(fresh && fresh !== connectionId);
  assert.deepEqual((await call(host, 'get', 'social/' + fresh + '/direct').expect(200)).body, []);
  await call(host, 'get', path).expect(403);
  await call(b, 'post', 'social/' + connectionId + '/read')
    .send({ through: 1 })
    .expect(403);
  await Promise.all([
    call(host, 'post', 'users/block/' + b.user.id).expect(200),
    call(b, 'post', 'social/' + fresh + '/direct')
      .send(msg)
      .expect([200, 403]),
  ]);
  await call(b, 'post', 'users/block/' + host.user.id).expect(200);
  await call(host, 'post', 'users/unblock/' + b.user.id).expect(204);
  await call(b, 'post', 'users/swipe').send({ to: host.user.id, action: 'like' }).expect(403);
  await call(b, 'get', 'social/' + fresh + '/direct').expect(403);
});
test('only decoded photos update the authenticated user', async () => {
  const post = (bytes) => call(a, 'post', 'social/avatar').type('image/png').send(bytes);
  await post(Buffer.from('not a png')).expect(415);
  await post(Buffer.from('89504e470d0a1a0a00', 'hex')).expect(415);
  const png = await require('sharp')({ create: { width: 24, height: 24, channels: 3, background: 'orange' } })
    .png()
    .toBuffer();
  assert.match((await post(png).expect(200)).body.avatar, /^data:image\/webp/);
  assert.equal((await User.findById(b.user.id)).avatar, '');
});
test('password change, logout and shared attempt limit', async () => {
  const u = await register('newbie');
  const changed = await call(u, 'post', 'auth/password')
    .send({ current: password, password: 'another-passphrase' })
    .expect(200);
  await call(u, 'get', 'auth/me').expect(401);
  await call(changed.body, 'post', 'auth/logout').expect(204);
  await call(changed.body, 'get', 'auth/me').expect(401);
  for (let i = 0; i < 9; i++)
    await api
      .post('/api/auth/login')
      .send({ identifier: i % 2 ? 'newbie' : u.user.email, password: 'wrong' })
      .expect(i === 8 ? 429 : 401);
});

test('origin, security headers, pagination and IP counters', async () => {
  await api.get('/api/health').set('Origin', 'https://disallowed.example').expect(403);
  await api.get('/api/health').expect('X-Content-Type-Options', 'nosniff').expect(200);
  await call(a, 'get', 'matches?limit=-1').expect(400);
  const first = await call(a, 'get', 'matches?limit=1').expect(200);
  assert.equal(first.body.length, 1);
  const next = await call(a, 'get', 'matches?limit=1&before=' + first.body[0]._id).expect(200);
  assert.notEqual(first.body[0]._id, next.body[0]._id);
  const { exceeded } = require('../guard');
  const counts = await Promise.all(Array.from({ length: 5 }, () => exceeded('ip:test', 3, 60)));
  assert.equal(counts.filter(Boolean).length, 2);
});
test('group send racing cancellation cannot leave orphaned messages', async () => {
  const path = await create();
  const [send] = await Promise.all([
    call(host, 'post', path + '/messages').send({ text: 'See you there' }),
    call(host, 'delete', path).expect(200),
  ]);
  assert.ok([201, 403].includes(send.status));
  assert.equal(await Message.countDocuments({ match: path.split('/')[1] }), 0);
});

test('kickoff closes discovery and joining but preserves only participant rooms', async () => {
  const path = await create();
  const id = path.split('/')[1];
  await call(a, 'post', path + '/join').expect(200);
  await Match.updateOne({ _id: id }, { time: new Date(0) });
  const hasRoom = async (u, url) => (await call(u, 'get', url).expect(200)).body.some((m) => m._id === id);
  assert.equal(await hasRoom(a, 'matches'), false);
  assert.equal(await hasRoom(a, 'matches/rooms'), true);
  assert.equal(await hasRoom(b, 'matches/rooms'), false);
  await call(b, 'post', path + '/join').expect(400);
  await call(a, 'post', path + '/messages')
    .send({ text: 'Here' })
    .expect(201);
  await call(host, 'get', path + '/messages').expect(200);
  await call(b, 'get', path + '/messages').expect(403);
  await call(host, 'delete', path).expect(200);
  assert.equal(await hasRoom(a, 'matches/rooms'), false);
});

test('Render startup requires explicit proxy depth and canonical origins', () => {
  const { validate } = require('../config');
  const { JWT_SECRET } = process.env;
  const valid = {
    RENDER: 'true',
    TRUST_PROXY_HOPS: '1',
    MONGO_URI: 'mongodb://localhost/test',
    JWT_SECRET,
    CLIENT_URL: 'https://staging.example.test',
  };
  validate(valid);
  for (const opts of [
    { TRUST_PROXY_HOPS: undefined },
    { TRUST_PROXY_HOPS: '0' },
    { TRUST_PROXY_HOPS: 'true' },
    { CLIENT_URL: 'http://example.test' },
    { CLIENT_URL: 'https://example.test/path' },
    { CLIENT_URL: 'https://*.example.test' },
    { GOOGLE_CLIENT_ID: 'invalid' },
  ])
    assert.throws(() => validate({ ...valid, ...opts }));
});

test('IP throttling separates clients behind a single trusted hop and ignores untrusted prefixes', async (t) => {
  const app = require('../app');
  const original = app.get('trust proxy');
  t.after(() => app.set('trust proxy', original));
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const attempt = (ip) => api.post('/api/auth/register').set('X-Forwarded-For', ip).send({});
  app.set('trust proxy', 1);
  for (let i = 1; i <= 10; i++) await attempt('192.0.2.' + i + ', 198.51.100.10').expect(400);
  await attempt('192.0.2.99, 198.51.100.10').expect(429);
  await attempt('198.51.100.11').expect(400);
  app.set('trust proxy', 0);
  await attempt('198.51.100.10').expect(400);
  await api
    .options('/api/auth/login')
    .set('Origin', 'http://localhost:5173')
    .set('Access-Control-Request-Method', 'POST')
    .expect('Access-Control-Allow-Origin', 'http://localhost:5173')
    .expect(204);
});

test('Google library checks signature, audience, expiry and issuer with a disposable signing key', async (t) => {
  const { OAuth2Client } = require('google-auth-library');
  const { publicKey, privateKey } = require('node:crypto').generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const audience = '1234-isolated.apps.googleusercontent.com';
  process.env.GOOGLE_CLIENT_ID = audience;
  t.after(() => {
    delete process.env.GOOGLE_CLIENT_ID;
  });
  t.mock.method(OAuth2Client.prototype, 'getFederatedSignonCertsAsync', async () => ({
    certs: { fixture: publicKey.export({ type: 'spki', format: 'pem' }) },
  }));
  const send = (fields = {}, key = privateKey) => {
    const credential = jwt.sign(
      {
        email: 'signed@example.test',
        name: 'Signed',
        sub: 'signed-fixture',
        email_verified: true,
        iss: 'https://accounts.google.com',
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 600,
        ...fields,
      },
      key,
      { algorithm: 'RS256', keyid: 'fixture' },
    );
    return api.post('/api/auth/google').send({ credential });
  };
  await send({ aud: 'different' }).expect(401);
  await send({ iss: 'https://invalid.example' }).expect(401);
  await send({ exp: Math.floor(Date.now() / 1000) - 3600 }).expect(401);
  await send(
    {},
    require('node:crypto').generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey,
  ).expect(401);
  await send().expect(200);
});
