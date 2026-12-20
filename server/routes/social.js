const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const sharp = require('sharp');
const Connection = require('../models/Connection');
const User = require('../models/User');
const Match = require('../models/Match');
const self = require('../utils/publicUser');
const oid = mongoose.Schema.Types.ObjectId;
const schema = new mongoose.Schema(
  { room: oid, sender: oid, recipient: oid, nonce: String, text: String, read: Boolean, seq: Number },
  { timestamps: true },
);
schema.index({ room: 1, sender: 1, nonce: 1 }, { unique: true });
schema.index({ room: 1, seq: -1 });
const Direct = mongoose.model('Direct', schema);
const Report = mongoose.model(
  'Report',
  new mongoose.Schema({ from: oid, target: oid, reason: String }, { timestamps: true }),
);
router.use(require('../middleware/auth'));
router.param('id', require('../guard').param);
const deny = (res) => res.status(403).json({ message: 'Conversation unavailable.' });
const peer = (room, id) => room.users.find((u) => String(u) !== id);
async function allowed(room, id, session) {
  if (!room) return false;
  const other = peer(room, id);
  return (
    (await User.countDocuments({
      $or: [
        { _id: id, blocked: other },
        { _id: other, blocked: id },
      ],
    }).session(session || null)) === 0
  );
}
router.get('/inbox', async (req, res) => {
  const rooms = await Connection.find({ users: req.userId })
    .sort('-updatedAt')
    .limit(100)
    .populate('users', 'name username avatar blocked');
  const visible = rooms.filter(
    (r) =>
      r.users.length === 2 &&
      !r.users.some((u) => u.blocked.includes(r.users.find((o) => o.id !== u.id)._id)),
  );
  const summary = await Direct.aggregate([
    { $match: { room: { $in: visible.map((r) => r._id) } } },
    { $sort: { room: 1, seq: -1 } },
    {
      $group: {
        _id: '$room',
        last: { $first: '$text' },
        at: { $first: '$createdAt' },
        unread: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$recipient', new mongoose.Types.ObjectId(req.userId)] },
                  { $eq: ['$read', false] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);
  res.json(
    visible.map((r) => {
      const u = r.users.find((x) => x.id !== req.userId);
      return {
        ...summary.find((x) => x._id.equals(r._id)),
        id: r.id,
        name: u.name,
        player: u.id,
        username: u.username,
        since: r.createdAt,
      };
    }),
  );
});
router.get('/:id/direct', async (req, res) => {
  const room = await Connection.findOne({ _id: req.params.id, users: req.userId });
  if (!(await allowed(room, req.userId))) return deny(res);
  const filter = { room: room.id };
  if (req.query.before) {
    const cursor = await Direct.findOne({ room: room.id, _id: req.query.before });
    if (!cursor) return res.sendStatus(400);
    filter.seq = { $lt: cursor.seq };
  }
  res.json((await Direct.find(filter).sort('-seq').limit(30)).reverse());
});
router.post('/:id/read', async (req, res) => {
  const room = await Connection.findOne({ _id: req.params.id, users: req.userId });
  if (!(await allowed(room, req.userId))) return deny(res);
  await Direct.updateMany(
    { room: room.id, recipient: req.userId, seq: { $lte: req.body.through }, read: false },
    { read: true },
  );
  res.sendStatus(204);
});
router.post('/:id/direct', async (req, res) => {
  const result = await mongoose.connection.transaction(async (session) => {
    // Lock the connection so a concurrent sender or disconnect must serialize.
    const room = await Connection.findOneAndUpdate(
      { _id: req.params.id, users: req.userId },
      { $inc: { sequence: 1 } },
      { returnDocument: 'after', session },
    );
    if (!(await allowed(room, req.userId, session))) return null;
    const key = { room: room.id, sender: req.userId, nonce: req.body.nonce };
    return Direct.findOneAndUpdate(
      key,
      {
        $setOnInsert: {
          ...key,
          recipient: peer(room, req.userId),
          seq: room.sequence,
          text: req.body.text.trim(),
          read: false,
          createdAt: new Date(),
        },
      },
      { session, returnDocument: 'after', upsert: true, timestamps: false },
    );
  });
  if (!result) return deny(res);
  res.json(result);
});
router.post('/:id/report', async (req, res) => {
  if (req.params.id === req.userId || !(await User.exists({ _id: req.params.id })))
    return res.sendStatus(400);
  await Report.create({ target: req.params.id, from: req.userId, reason: req.body.reason.trim() });
  res.sendStatus(201);
});
router.post('/:id/save', async (req, res) => {
  if (req.body.saved && !(await Match.exists({ _id: req.params.id, time: { $gt: new Date() } })))
    return res.sendStatus(404);
  const u = await User.findByIdAndUpdate(
    req.userId,
    { [req.body.saved ? '$addToSet' : '$pull']: { saved: req.params.id } },
    { returnDocument: 'after' },
  );
  res.json(self(u));
});
router.get('/:id/player', async (req, res) => {
  const id = req.params.id;
  const me = await User.findById(req.userId);
  const u = await User.findById(id);
  if (!u || (id !== req.userId && (u.hidden || me.blocked.includes(id) || u.blocked.includes(req.userId))))
    return res.sendStatus(404);
  const games = await Match.find({ players: id }).select('title sport time host').sort('-time').limit(20);
  const mine = await Connection.distinct('users', { users: req.userId });
  const theirs = await Connection.distinct('users', { users: id });
  const mutual = await User.find({
    _id: { $in: mine.filter((x) => theirs.some((y) => x.equals(y))), $nin: [me.id, id, ...me.blocked] },
    blocked: { $ne: me.id },
    hidden: { $ne: true },
  }).select('name');
  const { name, username, avatar, bio, sports, skill, days, playTimes, locality } = u;
  res.json({ name, username, avatar, bio, sports, skill, days, playTimes, locality, games, mutual });
});
router.post('/avatar', express.raw({ type: ['image/png', 'image/jpeg'], limit: '3mb' }), async (req, res) => {
  const b = req.body;
  const png = req.is('image/png');
  if (
    !Buffer.isBuffer(b) ||
    !(png
      ? b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
      : b[0] === 255 && b[1] === 216 && b[2] === 255)
  )
    return res.sendStatus(415);
  let avatar;
  try {
    const image = sharp(b, { limitInputPixels: 16000000, failOn: 'warning' });
    const meta = await image.metadata();
    if (meta.format !== (png ? 'png' : 'jpeg') || meta.pages > 1 || Math.max(meta.width, meta.height) > 6000)
      return res.sendStatus(415);
    const data = await image.rotate().resize(192, 192).webp({ quality: 78 }).toBuffer();
    avatar = 'data:image/webp;base64,' + data.toString('base64');
  } catch {
    return res.sendStatus(415);
  }
  res.json(self(await User.findByIdAndUpdate(req.userId, { avatar }, { returnDocument: 'after' })));
});
module.exports = router;
