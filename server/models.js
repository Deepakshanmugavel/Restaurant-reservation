import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = (r) => ({ type: Schema.Types.ObjectId, ref: r });
const t = { timestamps: true };

export const User = model('User', new Schema({
  name: String, email: { type: String, unique: true, required: true }, password: String,
  role: { type: String, enum: ['user', 'owner', 'admin'], default: 'user' }, searches: [String]
}, t));

export const Restaurant = model('Restaurant', new Schema({
  owner: ref('User'), name: { type: String, required: true }, cuisine: String, location: String,
  price: { type: Number, min: 1, max: 4 }, dietary: [String], ambiance: String, features: [String],
  menu: [{ item: String, price: Number }], photos: [String], phone: String,
  open: { type: String, default: '11:00' }, close: { type: String, default: '22:00' },
  seats: { type: Number, default: 30 }, rating: { type: Number, default: 0 }, reviews: { type: Number, default: 0 }
}, t));

// One document per restaurant + date + time. The unique key prevents overbooking.
export const Slot = model('Slot', new Schema({ key: { type: String, unique: true }, booked: Number }));

export const Reservation = model('Reservation', new Schema({
  user: ref('User'), restaurant: ref('Restaurant'), date: String, time: String, party: Number,
  status: { type: String, default: 'pending' }, orderId: String, paymentId: String, amount: Number
}, t));

export const Review = model('Review', new Schema({
  user: ref('User'), restaurant: ref('Restaurant'), stars: { type: Number, min: 1, max: 5, required: true },
  text: String, photo: String, reply: String
}, t).index({ user: 1, restaurant: 1 }, { unique: true }));
