// G-80: Semáforo Pre-Sorteo (órdenes sin confirmar pago, reseñas pendientes y avisos) y ajuste rápido de la hora del Live.
// Exclusivo para administradores con permiso de contenido (MANAGE_CONTENT).
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { HORA_LIVE_RE } from '@/lib/sorteo/esquema';
import { estadoPrevioAlSorteo } from '@/lib/sorteo/servidor';
import { z } from '@/lib/zod';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!isAuthorized(session, 'MANAGE_CONTENT')) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  const sorteo = await prisma.sorteo.findFirst({ orderBy: { createdAt: 'desc' } });
  if (!sorteo) return NextResponse.json({ error: 'Todavía no hay un sorteo' }, { status: 404 });
  const previo = await estadoPrevioAlSorteo(sorteo);
  return NextResponse.json(previo, { headers: { 'Cache-Control': 'no-store' } });
}

const esquemaHora = z.object({
  horaLive: z.string().trim().refine((v) => v === '' || HORA_LIVE_RE.test(v), 'Escribe la hora como HH:MM (ej. 19:30)'),
});

export async function PATCH(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isAuthorized(session, 'MANAGE_CONTENT')) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  const parsed = esquemaHora.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Hora inválida' }, { status: 400 });
  const sorteo = await prisma.sorteo.findFirst({ orderBy: { createdAt: 'desc' } });
  if (!sorteo) return NextResponse.json({ error: 'Todavía no hay un sorteo' }, { status: 404 });
  if (sorteo.sorteadoAt) return NextResponse.json({ error: 'Este sorteo ya se hizo' }, { status: 409 });
  const actualizado = await prisma.sorteo.update({
    where: { id: sorteo.id },
    data: { horaLive: parsed.data.horaLive || null },
  });
  revalidateStorefront();
  return NextResponse.json({ horaLive: actualizado.horaLive ?? '' });
}
