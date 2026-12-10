import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { user } from './api';
import { Home, Login, Bookings } from './pages.jsx';
import Restaurant from './Restaurant.jsx';
import { Manage, Admin } from './Manage.jsx';
import './index.css';

function App() {
  const u = user()?.user;
  return (
    <BrowserRouter>
      <nav className="bg-leaf text-white p-4 flex flex-wrap gap-4">
        <Link to="/" className="font-extrabold text-haldi mr-auto">Table Booking</Link>
        {u && <Link to="/bookings">My bookings</Link>}
        {u?.role === 'owner' && <Link to="/manage">My restaurants</Link>}
        {u?.role === 'admin' && <Link to="/admin">Admin</Link>}
        {u ? <a href="/" onClick={() => localStorage.removeItem('session')}>Sign out</a> : <Link to="/login">Sign in</Link>}
      </nav>
      <main className="max-w-5xl mx-auto p-4 space-y-4">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/bookings" element={<Bookings />} />
          <Route path="/restaurant/:id" element={<Restaurant />} />
          <Route path="/manage" element={<Manage />} />
          <Route path="/admin" element={<Admin />} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
createRoot(document.getElementById('root')).render(<App />);
