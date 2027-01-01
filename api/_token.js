// Llaves privadas del dueño. Todas salen de una clave que solo está en el servidor.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

function sign(text) {
  const secret = process.env.AGENTMAIL_API_KEY;
  return secret ? createHmac('sha256', secret).update(text).digest('hex').slice(0, 32) : null;
}
function same(token, good) {
  return !!good && /^[0-9a-f]{32}$/.test(token || '') && timingSafeEqual(Buffer.from(token), Buffer.from(good));
}
// Un partido: sirve para mirarlo y para terminarlo a distancia, y no abre ningún otro
export const devToken = (code, id) => sign(`padel-dev:${code}:${id}`);
export const isDev = (token, code, id) => same(token, devToken(code, id));
// Teléfonos: la llave general maneja toda la lista; la de un teléfono, solo ese
export const ownerToken = () => sign('padel-owner');
export const isOwner = token => same(token, ownerToken());
export const phoneToken = id => sign('padel-phone:' + id);
export const isPhone = (token, id) => same(token, phoneToken(id));
// Pase que guarda un teléfono aprobado: solo se usa si la lista no se puede leer
export const passFor = id => sign('padel-pass:' + id);
export const isPass = (token, id) => same(token, passFor(id));

// Nombre interno de un teléfono y los 4 números que lo identifican en el pedido. No revelan su clave.
export const phoneId = key => createHash('sha256').update('padel-phone:' + key).digest('hex').slice(0, 24);
export const phoneCode = id => String(parseInt(id.slice(0, 8), 16) % 10000).padStart(4, '0');

export function sameSite(request) {
  const origin = request.headers.get('origin');
  return !!origin && URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}
