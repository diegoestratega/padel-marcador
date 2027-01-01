// Conexión entre el teléfono principal (envía) y el segundo teléfono (solo mira).
const wait = ms => new Promise(r => setTimeout(r, ms));
const call = (url, opt) => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000), ...opt });

// Una sola vez: 'ok' si el servidor recibió el partido, 'phone' si este teléfono no tiene permiso, 'off' si no contestó
export async function reached(data) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await call('./api/score', { method: 'POST', body: JSON.stringify(data) });
      if (r.ok) return 'ok';
      if (r.status === 403) return 'phone';
    } catch {}
    if (!i) await wait(1000);
  }
  return 'off';
}

// Envía siempre lo último; si falla, reintenta hasta lograrlo
export class Sender {
  constructor(onState, onReply) { this.onState = onState; this.onReply = onReply; this.next = null; this.busy = false; this.ok = true; }
  async send(data) {
    this.next = data;
    if (this.busy) return;
    this.busy = true;
    while (this.next) {
      const now = this.next;
      this.next = null;
      let ok = false, reply = null;
      try { const r = await call('./api/score', { method: 'POST', body: JSON.stringify(now) }); ok = r.ok; reply = ok ? await r.json() : null; } catch {}
      if (ok !== this.ok) { this.ok = ok; this.onState(ok); }
      if (reply) this.onReply(reply, now);
      if (!ok) { this.next ||= now; await wait(3000); }
    }
    this.busy = false;
  }
  stop() { this.next = null; }
}

// Pregunta por el marcador cada 1,5 segundos. onData(datos) y onState('live' | 'wait' | 'late' | 'off' | 'gone')
// token: llave del dueño, solo para el partido del enlace que recibió por email
export class Viewer {
  constructor(code, token, onData, onState) { this.code = code; this.token = token; this.onData = onData; this.onState = onState; this.on = true; this.fails = 0; this.run(); }
  async run() {
    while (this.on) {
      if (!document.hidden) await this.ask();
      await wait(1500);
    }
  }
  async ask() {
    try {
      const r = await call('./api/score?c=' + this.code, this.token ? { headers: { 'x-dev': this.token } } : {});
      if (!r.ok && r.status !== 404 && r.status !== 410) throw 0;
      const d = await r.json();
      if (!this.on) return;
      this.fails = 0;
      if (r.ok) this.onData(d);
      this.onState(r.status === 410 ? 'gone' : !r.ok ? 'wait' : d.age > 60000 ? 'late' : 'live');
    } catch { if (this.on && ++this.fails > 2) this.onState('off'); }
  }
  stop() { this.on = false; }
}
