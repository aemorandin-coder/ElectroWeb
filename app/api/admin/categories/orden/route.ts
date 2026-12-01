import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { cargarCategoriasAdmin } from '@/lib/categorias/arbol';
import { nombreDeSesion } from '@/lib/edicion/servidor';
import { publicarRecursoCambiado } from '@/lib/realtime/bus';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { reorderCategoriesSchema } from '@/lib/validations/category';

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = reorderCategoriesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Orden inválido' },
        { status: 400 },
      );
    }

    const items = parsed.data.items;
    await prisma.$transaction(
      items.map((item) =>
        prisma.category.updateMany({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        }),
      ),
    );

    await registrarAccionAdmin(
      session,
      'CATEGORY_REORDERED',
      { type: 'CATEGORY' },
      { cantidad: items.length, items: items.slice(0, 20) },
      request,
    );
    publicarRecursoCambiado('category:orden', 'actualizado', {
      id: session?.user?.id ?? '',
      nombre: nombreDeSesion(session),
    });
    revalidateStorefront();

    const lista = await cargarCategoriasAdmin();
    return NextResponse.json(lista);
  } catch {
    return NextResponse.json({ error: 'No se pudo guardar el orden de las categorías' }, { status: 500 });
  }
}
