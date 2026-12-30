// Llave privada del dueño para un partido: sirve para mirarlo y para terminarlo a distancia.
// Sale del código del teléfono y del partido, así que no abre ningún otro partido.
import { createHmac, timingSafeEqual } from 'node:crypto';

export function devToken(code, id) {
  const secret = process.env.AGENTMAIL_API_KEY;
  return secret ? createHmac('sha256', secret).update(`padel-dev:${code}:${id}`).digest('hex').slice(0, 32) : null;
}
export function isDev(token, code, id) {
  const good = devToken(code, id);
  return !!good && /^[0-9a-f]{32}$/.test(token || '') && timingSafeEqual(Buffer.from(token), Buffer.from(good));
}
export function sameSite(request) {
  const origin = request.headers.get('origin');
  return !!origin && URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}
