import jwt from 'jsonwebtoken';
import { User, Slot, Reservation, Restaurant, Review } from './models.js';

export const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

export const auth = (...roles) => async (req, res, next) => {
  try {
    const { id } = jwt.verify(req.headers.authorization?.split(' ')[1], process.env.JWT_SECRET);
    req.user = await User.findById(id).select('-password');
  } catch { req.user = null; }
  if (!req.user) fail(401, 'Please sign in');
  if (roles.length && !roles.includes(req.user.role)) fail(403, 'Not allowed');
  next();
};

const key = (r, date, time) => `${r}|${date}|${time}`;

// Atomically add seats; a full slot makes the upsert hit the unique key.
export async function takeSeats(r, date, time, n, retry = true) {
  if (n > r.seats) fail(409, 'Not enough seats for this party');
  try {
    await Slot.updateOne({ key: key(r._id, date, time), booked: { $lte: r.seats - n } },
      { $inc: { booked: n } }, { upsert: true });
  } catch (e) {
    if (e.code !== 11000) throw e;
    if (retry) return takeSeats(r, date, time, n, false);
    fail(409, 'That time is full. Pick another slot.');
  }
}
export const freeSeats = (r, date, time, n) =>
  Slot.updateOne({ key: key(r, date, time) }, { $inc: { booked: -n } });

export async function cancel(rv) {
  const done = await Reservation.findOneAndUpdate(
    { _id: rv._id, status: { $ne: 'cancelled' } }, { status: 'cancelled' });
  if (done) await freeSeats(done.restaurant, done.date, done.time, done.party);
  return done;
}

export const now = () => {
  const d = new Date(), timeZone = 'Asia/Kolkata';
  return { date: d.toLocaleDateString('en-CA', { timeZone }),
    time: d.toLocaleTimeString('en-GB', { timeZone }).slice(0, 5) };
};

export async function slots(r, date) {
  // Release seats held by unpaid bookings older than 15 minutes
  const stale = await Reservation.find({ restaurant: r._id, status: 'pending', createdAt: { $lt: Date.now() - 9e5 } });
  await Promise.all(stale.map(cancel));
  const taken = await Slot.find({ key: new RegExp(`^${r._id}\\|${date}\\|`) });
  const n = now(), out = [];
  for (let h = parseInt(r.open); h < parseInt(r.close); h++) {
    const time = `${String(h).padStart(2, '0')}:00`;
    if (date < n.date || (date === n.date && time <= n.time)) continue;
    out.push({ time, left: r.seats - (taken.find(s => s.key.endsWith(time))?.booked || 0) });
  }
  return out;
}

export async function rate(id) {
  const list = await Review.find({ restaurant: id });
  await Restaurant.findByIdAndUpdate(id, { reviews: list.length,
    rating: list.length ? list.reduce((a, x) => a + x.stars, 0) / list.length : 0 });
}
