import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';

const { MONGODB_URI, JWT_SECRET, CORS_ORIGIN, PORT = 5000 } = process.env;
if (!MONGODB_URI || !JWT_SECRET) throw new Error('Set MONGODB_URI and JWT_SECRET');

const { Schema, model } = mongoose;
const owner = { type: Schema.Types.ObjectId, required: true, index: true };
const date = { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ };
const User = model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  examTarget: String,
}));
const Topic = model('Topic', new Schema({
  user: owner, title: { type: String, required: true }, subject: String, hours: Number,
  dateStudied: date, day7Date: date, day21Date: date,
  day7Done: { type: Boolean, default: false }, day21Done: { type: Boolean, default: false },
}, { timestamps: true }));
const Plan = model('Plan', new Schema({
  user: owner, subject: String, topic: { type: String, required: true }, timeBlock: String, hours: Number,
}, { timestamps: true }));

const app = express();
app.set('trust proxy', 1);
app.use(cors({ origin: CORS_ORIGIN ? CORS_ORIGIN.split(',') : true }));
app.use(express.json({ limit: '50kb' }));

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const fail = (res, code, error) => res.status(code).json({ error });
const session = (u) => ({
  token: jwt.sign({ id: u.id }, JWT_SECRET, { expiresIn: '30d' }),
  user: { id: u.id, name: u.name, email: u.email, examTarget: u.examTarget },
});
const auth = (req, res, next) => {
  try {
    req.userId = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), JWT_SECRET).id;
    next();
  } catch { fail(res, 401, 'Please sign in again'); }
};
const pick = (body, keys) => Object.fromEntries(keys.map((k) => [k, body[k]]));

app.get('/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, message: { error: 'Too many attempts. Try again later.' } }));

app.post('/api/auth/register', wrap(async (req, res) => {
  const { name, password, examTarget } = req.body;
  const email = String(req.body.email || '').toLowerCase().trim();
  if (!name || !email || String(password || '').length < 8) return fail(res, 400, 'Enter a name, email and a password of 8+ characters');
  if (await User.exists({ email })) return fail(res, 409, 'This email is already registered');
  const user = await User.create({ name, email, examTarget, passwordHash: await bcrypt.hash(String(password), 12) });
  res.status(201).json(session(user));
}));
app.post('/api/auth/login', wrap(async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email || '').toLowerCase().trim() });
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.passwordHash))) return fail(res, 401, 'Wrong email or password');
  res.json(session(user));
}));

app.get('/api/data', auth, wrap(async (req, res) => {
  const [topics, tomorrowPlan] = await Promise.all([
    Topic.find({ user: req.userId }).sort({ createdAt: -1 }),
    Plan.find({ user: req.userId }).sort({ createdAt: 1 }),
  ]);
  res.json({ topics, tomorrowPlan });
}));
app.post('/api/topics', auth, wrap(async (req, res) => {
  const data = pick(req.body, ['title', 'subject', 'hours', 'dateStudied', 'day7Date', 'day21Date']);
  res.status(201).json(await Topic.create({ ...data, user: req.userId }));
}));
app.patch('/api/topics/:id/done', auth, wrap(async (req, res) => {
  const { stage } = req.body;
  if (!['day7', 'day21'].includes(stage)) return fail(res, 400, 'Invalid stage');
  const topic = await Topic.findOne({ _id: req.params.id, user: req.userId });
  if (!topic) return fail(res, 404, 'Topic not found');
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  if (topic[`${stage}Date`] > today) return fail(res, 400, 'This revision is not due yet');
  topic[`${stage}Done`] = true;
  res.json(await topic.save());
}));
app.post('/api/tomorrow', auth, wrap(async (req, res) => {
  const data = pick(req.body, ['subject', 'topic', 'timeBlock', 'hours']);
  res.status(201).json(await Plan.create({ ...data, user: req.userId }));
}));
for (const [path, Model] of [['topics', Topic], ['tomorrow', Plan]]) {
  app.delete(`/api/${path}/:id`, auth, wrap(async (req, res) => {
    await Model.deleteOne({ _id: req.params.id, user: req.userId });
    res.json({ ok: true });
  }));
}
app.use((err, req, res, next) => {
  console.error(err);
  const bad = ['ValidationError', 'CastError'].includes(err.name);
  fail(res, bad ? 400 : 500, bad ? 'Invalid input' : 'Server error');
});

await mongoose.connect(MONGODB_URI);
app.listen(PORT, () => console.log(`API on ${PORT}`));
