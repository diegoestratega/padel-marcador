// Teléfonos que pueden llevar el marcador. La lista es un archivo privado en Vercel Blob:
// { id: { name, state: 'ok' | 'no', device, at } }. Se lee desde el caché para no gastar lecturas.
// Los pedidos sin contestar viven solo en el caché, 7 días: así un desconocido no puede llenar el archivo.
import { get, put } from '@vercel/blob';
import { getCache } from '@vercel/functions';
import { phoneId, isPass } from './_token.js';

const FILE = 'phones.json', TTL = 6 * 3600, ASK_TTL = 7 * 86400, ASK_MAX = 30;

export async function readPhones(fresh = false) {
  const cache = getCache();
  if (!fresh) { const c = await cache.get('phones'); if (c) return c; }
  const r = await get(FILE, { access: 'private', useCache: false });
  let list = {};
  if (r) list = JSON.parse(await new Response(r.stream).text());
  else await writeFile(list);
  await cache.set('phones', list, { ttl: TTL });
  return list;
}
const writeFile = list => put(FILE, JSON.stringify(list), { access: 'private', allowOverwrite: true, contentType: 'application/json' });

export async function setPhone(id, state, info) {
  const list = { ...await readPhones(true) };
  list[id] = { name: info.name || list[id]?.name || 'Sin nombre', device: info.device || list[id]?.device || '', state, at: Date.now() };
  await writeFile(list);
  const cache = getCache();
  await cache.set('phones', list, { ttl: TTL });
  await cache.set('asks', (await readAsks()).filter(a => a.id !== id), { ttl: ASK_TTL });
  return list[id];
}

export const readAsks = async () => (await getCache().get('asks')) || [];
export async function saveAsk(ask) {
  await getCache().set('asks', [...(await readAsks()).filter(a => a.id !== ask.id), ask].slice(-ASK_MAX), { ttl: ASK_TTL });
}

// { state: 'ok' | 'no' | 'pending' | 'none' | 'error', name }
export async function phoneState(key, pass) {
  const id = phoneId(key);
  let list;
  try { list = await readPhones(); } catch (e) {
    console.error('Lista de teléfonos', e);
    return { id, state: isPass(pass, id) ? 'ok' : 'error', name: '' }; // un teléfono ya aprobado no se queda sin jugar
  }
  const p = Object.hasOwn(list, id) ? list[id] : null;
  if (p) return { id, state: p.state, name: p.name };
  const ask = (await readAsks()).find(a => a.id === id);
  return { id, state: ask ? 'pending' : 'none', name: ask?.name || '', ask };
}
