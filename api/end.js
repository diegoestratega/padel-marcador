// El dueño termina un partido a distancia: deja la orden y el teléfono de la cancha la cumple.
import { getCache } from '@vercel/functions';
import { cleanCode } from '../code.js';
import { isDev, sameSite } from './_token.js';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request) {
  if (!sameSite(request)) return json({ error: 'origin' }, 403);
  const text = await request.text();
  if (text.length > 500) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
  const code = cleanCode(b?.code || '');
  if (code.length !== 6 || !/^[0-9a-f]{32}$/.test(b.id) || !isDev(b.token, code, b.id)) return json({ error: 'token' }, 403);
  await getCache().set('end:' + code, { id: b.id, at: Date.now() }, { ttl: 6 * 3600 });
  return json({ ok: true });
}
