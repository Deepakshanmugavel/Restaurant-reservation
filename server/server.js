import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'http';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Razorpay from 'razorpay';
import { Server } from 'socket.io';
import { User, Restaurant, Reservation, Review } from './models.js';
import { auth, fail, takeSeats, freeSeats, cancel, slots, rate, now } from './helpers.js';

const app = express(), server = http.createServer(app);
const origin = process.env.CLIENT_URL;
const io = new Server(server, { cors: { origin } });
app.use(cors({ origin }), express.json({ limit: '2mb' }));
const changed = (id) => io.emit('availability', String(id));
const pay = process.env.RAZORPAY_KEY_ID && new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
const FIELDS = ['name','cuisine','location','price','dietary','ambiance','features','menu','photos','phone','open','close','seats'];

// Auth
const session = (u) => ({ token: jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  user: { id: u._id, name: u.name, role: u.role } });
app.post('/api/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!email || !password || password.length < 6) fail(400, 'Enter an email and a password of 6+ characters');
  if (await User.exists({ email: String(email) })) fail(409, 'Email already registered');
  res.json(session(await User.create({ name, email, password: await bcrypt.hash(password, 10),
    role: role === 'owner' ? 'owner' : 'user' })));
});
app.post('/api/login', async (req, res) => {
  const u = await User.findOne({ email: String(req.body.email) });
  if (!u || !(await bcrypt.compare(String(req.body.password), u.password))) fail(401, 'Wrong email or password');
  res.json(session(u));
});

// Restaurants and search
app.get('/api/restaurants', async (req, res) => {
  const q = {}, rx = (s) => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  for (const k of ['name','cuisine','location','ambiance','dietary','features'])
    if (req.query[k]) q[k] = rx(req.query[k]);
  if (req.query.price) q.price = Number(req.query.price);
  res.json(await Restaurant.find(q).sort('-rating'));
});
app.post('/api/searches', auth(), async (req, res) => {
  await User.updateOne({ _id: req.user._id },
    { $push: { searches: { $each: [String(req.body.cuisine)], $slice: -10 } } });
  res.json({});
});
app.get('/api/recommendations', auth(), async (req, res) => {
  const past = await Reservation.find({ user: req.user._id }).populate('restaurant');
  const liked = await Review.find({ user: req.user._id, stars: { $gte: 4 } }).populate('restaurant');
  const taste = [...req.user.searches, ...[...past, ...liked].map(x => x.restaurant?.cuisine)]
    .map(c => c?.toLowerCase());
  const score = (r) => taste.filter(c => c && r.cuisine?.toLowerCase().includes(c)).length * 2
    + r.rating + Math.min(r.reviews / 10, 2);
  res.json((await Restaurant.find()).sort((a, b) => score(b) - score(a)).slice(0, 3));
});
app.get('/api/restaurants/:id', async (req, res) => {
  const r = await Restaurant.findById(req.params.id) || fail(404, 'Restaurant not found');
  res.json({ restaurant: r, reviews: await Review.find({ restaurant: r._id }).populate('user', 'name').sort('-createdAt') });
});
app.get('/api/restaurants/:id/slots', async (req, res) => {
  const r = await Restaurant.findById(req.params.id) || fail(404, 'Restaurant not found');
  res.json(await slots(r, String(req.query.date).replace(/[^\d-]/g, '')));
});
app.post('/api/restaurants', auth('owner', 'admin'), async (req, res) =>
  res.json(await Restaurant.create({ ...pick(req.body, FIELDS), owner: req.user._id })));
const mine = (req) => req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, owner: req.user._id };
app.put('/api/restaurants/:id', auth('owner', 'admin'), async (req, res) =>
  res.json(await Restaurant.findOneAndUpdate(mine(req), pick(req.body, FIELDS), { new: true, runValidators: true })
    || fail(403, 'Not your restaurant')));
app.delete('/api/restaurants/:id', auth('owner', 'admin'), async (req, res) => {
  await Restaurant.findOneAndDelete(mine(req)) || fail(403, 'Not your restaurant');
  res.json({});
});

// Reservations and payment
async function check(r, date, time, party) {
  if (!Number.isInteger(party) || party < 1 || party > 20) fail(400, 'Party size must be 1 to 20');
  if (!(await slots(r, date)).some(s => s.time === time)) fail(400, 'Choose an available time');
}
app.post('/api/reservations', auth(), async (req, res) => {
  const { restaurant, date, time } = req.body, party = Number(req.body.party);
  const r = await Restaurant.findById(restaurant) || fail(404, 'Restaurant not found');
  await check(r, date, time, party);
  await takeSeats(r, date, time, party);
  const amount = party * 100;
  let order;
  try { if (pay) order = await pay.orders.create({ amount: amount * 100, currency: 'INR' }); }
  catch { await freeSeats(r._id, date, time, party); fail(502, 'Payment service unavailable. Try again.'); }
  const rv = await Reservation.create({ user: req.user._id, restaurant, date, time, party, amount,
    orderId: order?.id, status: order ? 'pending' : 'confirmed' });
  changed(r._id);
  res.json({ reservation: rv, order, key: process.env.RAZORPAY_KEY_ID });
});
app.post('/api/reservations/:id/verify', auth(), async (req, res) => {
  const rv = await Reservation.findOne({ _id: req.params.id, user: req.user._id, status: 'pending' })
    || fail(404, 'Booking expired. Please book again.');
  const sign = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${rv.orderId}|${req.body.razorpay_payment_id}`).digest('hex');
  if (sign !== req.body.razorpay_signature) fail(400, 'Payment could not be verified');
  rv.set({ status: 'confirmed', paymentId: req.body.razorpay_payment_id });
  res.json(await rv.save());
});
app.get('/api/reservations', auth(), async (req, res) =>
  res.json(await Reservation.find({ user: req.user._id }).populate('restaurant', 'name').sort('-date')));
app.put('/api/reservations/:id', auth(), async (req, res) => {
  const rv = await Reservation.findOne({ _id: req.params.id, user: req.user._id, status: 'confirmed' })
    || fail(404, 'Booking not found');
  const r = await Restaurant.findById(rv.restaurant), { date, time } = req.body;
  if (date === rv.date && time === rv.time) fail(400, 'Choose a different date or time');
  await check(r, date, time, rv.party);
  await takeSeats(r, date, time, rv.party);
  await freeSeats(r._id, rv.date, rv.time, rv.party);
  rv.set({ date, time });
  await rv.save(); changed(r._id);
  res.json(rv);
});
app.delete('/api/reservations/:id', auth(), async (req, res) => {
  const q = { _id: req.params.id };
  if (req.user.role !== 'admin') q.user = req.user._id;
  const rv = await Reservation.findOne(q) || fail(404, 'Booking not found');
  await cancel(rv); changed(rv.restaurant);
  res.json({});
});

// Reviews
app.post('/api/reviews', auth(), async (req, res) => {
  const { restaurant } = req.body;
  if (!await Reservation.exists({ user: req.user._id, restaurant, status: 'confirmed', date: { $lte: now().date } }))
    fail(403, 'You can review after your visit date');
  if (await Review.exists({ user: req.user._id, restaurant })) fail(409, 'You already reviewed this. Edit your review.');
  await Review.create({ ...pick(req.body, ['stars','text','photo']), restaurant, user: req.user._id });
  await rate(restaurant); res.json({});
});
app.put('/api/reviews/:id', auth(), async (req, res) => {
  const v = await Review.findOneAndUpdate({ _id: req.params.id, user: req.user._id },
    pick(req.body, ['stars','text','photo']), { runValidators: true }) || fail(403, 'Not your review');
  await rate(v.restaurant); res.json({});
});
app.delete('/api/reviews/:id', auth(), async (req, res) => {
  const q = { _id: req.params.id };
  if (req.user.role !== 'admin') q.user = req.user._id;
  const v = await Review.findOneAndDelete(q) || fail(403, 'Not your review');
  await rate(v.restaurant); res.json({});
});
app.post('/api/reviews/:id/reply', auth('owner'), async (req, res) => {
  const v = await Review.findById(req.params.id).populate('restaurant');
  if (!v?.restaurant?.owner?.equals(req.user._id)) fail(403, 'Not your restaurant');
  await Review.updateOne({ _id: v._id }, { reply: String(req.body.reply) });
  res.json({});
});

app.get('/api/admin', auth('admin'), async (req, res) => res.json({
  users: await User.countDocuments(),
  restaurants: await Restaurant.find(),
  reviews: await Review.find().populate('restaurant', 'name'),
  reservations: await Reservation.find().populate('restaurant', 'name').populate('user', 'name').sort('-createdAt').limit(100)
}));

app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.status ? err.message : 'Server error' }));
await mongoose.connect(process.env.MONGO_URI);
server.listen(process.env.PORT || 5000, () => console.log('Server running'));
