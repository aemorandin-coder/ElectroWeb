// G-80: descarga del Acta Congelada del sorteo (lista exacta de boletos sorteados + huella SHA-256).
// - formato=publico (por defecto): JSON sin IDs internos ni montos, con códigos y correos tapados (compartible).
// - formato=csv: tabla CSV segura (neutraliza fórmulas = + - @) con códigos y correos tapados para Excel.
// - formato=completo: JSON interno con las líneas exactas `userId|detalle` que reproducen `huellaLista` bit a bit.
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { diaDe } from '@/lib/sorteo/esquema';
import type { ActaCongelada } from '@/lib/sorteo/servidor';

export const dynamic = 'force-dynamic';

function celdaCsv(valor: string | number): string {
  const s = String(valor);
  const seguro = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${seguro.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isAuthorized(session, 'MANAGE_CONTENT')) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });

  const formato = request.nextUrl.searchParams.get('formato') ?? 'publico';
  if (formato !== 'publico' && formato !== 'completo' && formato !== 'csv') {
    return NextResponse.json({ error: 'Formato inválido (usa publico, csv o completo)' }, { status: 400 });
  }

  const sorteo = await prisma.sorteo.findFirst({ where: { sorteadoAt: { not: null } }, orderBy: { sorteadoAt: 'desc' } });
  if (!sorteo || !sorteo.sorteadoAt) return NextResponse.json({ error: 'Todavía no hay un sorteo realizado' }, { status: 404 });

  const acta = sorteo.actaLista as ActaCongelada | null;
  const fecha = diaDe(sorteo.sorteadoAt);

  if (!acta || !Array.isArray(acta.boletos)) {
    const minimo = {
      sorteoId: sorteo.id,
      titulo: sorteo.titulo,
      premio: sorteo.premio,
      sorteadoAt: sorteo.sorteadoAt.toISOString(),
      totalBoletos: sorteo.boletosAlSortear ?? 0,
      huellaLista: sorteo.huellaLista ?? '',
      ganadorCodigo: sorteo.ganadorCodigo ?? '',
      nota: 'Este sorteo se hizo antes de guardar el listado congelado de boletos.',
    };
    return new NextResponse(JSON.stringify(minimo, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="acta-sorteo-${fecha}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (formato === 'csv') {
    const filas = [
      ['Numero', 'Codigo', 'Participante', 'Ganador'].map(celdaCsv).join(','),
      ...acta.boletos.map((b) =>
        [b.n, b.codigo, b.correoTapado, b.n === acta.ganadorIndice + 1 ? 'SI' : ''].map(celdaCsv).join(',')
      ),
    ];
    return new NextResponse(`\uFEFF${filas.join('\r\n')}\r\n`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="acta-sorteo-publica-${fecha}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (formato === 'completo') {
    return new NextResponse(JSON.stringify(acta, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="acta-sorteo-verificable-${fecha}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const publica = {
    version: acta.version,
    titulo: acta.titulo,
    premio: acta.premio,
    sorteadoAt: acta.sorteadoAt,
    totalBoletos: acta.totalBoletos,
    huellaLista: acta.huellaLista,
    ganador: {
      boletoNumero: acta.ganadorIndice + 1,
      codigo: acta.ganadorCodigo,
      correoTapado: acta.ganadorTapado,
      origen: acta.ganadorOrigen,
    },
    boletos: acta.boletos.map((b) => ({ n: b.n, codigo: b.codigo, correoTapado: b.correoTapado })),
  };
  return new NextResponse(JSON.stringify(publica, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="acta-sorteo-publica-${fecha}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
