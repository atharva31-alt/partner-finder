const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const request = require('supertest');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
delete process.env.GOOGLE_CLIENT_ID;
const api = request(require('../app'));
const Match = require('../models/Match');
const Message = require('../models/Message');
const User = require('../models/User');
const password = 'fixture-only';
const profile = name => ({ name, username: name, email: name + '@example.test', password });
const register = async name => (await api.post('/api/auth/register').send(profile(name)).expect(201)).body;
const call = (account, method, path) => api[method]('/api/' + path).auth(account.token, { type: 'bearer' });
const event = { title: 'Practice', sport: 'Tennis', venue: 'Court', slots: '2', time: new Date(Date.now() + 3600000).toISOString() };
let db, host, a, b;
before(async () => {
  db = await MongoMemoryServer.create({
    binary: { version: '8.2.11', downloadDir: require('node:path').resolve(__dirname, '../node_modules/.cache/test-mongodb') },
    instance: { ip: '127.0.0.1' }
  });
  await mongoose.connect(db.getUri('partner_test'));
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  [host, a, b] = await Promise.all(['owner', 'alpha', 'bravo'].map(register));
}, { timeout: 300000 });
after(async () => { await mongoose.disconnect(); await db?.stop(); });

async function create() {
  const { body } = await call(host, 'post', 'matches').send(event).expect(201);
  assert.deepEqual(body.players.map(p => p._id), [host.user.id]);
  assert.equal(body.slots, 2);
  return 'matches/' + body._id;
}
test('registration hashes the password and rejects duplicates', async () => {
  assert.ok(!('password' in host.user));
  const stored = await User.findById(host.user.id).select('+password');
  assert.notEqual(stored.password, password);
  await api.post('/api/auth/register').send(profile('owner')).expect(409);
  await api.post('/api/auth/register').send({ ...profile('invalid'), email: 'bad' }).expect(400);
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
  const results = await Promise.all([a, b].map(u => call(u, 'post', path + '/join')));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
  const stored = await Match.findById(path.split('/')[1]);
  assert.deepEqual(stored.players.map(String), [host.user.id, [a,b][results.findIndex(r => r.status === 200)].user.id]);
});
test('duplicate joins are idempotent, leaving releases capacity, hosts stay', async () => {
  const path = await create();
  await Promise.all([1,2].map(() => call(a, 'post', path + '/join').expect(200)));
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
  await Message.insertMany(Array.from({ length: 200 }, (_, i) => ({
    match: path.split('/')[1], user: host.user.id, text: String(i), createdAt: new Date(Date.now()+100+i)
  })));
  const { body } = await call(host, 'get', chat).expect(200);
  assert.deepEqual(body.map(m => m.text), Array.from({ length: 200 }, (_, i) => String(i)));
  await call(a, 'delete', path).expect(403);
  await call(host, 'delete', path).expect(200);
  assert.equal(await Message.countDocuments({ match: path.split('/')[1] }), 0);
  await call(a, 'post', path + '/join').expect(404);
});
test('invalid IDs, malformed JSON and invalid match data return JSON', async () => {
  await call(a, 'post', 'matches/bad/join').expect(400);
  await api.post('/api/auth/register').type('json').send('{').expect(400).expect('Content-Type', /json/);
  for (const fields of [{ slots: 31 }, { slots: 2.5 }, { title: ' ' }, { skill: 'bad' }, { time: '2001-01-01' }]) {
    const r = await call(a, 'post', 'matches').send({ ...event, ...fields }).expect(400);
    assert.ok(r.body.message);
  }
});
test('a skipped player cannot force a mutual match by repeating the decision', async () => {
  const swipe = (u, v, action) => call(u, 'post', 'users/swipe').send({ to: v.user.id, action }).expect(200);
  await swipe(a,b,'skip');
  await swipe(b,a,'like');
  assert.equal((await swipe(a,b,'like')).body.matched, false);
  await swipe(host,a,'like');
  assert.equal((await swipe(a,host,'like')).body.matched, true);
  await call(a,'post','users/block/' + host.user.id).expect(200);
  assert.deepEqual((await call(host,'get','users/connections').expect(200)).body, []);
});

test('Google subject is stable and email alone does not link a local account', async t => {
  const { OAuth2Client } = require('google-auth-library');
  process.env.GOOGLE_CLIENT_ID = 'test-client';
  t.after(() => { delete process.env.GOOGLE_CLIENT_ID; });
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
  await call(b, 'patch', 'users/profile').send({ sports: ['Tennis'], lat: 10, lng: 20 }).expect(200);
  const { body } = await call(host, 'get', 'users/discover').expect(200);
  const player = body.users.find(u => u.id === b.user.id);
  assert.ok(player);
  for (const key of ['lat', 'lng', 'email', 'password']) assert.ok(!(key in player));
});
