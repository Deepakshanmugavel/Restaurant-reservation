# Restaurant Reservation and Review Platform
MERN + TailwindCSS + Razorpay + Socket.io

## Features
Live seat availability, booking / change / cancel, reviews with photos and owner replies,
search and filters, restaurant profiles, recommendations, owner and admin dashboards.

## Run locally
1. `cd server`, copy `.env.example` to `.env`, fill it, then `npm install`, `npm run seed`, `npm start`
2. `cd client`, copy `.env.example` to `.env`, then `npm install`, `npm run dev`

Admin login: `admin@example.com` with your `ADMIN_PASSWORD`.
Without Razorpay keys, bookings are confirmed without payment (demo mode).

## Limitations
Deposit refunds are manual. Party size cannot be changed; cancel and book again.
