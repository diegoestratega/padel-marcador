// El código que se comparte sale de la clave secreta del teléfono principal.
// Con el código se puede mirar el marcador; sin la clave no se puede cambiar.
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export async function codeFor(key) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('padel:' + key)));
  return [...h.slice(0, 6)].map(b => ABC[b & 31]).join('');
}
export const cleanCode = t => String(t).toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '').slice(0, 6);
