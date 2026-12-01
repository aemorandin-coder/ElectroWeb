import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { hasPermission } from '@/lib/auth-helpers';
import { cargarCategoriasAdmin } from '@/lib/categorias/arbol';
import GestorCategorias from './_components/GestorCategorias';

// G-79: Server Component que carga las categorías con conteos reales desde la base sin doble fetch inicial.
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Categorías' };

export default async function CategoriesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string; nueva?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!hasPermission(session, 'MANAGE_PRODUCTS')) redirect('/admin');

  const [{ categoria, nueva }, categorias] = await Promise.all([
    searchParams,
    cargarCategoriasAdmin(),
  ]);

  return (
    <GestorCategorias
      initialCategories={categorias}
      initialSelectedId={typeof categoria === 'string' && categoria.trim() ? categoria.trim() : null}
      recienCreada={nueva === '1'}
    />
  );
}
