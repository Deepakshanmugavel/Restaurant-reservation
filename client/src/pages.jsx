import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, user, run, values } from './api';

const Card = ({ r }) => (
  <Link to={`/restaurant/${r._id}`} className="box block">
    {r.photos?.[0] && <img src={r.photos[0]} alt={r.name} className="h-36 w-full object-cover rounded" />}
    <h3 className="font-semibold text-lg">{r.name}</h3>
    <p>{r.cuisine}, {r.location}</p>
    <p>{'₹'.repeat(r.price || 1)} · {r.rating.toFixed(1)} ★ ({r.reviews})</p>
  </Link>
);
const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3';

export function Home() {
  const [list, setList] = useState(null), [rec, setRec] = useState([]);
  const load = async (q = {}) => setList(await api('/restaurants?' + new URLSearchParams(q)));
  useEffect(() => { run(() => load())(); if (user()) api('/recommendations').then(setRec).catch(() => {}); }, []);
  const search = run(async (e) => {
    const q = values(e);
    if (user() && q.cuisine) await api('/searches', 'POST', q);
    await load(q);
  });
  return (<>
    <h1 className="text-3xl font-extrabold">Find a table tonight</h1>
    <form onSubmit={search} className="box grid gap-2 sm:grid-cols-4 !space-y-0">
      {['name','cuisine','location','dietary','ambiance','features'].map(k =>
        <input key={k} name={k} placeholder={k[0].toUpperCase() + k.slice(1)} />)}
      <select name="price"><option value="">Any price</option>{[1,2,3,4].map(p => <option key={p} value={p}>{'₹'.repeat(p)}</option>)}</select>
      <button>Search</button>
    </form>
    {rec.length > 0 && <><h2 className="text-xl font-semibold">Recommended for you</h2>
      <div className={grid}>{rec.map(r => <Card key={r._id} r={r} />)}</div></>}
    <h2 className="text-xl font-semibold">Restaurants</h2>
    {!list ? <p>Loading. The free server can take a minute to wake.</p> :
      list.length ? <div className={grid}>{list.map(r => <Card key={r._id} r={r} />)}</div> : <p>No matches. Remove a filter and search again.</p>}
  </>);
}

export function Login() {
  const [signup, setSignup] = useState(false);
  const submit = run(async (e) => {
    localStorage.setItem('session', JSON.stringify(await api(signup ? '/register' : '/login', 'POST', values(e))));
    window.location.assign('/');
  });
  return (
    <form onSubmit={submit} className="box max-w-sm mx-auto">
      {signup && <><input name="name" placeholder="Name" required />
        <select name="role"><option value="user">Diner</option><option value="owner">Restaurant owner</option></select></>}
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password" required />
      <button>{signup ? 'Create account' : 'Sign in'}</button>
      <p className="cursor-pointer underline" onClick={() => setSignup(!signup)}>{signup ? 'I have an account' : 'Create an account'}</p>
    </form>
  );
}

export function Bookings() {
  const [list, setList] = useState([]);
  const load = run(async () => setList(await api('/reservations')));
  useEffect(() => { load(); }, []);
  const change = (id) => run(async (e) => { await api(`/reservations/${id}`, 'PUT', values(e)); await load(); });
  return (<>
    <h1 className="text-2xl font-extrabold">My bookings</h1>
    {!list.length && <p>No bookings yet. Pick a restaurant to reserve a table.</p>}
    {list.map(b => <div key={b._id} className="box">
      <p><b>{b.restaurant?.name}</b>: {b.date} at {b.time}, {b.party} guests, {b.status}</p>
      {b.status === 'confirmed' && <form onSubmit={change(b._id)} className="flex flex-wrap gap-2">
        <input type="date" name="date" required className="!w-auto" />
        <input type="time" name="time" step="3600" required className="!w-auto" />
        <button>Change time</button>
      </form>}
      {b.status !== 'cancelled' && <button className="!bg-red-700" onClick={run(async () => {
        if (confirm('Cancel this booking?')) { await api(`/reservations/${b._id}`, 'DELETE'); await load(); }
      })}>Cancel booking</button>}
    </div>)}
  </>);
}
