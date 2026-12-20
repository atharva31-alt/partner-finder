const { z } = require('zod');
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const { SPORTS, LEVELS, TIMES, DAYS } = require('./utils/constants');
const text = (n) =>
  z
    .string()
    .trim()
    .max(n)
    .regex(/^[^<>]*$/);
const id = z.string().regex(/^[a-f\d]{24}$/);
const password = z
  .string()
  .min(12)
  .refine((p) => p.trim().length >= 12 && Buffer.byteLength(p) <= 72);
const username = text(20)
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,19}$/);
const name = text(60).min(1),
  locality = text(60).optional(),
  skill = z.enum(LEVELS).optional();
const list = (values) => z.array(z.enum(values)).max(values.length).optional();
const schemas = {
  register: { name, username, email: z.string().trim().email().max(254), password, locality, skill },
  login: {
    identifier: text(254).min(1).optional(),
    email: z.string().email().max(254).optional(),
    password: z.string().min(1).max(1024),
  },
  google: { credential: z.string().min(1).max(8192) },
  username: { username },
  password: { current: z.string().min(1).max(1024), password },
  matches: {
    title: text(80).min(1),
    venue: text(120).min(1),
    sport: z.enum(SPORTS),
    time: z.string().datetime({ offset: true }),
    skill,
    slots: z
      .union([z.string().regex(/^\d{1,2}$/), z.number().int()])
      .refine((x) => Number(x) >= 2 && Number(x) <= 30)
      .optional(),
    description: text(600).optional(),
  },
  profile: {
    name: name.optional(),
    locality,
    skill,
    bio: text(200).optional(),
    age: z.number().int().min(13).max(100).nullable().optional(),
    sports: list(SPORTS),
    playTimes: list(TIMES),
    days: list(DAYS),
    hidden: z.boolean().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    clearLocation: z.boolean().optional(),
  },
  swipe: { to: id, action: z.enum(['like', 'skip']) },
  messages: { text: text(1000).min(1) },
  direct: { text: text(1000).min(1), nonce: z.string().uuid() },
  read: { through: z.number().int().positive() },
  report: { reason: text(400).min(3) },
  save: { saved: z.boolean() },
};
const query = {
  rooms: { before: id.optional() },
  matches: {
    before: id.optional(),
    limit: z
      .string()
      .regex(/^(?:[1-9]|[1-9][0-9]|100)$/)
      .optional(),
  },
  'username-available': { u: text(20).min(1) },
  discover: {
    limit: z
      .string()
      .regex(/^([1-9]|[12]\d|30)$/)
      .optional(),
  },
  direct: { before: id.optional() },
};
const counter = new mongoose.Schema({ _id: String, n: Number, expires: { type: Date, expires: 0 } });
const Counter = mongoose.model('Counter', counter);
function bucket(key, seconds) {
  const end = (Math.floor(Date.now() / 1000 / seconds) + 1) * seconds;
  return crypto
    .createHash('sha256')
    .update(key + ':' + end)
    .digest('hex');
}
async function refund(key, seconds) {
  await Counter.updateOne({ _id: bucket(key, seconds), n: { $gt: 0 } }, { $inc: { n: -1 } });
}
async function exceeded(key, max, seconds) {
  const end = (Math.floor(Date.now() / 1000 / seconds) + 1) * seconds;
  const _id = bucket(key, seconds);
  const row = await Counter.findOneAndUpdate(
    { _id },
    { $inc: { n: 1 }, $setOnInsert: { expires: new Date(end * 1000) } },
    { upsert: true, returnDocument: 'after' },
  );
  return row.n > max;
}
const limits = {
  register: 10,
  login: 30,
  google: 30,
  password: 6,
  swipe: 60,
  avatar: 6,
  messages: 40,
  direct: 40,
  report: 5,
  matches: 20,
  'username-available': 40,
};
const reject = (res) => res.status(429).json({ message: 'Too many attempts. Try again shortly.' });
async function guard(req, res, next) {
  const key = req.path.toLowerCase().split('/').filter(Boolean).at(-1);
  const write = !['GET', 'HEAD'].includes(req.method);
  const max = limits[key];
  if (
    (await exceeded('ip:' + req.ip, 300, 60)) ||
    (max && (write || key === 'username-available') && (await exceeded(key + ':' + req.ip, max, 60)))
  )
    return reject(res);
  if (
    !z.strictObject(!write && Object.hasOwn(query, key) ? query[key] : {}).safeParse(req.query).success ||
    !z.strictObject(write && Object.hasOwn(schemas, key) ? schemas[key] : {}).safeParse(req.body ?? {})
      .success
  )
    return res
      .status(400)
      .json({
        message:
          key === 'register'
            ? 'Check your details. Use a 12+ character password up to 72 bytes.'
            : 'Invalid fields or unsupported characters.',
      });
  next();
}
function param(req, res, next, value) {
  if (!id.safeParse(value).success) return res.status(400).json({ message: 'Invalid ID.' });
  next();
}
module.exports = { guard, param, exceeded, reject, refund };
