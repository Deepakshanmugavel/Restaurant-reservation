import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api, URL, user, run, values } from './api';

const toDataUrl = (file) => new Promise((ok, no) => {
  if (file.size > 1e6) return no(new Error('Photo must be under 1 MB'));
  const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file);
});

export default function Restaurant() {
  const { id } = useParams(), me = user()?.user;
  const [data, setData] = useState(), [slots, setSlots] = useState([]);
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [party, setParty] = useState(2), [time, setTime] = useState('');
  const load = run(async () => setData(await api(`/restaurants/${id}`)));
  const loadSlots = run(async () => setSlots(await api(`/restaurants/${id}/slots?date=${date}`)));
  useEffect(() => { load(); }, [id]);
  useEffect(() => {
    setTime(''); loadSlots();
    const s = io(URL);
    s.on('availability', (r) => r === id && loadSlots());
    return () => s.disconnect();
  }, [id, date]);
  if (!data) return <p>Loading</p>;
  const { restaurant: r, reviews } = data;

  const book = run(async () => {
    if (!me) return window.location.assign('/login');
    const { reservation, order, key } = await api('/reservations', 'POST', { restaurant: id, date, time, party });
    setTime('');
    if (!order) return alert('Table confirmed');
    new window.Razorpay({ key, order_id: order.id, amount: order.amount, name: r.name,
      handler: run(async (p) => { await api(`/reservations/${reservation._id}/verify`, 'POST', p); alert('Table confirmed'); }),
      modal: { ondismiss: run(() => api(`/reservations/${reservation._id}`, 'DELETE')) }
    }).open();
  });
  const save = (reviewId) => run(async (e) => {
    const { photo, ...body } = values(e);
    if (photo.size) body.photo = await toDataUrl(photo);
    await api(reviewId ? `/reviews/${reviewId}` : '/reviews', reviewId ? 'PUT' : 'POST', { ...body, restaurant: id });
    e.target.reset(); await load();
  });
  const form = (v) => (
    <form onSubmit={save(v?._id)} className="space-y-2">
      <select name="stars" defaultValue={v?.stars || 5}>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} ★</option>)}</select>
      <textarea name="text" defaultValue={v?.text} placeholder="How was your meal?" required />
      <input type="file" name="photo" accept="image/*" />
      <button>{v ? 'Save review' : 'Post review'}</button>
    </form>
  );
  const share = run(async () => {
    const link = { title: r.name, text: `I recommend ${r.name}`, url: window.location.href };
    if (navigator.share) await navigator.share(link);
    else { await navigator.clipboard.writeText(link.url); alert('Link copied'); }
  });

  return (<>
    <h1 className="text-3xl font-extrabold">{r.name}</h1>
    <p>{r.cuisine}, {r.location} · {r.rating.toFixed(1)} ★ · {r.open} to {r.close} · {r.phone}</p>
    <p>{[r.ambiance, ...r.dietary, ...r.features].filter(Boolean).join(', ')}</p>
    <button onClick={share}>Share</button>
    <div className="flex gap-2 overflow-x-auto">{r.photos.map((p, i) => <img key={i} src={p} alt={r.name} className="h-48 rounded" />)}</div>
    <div className="box">
      <h2 className="text-xl font-semibold">Reserve a table</h2>
      <input type="date" value={date} min={new Date().toLocaleDateString('en-CA')} onChange={e => setDate(e.target.value)} />
      <label className="block">Guests<input type="number" min="1" max="20" value={party} onChange={e => setParty(+e.target.value)} /></label>
      <div className="flex flex-wrap gap-2">{slots.map(s =>
        <button key={s.time} disabled={s.left < party} onClick={() => setTime(s.time)}
          className={time === s.time ? '!bg-haldi !text-black' : ''}>{s.time} <small>{s.left} seats</small></button>)}</div>
      {!slots.length && <p>No times left on this date. Try another day.</p>}
      <button disabled={!time} onClick={book}>Book table (₹{party * 100} deposit)</button>
    </div>
    <div className="box"><h2 className="text-xl font-semibold">Menu</h2>
      {r.menu.map((m, i) => <p key={i} className="flex justify-between"><span>{m.item}</span><span>₹{m.price}</span></p>)}</div>
    <h2 className="text-xl font-semibold">Reviews</h2>
    {me && !reviews.some(v => v.user?._id === me.id) && <div className="box">{form()}</div>}
    {reviews.map(v => <div key={v._id} className="box">
      <p><b>{v.user?.name}</b> {'★'.repeat(v.stars)}</p><p>{v.text}</p>
      {v.photo && <img src={v.photo} alt="Diner upload" className="h-32 rounded" />}
      {v.reply && <p className="bg-green-100 p-2 rounded">Owner: {v.reply}</p>}
      {v.user?._id === me?.id && <details><summary>Edit review</summary>{form(v)}
        <button className="!bg-red-700" onClick={run(async () => { await api(`/reviews/${v._id}`, 'DELETE'); await load(); })}>Delete review</button></details>}
      {r.owner === me?.id && <form onSubmit={run(async e => { await api(`/reviews/${v._id}/reply`, 'POST', values(e)); await load(); })} className="flex gap-2">
        <input name="reply" placeholder="Reply as owner" required /><button>Reply</button></form>}
    </div>)}
  </>);
}
