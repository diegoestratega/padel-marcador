// Conexión entre el teléfono principal (envía) y el segundo teléfono (solo mira).
const wait = ms => new Promise(r => setTimeout(r, ms));
const call = (url, opt) => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000), ...opt });

// Envía siempre lo último; si falla, reintenta hasta lograrlo
export class Sender {
  constructor(onState) { this.onState = onState; this.next = null; this.busy = false; this.ok = true; }
  async send(data) {
    this.next = data;
    if (this.busy) return;
    this.busy = true;
    while (this.next) {
      const now = this.next;
      this.next = null;
      let ok = false;
      try { ok = (await call('./api/score', { method: 'POST', body: JSON.stringify(now) })).ok; } catch {}
      if (ok !== this.ok) { this.ok = ok; this.onState(ok); }
      if (!ok) { this.next ||= now; await wait(3000); }
    }
    this.busy = false;
  }
  stop() { this.next = null; }
}

// Pregunta por el marcador cada 1,5 segundos. onData(datos) y onState('live' | 'wait' | 'late' | 'off')
export class Viewer {
  constructor(code, onData, onState) { this.code = code; this.onData = onData; this.onState = onState; this.on = true; this.fails = 0; this.run(); }
  async run() {
    while (this.on) {
      if (!document.hidden) await this.ask();
      await wait(1500);
    }
  }
  async ask() {
    try {
      const r = await call('./api/score?c=' + this.code);
      if (!r.ok && r.status !== 404) throw 0;
      const d = await r.json();
      if (!this.on) return;
      this.fails = 0;
      if (r.ok) this.onData(d);
      this.onState(!r.ok ? 'wait' : d.age > 60000 ? 'late' : 'live');
    } catch { if (this.on && ++this.fails > 2) this.onState('off'); }
  }
  stop() { this.on = false; }
}
