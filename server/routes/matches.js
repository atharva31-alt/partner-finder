const router = require('express').Router();
const Match = require('../models/Match');
const Message = require('../models/Message');
const requireAuth = require('../middleware/auth');

const pop = (q) => q.populate('host', 'name avatar').populate('players', 'name avatar');
const isPlayer = (m, id) => m.players.some((p) => p.equals(id));

router.use(requireAuth);

// All upcoming matches
router.get('/', async (req, res) => {
  const list = await pop(Match.find({ time: { $gt: new Date(Date.now() - 36e5) } }).sort('time').lean());
  res.json(list);
});

// Create
router.post('/', async (req, res) => {
  const { title, sport, venue, time, skill, slots, description } = req.body;
  const capacity = slots === undefined ? 6 : Number(slots);
  if (![title, sport, venue, time].every(v => typeof v === 'string' && v.trim()) ||
      !(new Date(time) > new Date()) || sport.length > 60 ||
      (description !== undefined && typeof description !== 'string') ||
      (slots !== undefined && !['string', 'number'].includes(typeof slots)) ||
      !Number.isInteger(capacity) || capacity < 2 || capacity > 30)
    return res.status(400).json({ message: 'Check match details, future date and capacity (2-30).' });
  const m = await Match.create({
    title, sport, venue, time, skill, description,
    slots: capacity,
    host: req.userId, players: [req.userId],
  });
  res.status(201).json(await pop(Match.findById(m._id)));
});

// Check capacity inside the write so concurrent joins cannot share one vacancy.
router.post('/:id/join', async (req, res) => {
  const updated = await pop(Match.findOneAndUpdate({
    _id: req.params.id, players: { $ne: req.userId },
    $expr: { $lt: [{ $size: '$players' }, '$slots'] },
  }, { $addToSet: { players: req.userId } }, { returnDocument: 'after' }));
  if (updated) return res.json(updated);

  const current = await pop(Match.findById(req.params.id));
  if (!current) return res.status(404).json({ message: 'Match not found.' });
  if (current.players.some(p => p._id.equals(req.userId))) return res.json(current);
  res.status(400).json({ message: 'This match is full.' });
});

router.post('/:id/leave', async (req, res) => {
  const updated = await pop(Match.findOneAndUpdate(
    { _id: req.params.id, host: { $ne: req.userId } },
    { $pull: { players: req.userId } }, { returnDocument: 'after' }
  ));
  if (updated) return res.json(updated);
  if (!await Match.exists({ _id: req.params.id })) return res.status(404).json({ message: 'Match not found.' });
  res.status(400).json({ message: 'Hosts can cancel the match instead of leaving.' });
});

// Cancel (host only)
router.delete('/:id', async (req, res) => {
  const m = await Match.findById(req.params.id);
  if (!m) return res.status(404).json({ message: 'Match not found.' });
  if (!m.host.equals(req.userId)) return res.status(403).json({ message: 'Only the host can cancel.' });
  await Promise.all([m.deleteOne(), Message.deleteMany({ match: m._id })]);
  res.json({ ok: true });
});

// Match chat (participants only)
router.get('/:id/messages', async (req, res) => {
  const m = await Match.findById(req.params.id);
  if (!m || !isPlayer(m, req.userId)) return res.status(403).json({ message: 'Join the match to see its chat.' });
  const recent = await Message.find({ match: m._id }).sort('-createdAt -_id').limit(200).populate('user', 'name').lean();
  res.json(recent.reverse());
});

router.post('/:id/messages', async (req, res) => {
  const m = await Match.findById(req.params.id);
  if (!m || !isPlayer(m, req.userId)) return res.status(403).json({ message: 'Join the match to chat.' });
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text) return res.status(400).json({ message: 'Message is empty.' });
  const msg = await Message.create({ match: m._id, user: req.userId, text });
  res.status(201).json(await msg.populate('user', 'name'));
});

module.exports = router;
