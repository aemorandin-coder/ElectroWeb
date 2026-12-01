'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { adminSpinner } from '@/lib/admin-ui';
import FichaProducto from '../_components/FichaProducto';

export default function EditProductPage() {
  const params = useParams();
  return (
    <Suspense
      fallback={(
        <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3">
          <div className={adminSpinner} />
          <p className="text-sm font-medium text-muted">Cargando producto…</p>
        </div>
      )}
    >
      <FichaProducto productId={params.id as string} />
    </Suspense>
  );
}
