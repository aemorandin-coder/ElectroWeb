'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { toast } from 'react-hot-toast';
import { IconoArchivar, IconoChevronAbajo, IconoEliminar, IconoPaquete, IconoRestablecer } from '@/components/iconos';
import { adminDangerButton, adminSecondaryButton, adminSpinner } from '@/lib/admin-ui';
import { useConfirm } from '@/contexts/ConfirmDialogContext';
import { parseProductImages } from '@/lib/product-utils';

const DIAS = 30;
const POR_PAGINA = 30;
const fecha = new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dia = new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: 'numeric', month: 'long' });

interface ProductoPapelera {
  id: string;
  name: string;
  sku: string;
  images: unknown;
  mainImage: string | null;
  deletedAt: string;
  deletedByName: string | null;
  statusAntesDePapelera: string | null;
  eliminadoAt: string | null;
  _count?: { orderItems?: number };
}

const ESTADO_ANTES: Record<string, string> = { PUBLISHED: 'estaba activo', DRAFT: 'estaba en borrador', ARCHIVED: 'estaba archivado' };
const ordenes = (n: number) => `${n} ${n === 1 ? 'orden' : 'órdenes'}`;
const ventasDe = (p: ProductoPapelera) => p._count?.orderItems ?? 0;

function Miniatura({ p }: { p: ProductoPapelera }) {
  const src = p.mainImage || parseProductImages(p.images)[0];
  return (
    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line bg-white">
      {src ? (
        <Image src={src} alt="" fill sizes="56px" className="object-contain p-1" unoptimized={!src.startsWith('/')} />
      ) : (
        <div className="flex h-full items-center justify-center text-subtle">
          <IconoPaquete className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

function PaginadorCompacto({ pagina, paginas, onIr }: { pagina: number; paginas: number; onIr: (n: number) => void }) {
  if (paginas <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 pt-2">
      <button type="button" onClick={() => onIr(pagina - 1)} disabled={pagina <= 1} className={adminSecondaryButton}>Anterior</button>
      <span className="px-2 text-xs font-semibold tabular-nums text-muted">Página {pagina} de {paginas}</span>
      <button type="button" onClick={() => onIr(pagina + 1)} disabled={pagina >= paginas} className={adminSecondaryButton}>Siguiente</button>
    </div>
  );
}

export default function PapeleraProductos({
  puedeBorrarParaSiempre,
  recargas,
  eliminados,
  onCambio,
}: {
  puedeBorrarParaSiempre: boolean;
  recargas: number;
  eliminados: number;
  onCambio: () => void;
}) {
  const { confirm } = useConfirm();
  const [productos, setProductos] = useState<ProductoPapelera[] | null>(null);
  const [pagina, setPagina] = useState(1);
  const [paginas, setPaginas] = useState(1);
  const [totalPapelera, setTotalPapelera] = useState(0);
  const [cargadaEn, setCargadaEn] = useState(0);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [vaciando, setVaciando] = useState(false);
  const [propias, setPropias] = useState(0);

  const [verEliminados, setVerEliminados] = useState(false);
  const [listaEliminados, setListaEliminados] = useState<ProductoPapelera[] | null>(null);
  const [paginaEl, setPaginaEl] = useState(1);
  const [paginasEl, setPaginasEl] = useState(1);

  useEffect(() => {
    let vigente = true;
    fetch(`/api/products?papelera=true&pagina=${pagina}&porPagina=${POR_PAGINA}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => {
        if (!vigente) return;
        setCargadaEn(Date.now());
        if (datos && Array.isArray(datos.productos)) {
          setProductos(datos.productos as ProductoPapelera[]);
          setTotalPapelera(Number(datos.total) || datos.productos.length);
          setPaginas(Number(datos.paginas) || 1);
          if (typeof datos.pagina === 'number' && datos.pagina !== pagina) setPagina(datos.pagina);
        } else if (Array.isArray(datos)) {
          setProductos(datos as ProductoPapelera[]);
          setTotalPapelera(datos.length);
          setPaginas(1);
        } else {
          toast.error('No se pudo cargar la papelera');
          setProductos([]);
        }
      })
      .catch(() => { if (vigente) setProductos([]); });
    return () => { vigente = false; };
  }, [recargas, propias, pagina]);

  useEffect(() => {
    if (!verEliminados) return;
    let vigente = true;
    fetch(`/api/products?papelera=eliminados&pagina=${paginaEl}&porPagina=${POR_PAGINA}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => {
        if (!vigente) return;
        if (datos && Array.isArray(datos.productos)) {
          setListaEliminados(datos.productos as ProductoPapelera[]);
          setPaginasEl(Number(datos.paginas) || 1);
        } else {
          setListaEliminados(Array.isArray(datos) ? (datos as ProductoPapelera[]) : []);
        }
      })
      .catch(() => { if (vigente) setListaEliminados([]); });
    return () => { vigente = false; };
  }, [verEliminados, recargas, propias, paginaEl]);

  const restaurar = async (p: ProductoPapelera) => {
    setOcupado(p.id);
    try {
      const r = await fetch(`/api/products/${p.id}/restaurar${p.eliminadoAt ? '' : '?desde=papelera'}`, { method: 'POST' });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(data.error || 'No se pudo restaurar'); return; }
      toast.success(p.eliminadoAt ? `"${p.name}" volvió al catálogo como borrador` : `"${p.name}" volvió al catálogo`);
      setPropias((n) => n + 1);
      onCambio();
    } finally {
      setOcupado(null);
    }
  };

  const borrarUno = async (p: ProductoPapelera): Promise<'borrado' | 'conservado' | null> => {
    const r = await fetch(`/api/products/${p.id}?definitivo=1`, { method: 'DELETE' });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(`"${p.name}": ${data.error || 'no se pudo borrar'}`); return null; }
    return data.conservado ? 'conservado' : 'borrado';
  };

  const borrarParaSiempre = async (p: ProductoPapelera) => {
    const ventas = ventasDe(p);
    const ok = await confirm({
      title: ventas > 0 ? 'Eliminar de la lista' : 'Borrar para siempre',
      message: ventas > 0
        ? `"${p.name}" tiene ${ordenes(ventas)}. Al eliminarlo sale de la papelera, de la lista y de la tienda, pero sus órdenes, garantías y reseñas históricas siguen intactas (se conserva oculto).`
        : `¿Borrar "${p.name}" para siempre? Esto no se puede deshacer: se pierden también sus reseñas, favoritos y códigos sin vender.`,
      confirmText: ventas > 0 ? 'Eliminar de la lista' : 'Borrar para siempre',
      cancelText: 'Cancelar',
      type: 'danger',
    });
    if (!ok) return;
    setOcupado(p.id);
    try {
      const resultado = await borrarUno(p);
      if (!resultado) return;
      toast.success(resultado === 'conservado'
        ? `"${p.name}" salió de la papelera (historial de ${ordenes(ventas)} conservado).`
        : `"${p.name}" se borró para siempre`);
      setPropias((n) => n + 1);
      onCambio();
    } finally {
      setOcupado(null);
    }
  };

  const vaciar = async () => {
    if (!productos || productos.length === 0) return;
    const conVentas = productos.filter((p) => ventasDe(p) > 0).length;
    const sinVentas = productos.length - conVentas;
    const partes = [
      sinVentas > 0 ? `${sinVentas} ${sinVentas === 1 ? 'se borra' : 'se borran'} para siempre, con sus reseñas, favoritos y códigos sin vender` : '',
      conVentas > 0 ? `${conVentas} ${conVentas === 1 ? 'tiene ventas: se conserva oculto' : 'tienen ventas: se conservan ocultos'} para que sus órdenes sigan completas` : '',
    ].filter(Boolean);
    const ok = await confirm({
      title: `Vaciar esta página de la papelera (${productos.length})`,
      message: `${partes.join('. ')}. Ninguno vuelve a la lista. Esto no se puede deshacer desde aquí.`,
      confirmText: 'Vaciar esta página',
      cancelText: 'Cancelar',
      type: 'danger',
    });
    if (!ok) return;
    setVaciando(true);
    let borrados = 0;
    let conservados = 0;
    try {
      for (const p of productos) {
        const resultado = await borrarUno(p);
        if (resultado === 'borrado') borrados++;
        if (resultado === 'conservado') conservados++;
      }
      const texto = [
        borrados > 0 ? `${borrados} ${borrados === 1 ? 'borrado' : 'borrados'} para siempre` : '',
        conservados > 0 ? `${conservados} ${conservados === 1 ? 'eliminado de la lista' : 'eliminados de la lista'} (con ventas)` : '',
      ].filter(Boolean).join(' · ');
      if (texto) toast.success(texto);
    } finally {
      setVaciando(false);
      setPropias((n) => n + 1);
      onCambio();
    }
  };

  if (productos === null) {
    return <div className="flex justify-center py-12" role="status" aria-label="Cargando la papelera"><div className={adminSpinner} /></div>;
  }

  return (
    <div className="space-y-3">
      {productos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
          <IconoEliminar className="mx-auto mb-2 h-6 w-6 text-subtle" aria-hidden="true" />
          <p className="font-semibold text-ink">La papelera está vacía</p>
          <p className="mt-1 text-sm text-muted">Lo que muevas aquí se puede restaurar durante {DIAS} días.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 text-sm text-ink-soft sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1">
              Estos productos no se ven en la tienda. Se pueden restaurar durante {DIAS} días; después se borran solos. Los que tienen ventas salen de aquí como eliminados ocultos para conservar sus órdenes completas.
              {totalPapelera > POR_PAGINA && ` Mostrando ${productos.length} de ${totalPapelera}.`}
              {puedeBorrarParaSiempre ? '' : ' Solo el dueño puede limpiarlos antes.'}
            </p>
            {puedeBorrarParaSiempre && productos.length > 1 && (
              <button type="button" onClick={() => void vaciar()} disabled={vaciando || ocupado !== null} className={`${adminDangerButton} shrink-0`}>
                <IconoEliminar className="h-4 w-4" aria-hidden="true" /> {vaciando ? 'Limpiando…' : 'Vaciar página'}
              </button>
            )}
          </div>
          <ul className="space-y-2">
            {productos.map((p) => {
              const vence = new Date(new Date(p.deletedAt).getTime() + DIAS * 24 * 3_600_000);
              const ventas = ventasDe(p);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-3">
                  <Miniatura p={p} />
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                    <p className="truncate font-mono text-xs text-muted">{p.sku}</p>
                    <p className="text-xs text-muted">
                      {p.deletedByName ?? 'Alguien del equipo'} lo movió el {fecha.format(new Date(p.deletedAt))}
                      {p.statusAntesDePapelera ? ` (${ESTADO_ANTES[p.statusAntesDePapelera] ?? ''})` : ''} · {vence.getTime() > cargadaEn ? `se borra el ${dia.format(vence)}` : 'se borra en la próxima limpieza'}
                    </p>
                    {ventas > 0 && <p className="text-xs font-medium text-ink-soft">Tiene {ordenes(ventas)}: se conservará oculto sin volver a la lista.</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void restaurar(p)} disabled={ocupado === p.id || vaciando} className={adminSecondaryButton}>
                      <IconoRestablecer className="h-4 w-4" aria-hidden="true" /> Restaurar
                    </button>
                    {puedeBorrarParaSiempre && (
                      <button type="button" onClick={() => void borrarParaSiempre(p)} disabled={ocupado === p.id || vaciando} className={adminDangerButton}>
                        <IconoEliminar className="h-4 w-4" aria-hidden="true" /> {ventas > 0 ? 'Eliminar de la lista' : 'Borrar para siempre'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <PaginadorCompacto pagina={pagina} paginas={paginas} onIr={setPagina} />
        </>
      )}

      {eliminados > 0 && (
        <section className="rounded-2xl border border-line bg-white">
          <button
            type="button"
            onClick={() => setVerEliminados((v) => !v)}
            aria-expanded={verEliminados}
            aria-controls="productos-eliminados"
            className="flex min-h-12 w-full items-center gap-2 px-4 text-left text-sm font-semibold text-ink"
          >
            <IconoArchivar className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <span className="min-w-0 flex-1">Eliminados que se conservan por sus ventas ({eliminados})</span>
            <IconoChevronAbajo className={`h-4 w-4 shrink-0 text-muted transition-transform ${verEliminados ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {verEliminados && (
            <div id="productos-eliminados" className="space-y-2 border-t border-line p-3">
              <p className="text-xs text-muted">
                No están en la lista ni en la tienda. Se guardan para que sus órdenes, garantías y reseñas sigan completas.
                {puedeBorrarParaSiempre ? ' Si vuelves a venderlo, recupéralo: vuelve como borrador.' : ' Solo el dueño puede recuperarlos.'}
              </p>
              {listaEliminados === null ? (
                <div className="flex justify-center py-6" role="status" aria-label="Cargando los eliminados"><div className="h-6 w-6 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" /></div>
              ) : (
                <>
                  <ul className="space-y-2">
                    {listaEliminados.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
                        <Miniatura p={p} />
                        <div className="min-w-0 flex-1 basis-56">
                          <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                          <p className="truncate font-mono text-xs text-muted">{p.sku}</p>
                          <p className="text-xs text-muted">Eliminado el {p.eliminadoAt ? fecha.format(new Date(p.eliminadoAt)) : '—'} · {ordenes(ventasDe(p))}</p>
                        </div>
                        {puedeBorrarParaSiempre && (
                          <button type="button" onClick={() => void restaurar(p)} disabled={ocupado === p.id} className={adminSecondaryButton}>
                            <IconoRestablecer className="h-4 w-4" aria-hidden="true" /> Recuperar como borrador
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  <PaginadorCompacto pagina={paginaEl} paginas={paginasEl} onIr={setPaginaEl} />
                </>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
