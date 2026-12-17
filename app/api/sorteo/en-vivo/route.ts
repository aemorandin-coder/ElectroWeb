// G-80: estado público y ligero del sorteo para /sorteo y el Escenario En Vivo.
// Lista blanca estricta: jamás expone correos completos, IDs internos, números de orden, ventas ni costo del premio.
import { NextResponse } from 'next/server';
import { datosEnVivoPublicos, getSorteoVigente } from '@/lib/sorteo/servidor';

export const dynamic = 'force-dynamic';

export async function GET() {
  const sorteo = await getSorteoVigente();
  if (!sorteo) {
    return NextResponse.json({ sorteo: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const datos = await datosEnVivoPublicos(sorteo);
  return NextResponse.json({ sorteo: datos }, { headers: { 'Cache-Control': 'no-store' } });
}
