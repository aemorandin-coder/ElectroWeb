// C-212: sortear (una sola vez, cuando ya cerró). Queda en la bitácora quién lo hizo, cuántos boletos había y la huella de
// la lista, para poder mostrar después que no cambió.
import { after, NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { origenLimpioDe, sortearAhora, tipoDeDetalle } from '@/lib/sorteo/servidor';
import { correoTapado } from '@/lib/sorteo/reglas';
import { avisarResultadoSorteo } from '@/lib/sorteo/correos';

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isAuthorized(session, 'MANAGE_CONTENT')) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { sorteoId?: unknown; demoraCorreoMs?: unknown } | null;
  if (typeof body?.sorteoId !== 'string') return NextResponse.json({ error: 'Falta el sorteo' }, { status: 400 });
  const demoraCorreoMs = typeof body.demoraCorreoMs === 'number' && Number.isFinite(body.demoraCorreoMs)
    ? Math.max(0, Math.min(15_000, Math.round(body.demoraCorreoMs)))
    : 0;
  const r = await sortearAhora(body.sorteoId);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
  await registrarAccionAdmin(session, 'SETTINGS_UPDATED', { type: 'SORTEO', id: r.sorteo.id }, {
    sorteo: r.sorteo.titulo, ganador: r.sorteo.ganadorEmail, detalle: r.sorteo.ganadorDetalle, codigo: r.sorteo.ganadorCodigo, boletos: r.sorteo.boletosAlSortear, huella: r.sorteo.huellaLista,
  }, request);
  revalidateStorefront();
  // C-219 / G-80: el correo al ganador y el resultado a los demás, después de responder (con pausa opcional para el Live)
  after(() => avisarResultadoSorteo(r.sorteo.id, demoraCorreoMs));
  return NextResponse.json({
    ganadorEmail: r.sorteo.ganadorEmail,
    ganadorTapado: r.sorteo.ganadorEmail ? correoTapado(r.sorteo.ganadorEmail) : '',
    ganadorDetalle: r.sorteo.ganadorDetalle,
    origenLimpio: origenLimpioDe(r.sorteo.ganadorDetalle),
    tipo: tipoDeDetalle(r.sorteo.ganadorDetalle),
    ganadorCodigo: r.sorteo.ganadorCodigo,
    boletos: r.sorteo.boletosAlSortear,
    huella: r.sorteo.huellaLista,
    huellaCorta: (r.sorteo.huellaLista ?? '').slice(0, 16),
    sorteadoAt: r.sorteo.sorteadoAt,
  });
}
