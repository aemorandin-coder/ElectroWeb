import { notFound, redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { hasPermission } from '@/lib/auth-helpers';
import EditorCategoria from '../_components/EditorCategoria';
import { cargarDatosEditarCategoria } from '../_components/servidor';

// G-79: edición directa en 1 pantalla con vista previa, Antes → Después y OCC.
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Editar categoría' };

export default async function PaginaCambiarCategoria({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!hasPermission(session, 'MANAGE_PRODUCTS')) redirect('/admin');
  const { id } = await params;
  const datos = await cargarDatosEditarCategoria(id);
  if (!datos) notFound();

  return (
    <EditorCategoria
      key={datos.categoria.updatedAt}
      inicial={datos.categoria}
      raices={datos.raices}
      todas={datos.todas}
    />
  );
}
