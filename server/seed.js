import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Restaurant } from './models.js';
await mongoose.connect(process.env.MONGO_URI);
if (!process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD in .env');
await User.updateOne({ email: 'admin@example.com' }, { name: 'Admin', role: 'admin',
  password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10) }, { upsert: true });
if (!await Restaurant.countDocuments()) await Restaurant.insertMany([
  { name: 'Banana Leaf House', cuisine: 'South Indian', location: 'Chennai', price: 1, dietary: ['Vegetarian'], ambiance: 'Family', features: ['Parking'], menu: [{ item: 'Meals', price: 180 }], phone: '0000000000' },
  { name: 'Coastal Table', cuisine: 'Seafood', location: 'Chennai', price: 3, dietary: ['Gluten free'], ambiance: 'Romantic', features: ['Outdoor seating', 'Live music'], menu: [{ item: 'Fish curry', price: 420 }] },
  { name: 'Tandoor Yard', cuisine: 'North Indian', location: 'Bengaluru', price: 2, dietary: ['Vegetarian', 'Halal'], ambiance: 'Casual', features: ['Outdoor seating'], menu: [{ item: 'Paneer tikka', price: 280 }] }
]);
console.log('Seeded');
await mongoose.disconnect();
