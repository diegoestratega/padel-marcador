// El dueño termina un partido a distancia: deja la orden y espera a que el teléfono de la cancha la cumpla.
// Si no responde, contesta que falló y manda un email. La orden sigue pendiente por si vuelve la conexión.
import { getCache, waitUntil } from '@vercel/functions';
import { cleanCode } from '../code.js';
import { compute } from '../engine.js';
import { isDev, sameSite } from './_token.js';
import { mailOwner, pairs, miami, esc, button, page } from './_mail.js';

const TTL = 6 * 3600, WAIT = 25000; // el teléfono de la cancha pregunta cada 10 segundos
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const isOver = s => compute([...s.log].map(Number), s).over;

export async function POST(request) {
  if (!sameSite(request)) return json({ error: 'origin' }, 403);
  const text = await request.text();
  if (text.length > 500) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
  const code = cleanCode(b?.code || '');
  if (code.length !== 6 || !/^[0-9a-f]{32}$/.test(b.id) || !isDev(b.token, code, b.id)) return json({ error: 'token' }, 403);
  const link = `https://${request.headers.get('host')}/?ver=${code}#dev=${b.token}`;
  const work = endMatch(code, b.id, link);
  waitUntil(work.catch(() => {})); // el aviso sale aunque se cierre la página
  const r = await work;
  return json(r, r.error === 'gone' ? 410 : 200);
}

async function endMatch(code, id, link) {
  const cache = getCache(), read = () => cache.get('score:' + code);
  let s = await read();
  if (!s || s.id !== id) return { error: 'gone' };
  await cache.set('end:' + code, { id, at: Date.now() }, { ttl: TTL });
  for (const limit = Date.now() + WAIT; ;) {
    if (isOver(s)) return { done: true };
    if (Date.now() > limit) break;
    await new Promise(r => setTimeout(r, 1000));
    s = (await read()) || s;
    if (s.id !== id) return { error: 'gone' };
  }
  if (!(await cache.get('endfail:' + id))) { // un email cada 10 minutos como mucho, aunque se reintente
    const [us, them] = pairs(s.players), last = miami(s.at);
    const why = `El teléfono de la cancha no respondió: está sin internet o con la app cerrada. Su última conexión fue a las ${last} (hora de Miami).`;
    const next = 'La orden queda pendiente: si se vuelve a conectar con ese partido abierto en las próximas 6 horas, termina solo.';
    const error = await mailOwner(`No se pudo terminar: ${us} vs ${them}`, `No se pudo terminar el partido ${us} vs ${them}.\n\n${why}\n\n${next}\n\nVer cómo está o reintentar:\n${link}`,
      page(`<p style="font-size:20px"><b>No se pudo terminar el partido ${esc(us)} vs ${esc(them)}</b></p><p>${why}</p><p>${next}</p>${button(link, 'Ver cómo está o reintentar')}`));
    if (!error) await cache.set('endfail:' + id, 1, { ttl: 600 });
  }
  return { done: false, seen: s.at };
}
