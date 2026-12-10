export const URL = import.meta.env.VITE_API_URL;
export const user = () => JSON.parse(localStorage.getItem('session') || 'null');
export async function api(path, method = 'GET', body) {
  const res = await fetch(`${URL}/api${path}`, { method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user()?.token}` } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message);
  return data;
}
export const run = (fn) => async (e) => { e?.preventDefault(); try { await fn(e); } catch (x) { alert(x.message); } };
export const values = (e) => Object.fromEntries(new FormData(e.target));
