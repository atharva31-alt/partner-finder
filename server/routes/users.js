const router = require('express').Router();
const mongoose = require('mongoose');

const User = require('../models/User');
const Swipe = require('../models/Swipe');
const Connection = require('../models/Connection');
const requireAuth = require('../middleware/auth');
const publicUser = require('../utils/publicUser');
const { score } = require('../services/compat');
const { SPORTS, LEVELS, TIMES, DAYS } = require('../utils/constants');

router.param('id', require('../guard').param);
router.use(requireAuth);

const strip = (s, n) =>
  String(s ?? '')
    // eslint-disable-next-line no-control-regex -- remove ASCII controls from profile fields
    .replace(/[<>\u0000-\u001f]/g, '')
    .trim()
    .slice(0, n);

const PUBLIC_FIELDS = 'name username avatar age locality bio sports skill playTimes days lat lng blocked';

// What other players are allowed to see. Coordinates and email are never included.
const card = (u, me) => {
  const compat = score(me, u);
  return {
    id: String(u._id),
    name: u.name,
    username: u.username,
    avatar: u.avatar,
    age: u.age,
    city: u.locality,
    bio: u.bio,
    sports: u.sports,
    skill: u.skill,
    playTimes: u.playTimes,
    days: u.days,
    compat: { score: compat.score, label: compat.label, breakdown: compat.breakdown },
    distanceKm: compat.distanceKm,
  };
};
const isBlocked = (a, b) =>
  (a.blocked || []).some((x) => x.equals(b._id)) || (b.blocked || []).some((x) => x.equals(a._id));

// ---- update own profile (whitelisted + validated) ----
router.patch('/profile', async (req, res) => {
  try {
    const b = req.body || {};
    const u = await User.findById(req.userId);
    if (!u) return res.status(404).json({ message: 'User not found.' });
    const bad = (m) => res.status(400).json({ message: m });

    if (Array.isArray(b) || ['name', 'bio', 'locality'].some((k) => k in b && typeof b[k] !== 'string'))
      return bad('Invalid profile fields.');
    if ('clearLocation' in b && typeof b.clearLocation !== 'boolean') return bad('Invalid location option.');
    if ('name' in b) {
      const n = strip(b.name, 60);
      if (!n) return bad('Name cannot be empty.');
      u.name = n;
    }
    if ('age' in b) {
      if (b.age === null || b.age === '') u.age = undefined;
      else {
        const a = Number(b.age);
        if (!Number.isInteger(a) || a < 13 || a > 100) return bad('Age must be between 13 and 100.');
        u.age = a;
      }
    }
    if ('hidden' in b) u.hidden = b.hidden;
    if ('bio' in b) u.bio = strip(b.bio, 200);
    if ('locality' in b) u.locality = strip(b.locality, 60);
    if ('skill' in b) {
      if (!LEVELS.includes(b.skill)) return bad('Invalid skill level.');
      u.skill = b.skill;
    }
    for (const [k, allowed, max] of [
      ['sports', SPORTS, 8],
      ['playTimes', TIMES, 4],
      ['days', DAYS, 7],
    ]) {
      if (!(k in b)) continue;
      if (!Array.isArray(b[k]) || b[k].length > max || !b[k].every((x) => allowed.includes(x)))
        return bad(`Invalid ${k}.`);
      u[k] = [...new Set(b[k])];
    }
    if (b.clearLocation) {
      u.lat = undefined;
      u.lng = undefined;
    } else if ('lat' in b || 'lng' in b) {
      if (
        typeof b.lat !== 'number' ||
        typeof b.lng !== 'number' ||
        Math.abs(b.lat) > 90 ||
        Math.abs(b.lng) > 180
      )
        return bad('Invalid location.');
      u.lat = Math.round(b.lat * 100) / 100; // ~1 km precision only
      u.lng = Math.round(b.lng * 100) / 100;
    }
    await u.save();
    res.json({ user: publicUser(u) });
  } catch {
    res.status(500).json({ message: 'Could not save profile.' });
  }
});

// ---- discover: ranked candidates the user has not seen, matched with, or blocked ----
router.get('/discover', async (req, res) => {
  try {
    const me = await User.findById(req.userId);
    if (!me) return res.status(404).json({ message: 'User not found.' });
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 20));
    const [swiped, linked] = await Promise.all([
      Swipe.distinct('to', { from: me._id }),
      Connection.distinct('users', { users: me._id }),
    ]);
    const cands = await User.find({
      _id: { $nin: [me._id, ...swiped, ...linked, ...(me.blocked || [])] },
      hidden: { $ne: true },
      blocked: { $ne: me._id },
    })
      .select(PUBLIC_FIELDS)
      .limit(200)
      .lean();
    const users = cands
      .map((u) => card(u, me))
      .sort((a, b) => b.compat.score - a.compat.score)
      .slice(0, limit);
    res.json({ users, profileIncomplete: !(me.sports && me.sports.length) });
  } catch {
    res.status(500).json({ message: 'Could not load players.' });
  }
});

// Every decision and block writes the same two user documents in ID order.
// Concurrent changes retry against current block state, including first-time likes.
async function changePair(id, target, fn) {
  const users = [id, target].sort();
  return mongoose.connection.transaction(async (session) => {
    const locked = [];
    for (const key of users) {
      const user = await User.findOneAndUpdate(
        { _id: key },
        { $inc: { relationshipVersion: 1 } },
        { session },
      ).select('name username avatar hidden blocked');
      if (!user) return { status: 404, message: 'Player not found.' };
      locked.push(user);
    }
    return fn(
      session,
      locked.find((u) => u.id === target),
      locked.find((u) => u.id === id),
      users,
    );
  });
}

router.post('/swipe', async (req, res) => {
  const { to, action } = req.body;
  if (to === req.userId) return res.status(400).json({ message: 'Choose another player.' });
  const result = await changePair(req.userId, to, async (session, other, me, users) => {
    if (isBlocked(me, other)) return { status: 403, message: 'Interaction unavailable.' };
    if (other.hidden) return { status: 404, message: 'Player not found.' };
    const decision = await Swipe.findOneAndUpdate(
      { from: me.id, to },
      { $setOnInsert: { action } },
      { session, upsert: true, returnDocument: 'after' },
    );
    const pair = users.join('_');
    if (
      action !== 'like' ||
      decision.action !== 'like' ||
      !(await Swipe.exists({ from: to, to: me.id, action: 'like' }).session(session)) ||
      (await Connection.exists({ pair }).session(session))
    ) {
      return { matched: false, connectionId: null };
    }
    const room = await new Connection({ users, pair }).save({ session });
    return {
      matched: true,
      connectionId: room.id,
      user: { id: other.id, name: other.name, username: other.username, avatar: other.avatar },
    };
  });
  res.status(result.status || 200).json(result);
});

// ---- my matches ----
router.get('/connections', async (req, res) => {
  try {
    const me = await User.findById(req.userId);
    const list = await Connection.find({ users: me._id })
      .sort('-createdAt')
      .limit(100)
      .populate('users', PUBLIC_FIELDS);
    const out = [];
    for (const c of list) {
      const o = c.users.find((x) => String(x._id) !== String(me._id));
      if (o && !isBlocked(me, o)) out.push({ id: String(c._id), since: c.createdAt, user: card(o, me) });
    }
    res.json(out);
  } catch {
    res.status(500).json({ message: 'Could not load matches.' });
  }
});

router.get('/blocked', async (req, res) => {
  const me = await User.findById(req.userId).select('blocked');
  res.json(
    await User.find({ _id: { $in: me.blocked } })
      .select('username')
      .lean(),
  );
});

router.post('/block/:id', async (req, res) => {
  const target = req.params.id;
  if (target === req.userId) return res.status(400).json({ message: 'Choose another player.' });
  const result = await changePair(req.userId, target, async (session, other, me, users) => {
    await User.updateOne({ _id: me.id }, { $addToSet: { blocked: other.id } }, { session });
    await Swipe.deleteMany({ from: { $in: users }, to: { $in: users } }, { session });
    // Retire the authorization record. Old messages never belong to a future room.
    await Connection.deleteOne({ pair: users.join('_') }, { session });
    return { ok: true };
  });
  res.status(result.status || 200).json(result);
});

router.post('/unblock/:id', async (req, res) => {
  const target = req.params.id;
  // Clear historical decisions from older deployments only for an actual block.
  await mongoose.connection.transaction(async (session) => {
    const result = await User.updateOne(
      { _id: req.userId, blocked: target },
      { $pull: { blocked: target } },
      { session },
    );
    if (!result.modifiedCount) return;
    const users = [req.userId, target].sort();
    await Swipe.deleteMany({ from: { $in: users }, to: { $in: users } }, { session });
    await Connection.deleteOne({ pair: users.join('_') }, { session });
  });
  res.sendStatus(204);
});

module.exports = router;
