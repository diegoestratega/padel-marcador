// Lee la seña a partir de los 21 puntos de la mano que da MediaPipe.
const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const len = v => Math.hypot(...v);
function angle(a, b, c) {
  const u = sub(a, b), v = sub(c, b);
  return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (len(u) * len(v) || 1)))) * 57.2958;
}

// lm: puntos en la imagen (0..1), wl: puntos en 3D, W/H: tamaño del video
export function readHand(lm, wl, W, H) {
  const px = i => [lm[i].x * W, lm[i].y * H];
  const d = (i, j) => Math.hypot(px(i)[0] - px(j)[0], px(i)[1] - px(j)[1]);
  const size = Math.max(d(0, 9), d(5, 17) * 1.3) / Math.max(W, H);
  const ext = [5, 9, 13, 17].map(m => {
    const reach = len(sub(wl[m + 3], wl[0])) / len(sub(wl[m + 1], wl[0]));
    return angle(wl[m], wl[m + 1], wl[m + 3]) > 140 && reach > 1.1;
  });
  const up = (from, to) => { // 1 = apunta derecho hacia arriba, -1 = hacia abajo
    const [ax, ay] = px(from), [bx, by] = px(to);
    return (ay - by) / (Math.hypot(ax - bx, ay - by) || 1);
  };
  const [i, m, r, p] = ext;
  let sign = null;
  if (i && m && r && p) { if (up(0, 9) > 0.5) sign = 'five'; }
  else if (i && !m && !r && !p) { if (up(5, 8) > 0.6) sign = 'one'; }
  else if (i && m && !r && !p) { if (up(5, 8) > 0.5) sign = 'two'; }
  else if (!i && !m && !r && !p) {
    const thumb = angle(wl[2], wl[3], wl[4]) > 145 && d(4, 5) > d(5, 17) * 0.7;
    const lowest = [0, 5, 9, 13, 17, 8, 12, 16, 20].every(k => lm[4].y > lm[k].y);
    if (thumb && lowest && up(2, 4) < -0.7) sign = 'down';
  }
  return { sign, size };
}

// Busca la mano por zonas de la imagen y, cuando la encuentra, hace zoom y la sigue.
// Así la mano llega grande al detector aunque esté lejos.
export class Finder {
  constructor() { this.box = this.last = null; this.k = 0; this.miss = 0; }
  next(W, H) {
    if (this.box) return this.box;
    const M = Math.max(W, H), m = Math.min(W, H), q = m * 0.62, wide = W > H;
    const at = (a, b, s) => wide ? { x: a * (W - s), y: b * (H - s), s } : { x: b * (W - s), y: a * (H - s), s };
    const zones = [{ x: (W - M) / 2, y: (H - M) / 2, s: M }, at(0.5, 0.35, q), at(0.2, 0.35, q), at(0.8, 0.35, q), at(0.5, 0.5, m)];
    // la próxima seña suele aparecer donde estuvo la anterior: mirar ahí primero y más seguido
    if (this.last) zones.splice(2, 0, this.last), zones.unshift(this.last);
    return zones[this.k++ % zones.length];
  }
  // res: resultado sobre el recorte cuadrado z. Devuelve seña y tamaño respecto de la imagen entera.
  read(res, z, W, H, minSize) {
    let best = null;
    (res.landmarks || []).forEach((lm, k) => {
      const h = readHand(lm, res.worldLandmarks[k], z.s, z.s);
      h.zoom = h.size;
      h.size = h.size * z.s / Math.max(W, H);
      h.near = h.size >= minSize;
      h.cx = z.x + (lm[0].x + lm[9].x + lm[12].x) / 3 * z.s;
      h.cy = z.y + (lm[0].y + lm[9].y + lm[12].y) / 3 * z.s;
      if (!h.near) h.sign = null;
      if (!best || !!h.sign > !!best.sign || (!!h.sign === !!best.sign && h.size > best.size)) best = h;
    });
    if (!best) {
      if (this.box && ++this.miss > 2) { this.box = null; this.miss = 0; }
      return { sign: null, size: 0, near: false };
    }
    this.miss = 0;
    if (best.near) { const s = best.size * Math.max(W, H) * 6; this.box = { x: best.cx - s / 2, y: best.cy - s / 2, s }; this.last = { x: best.cx - s * 0.85, y: best.cy - s * 0.85, s: s * 1.7 }; this.k = 0; }
    else this.box = null;
    if (best.zoom < 0.11) best.sign = null; // todavía muy chica en el recorte: esperar al zoom
    return best;
  }
}

// Cuánto hay que sostener cada seña (ms). Borrar y cambiar sacador piden un poco más.
export const HOLD = { one: 450, two: 450, five: 700, down: 700 };

// Hay que sostener la seña, y bajar la mano un instante antes de la siguiente.
// near: se ve una mano cerca, aunque no esté haciendo ninguna seña.
export class Holder {
  constructor() { this.reset(); }
  reset() { this.cur = this.alt = null; this.start = this.seen = this.any = this.hand = this.last = this.count = this.blank = this.altStart = 0; this.armed = true; }
  begin(sign, start, now, count) { this.cur = sign; this.start = start; this.seen = now; this.count = count; this.alt = null; }
  update(sign, now, near = !!sign) {
    const gap = Math.max(250, 1.5 * Math.min(1000, now - this.last)); // tolera teléfonos lentos
    this.last = now;
    if (near) this.hand = now;
    if (sign) { this.any = now; this.blank = 0; } else this.blank++;
    if (sign && sign === this.cur) { this.seen = now; this.count++; this.alt = null; }
    else if (now - this.seen > gap || !this.cur) this.begin(sign, now, now, 1);
    else if (sign && sign === this.alt) this.begin(sign, this.altStart, now, 2); // cambió de seña de verdad
    else if (sign) { this.alt = sign; this.altStart = now; }
    // mano fuera de cuadro 0,3 s, o a la vista pero sin seña 0,5 s
    if (this.blank >= 2 && now - this.any > 300 && (now - this.hand > 300 || now - this.any > 500)) this.armed = true;
    if (!this.cur || !this.armed) return { sign: null, p: 0, fire: null };
    const p = Math.min(1, (now - this.start) / HOLD[this.cur]);
    if (p < 1 || sign !== this.cur || this.count < 3) return { sign: this.cur, p, fire: null };
    this.armed = false;
    return { sign: this.cur, p: 1, fire: this.cur };
  }
}
