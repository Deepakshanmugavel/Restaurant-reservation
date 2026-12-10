import { useEffect, useState } from 'react';
import { api, user, run, values } from './api';

const LISTS = ['dietary', 'features', 'photos'];
const TEXT = ['name','cuisine','location','price','ambiance','phone','open','close','seats'];

export function Manage() {
  const [list, setList] = useState([]), [edit, setEdit] = useState({});
  const load = run(async () => setList((await api('/restaurants')).filter(r => r.owner === user().user.id)));
  useEffect(() => { load(); }, []);
  const submit = run(async (e) => {
    const body = values(e);
    LISTS.forEach(k => body[k] = body[k].split(',').map(s => s.trim()).filter(Boolean));
    body.menu = body.menu.split('\n').filter(Boolean).map(l => { const [item, price] = l.split(':'); return { item, price: Number(price) }; });
    TEXT.forEach(k => body[k] === '' && delete body[k]);
    await api(edit._id ? `/restaurants/${edit._id}` : '/restaurants', edit._id ? 'PUT' : 'POST', body);
    setEdit({}); e.target.reset(); await load();
  });
  return (<>
    <h1 className="text-2xl font-extrabold">My restaurants</h1>
    {list.map(r => <button key={r._id} onClick={() => setEdit(r)} className="mr-2">Edit {r.name}</button>)}
    <form key={edit._id || 'new'} onSubmit={submit} className="box">
      {TEXT.map(k => <label key={k} className="block capitalize">{k === 'price' ? 'Price level (1 to 4)' : k}
        <input name={k} defaultValue={edit[k]} required={k === 'name'} /></label>)}
      {LISTS.map(k => <label key={k} className="block capitalize">{k === 'photos' ? 'Photo URLs' : k} (comma separated)
        <input name={k} defaultValue={edit[k]?.join(', ')} /></label>)}
      <label className="block">Menu, one "item:price" per line
        <textarea name="menu" defaultValue={edit.menu?.map(m => `${m.item}:${m.price}`).join('\n')} /></label>
      <button>{edit._id ? 'Save changes' : 'Add restaurant'}</button>
    </form>
  </>);
}

export function Admin() {
  const [d, setD] = useState();
  const load = run(async () => setD(await api('/admin')));
  useEffect(() => { load(); }, []);
  if (!d) return <p>Loading</p>;
  const remove = (path) => run(async () => { if (confirm('Remove this?')) { await api(path, 'DELETE'); await load(); } });
  const section = (title, rows, path, label) => (
    <div className="box"><h2 className="text-xl font-semibold">{title} ({rows.length})</h2>
      {rows.map(x => <p key={x._id} className="flex justify-between gap-2">{label(x)}
        <button onClick={remove(`/${path}/${x._id}`)}>{path === 'reservations' ? 'Cancel' : 'Delete'}</button></p>)}</div>
  );
  return (<>
    <h1 className="text-2xl font-extrabold">Admin ({d.users} users)</h1>
    {section('Restaurants', d.restaurants, 'restaurants', r => <span>{r.name}, {r.location}</span>)}
    {section('Reviews', d.reviews, 'reviews', v => <span>{v.restaurant?.name}: {v.text}</span>)}
    {section('Reservations', d.reservations, 'reservations', b => <span>{b.user?.name}, {b.restaurant?.name}, {b.date} {b.time}, {b.status}</span>)}
  </>);
}
