// Una vez por día (ver "crons" en vercel.json): manda los avisos que quedaron sin salir.
import { flushLate } from './_mail.js';

export async function GET() {
  await flushLate();
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
