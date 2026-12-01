import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { hasPermission } from '@/lib/auth-helpers';
import AsistenteCategoria from '../_components/AsistenteCategoria';
import { cargarDatosNuevaCategoria } from '../_components/servidor';

// G-79: creación guiada en 2 pasos (PLAN.md §1.9). Con ?padre=<id> preselecciona subcategoría.
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Nueva categoría' };

export default async function PaginaNuevaCategoria({
  searchParams,
}: {
  searchParams: Promise<{ padre?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!hasPermission(session, 'MANAGE_PRODUCTS')) redirect('/admin');
  const { padre } = await searchParams;
  const { raices, padreInicial } = await cargarDatosNuevaCategoria(padre);
  return <AsistenteCategoria raices={raices} padreInicial={padreInicial} />;
}
