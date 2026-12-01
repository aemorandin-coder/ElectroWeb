'use client';

import { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import Opcion from '@/components/admin/Opcion';
import {
  IconoAdvertencia,
  IconoCerrar,
  IconoEliminar,
  IconoEnlace,
  IconoFlechaDerecha,
  IconoLista,
  IconoTienda,
} from '@/components/iconos';
import ModalDialog from '@/components/ui/ModalDialog';
import {
  adminDangerButton,
  adminIconButton,
  adminInput,
  adminModalBody,
  adminModalFooter,
  adminModalHeader,
  adminModalTitle,
  adminNotice,
  adminSecondaryButton,
  adminSpinner,
} from '@/lib/admin-ui';
import type { AdminCategoryDTO } from '@/lib/dto/category';

interface Props {
  abierta: boolean;
  categoria: AdminCategoryDTO | null;
  todas: AdminCategoryDTO[];
  onCerrar: () => void;
  onEliminada: (eliminadaId: string, destinoId?: string | null) => void;
}

export default function ModalEliminarCategoria({
  abierta,
  categoria,
  todas,
  onCerrar,
  onEliminada,
}: Props) {
  return (
    <ModalDialog
      open={abierta && Boolean(categoria)}
      onClose={onCerrar}
      size="lg"
      role="alertdialog"
      ariaLabelledBy="modal-eliminar-cat-titulo"
    >
      {categoria && (
        <ContenidoEliminar
          key={categoria.id}
          categoria={categoria}
          todas={todas}
          onCerrar={onCerrar}
          onEliminada={onEliminada}
        />
      )}
    </ModalDialog>
  );
}

function ContenidoEliminar({
  categoria,
  todas,
  onCerrar,
  onEliminada,
}: {
  categoria: AdminCategoryDTO;
  todas: AdminCategoryDTO[];
  onCerrar: () => void;
  onEliminada: (eliminadaId: string, destinoId?: string | null) => void;
}) {
  const tieneProductos =
    categoria.conteo.directo > 0 ||
    categoria.conteo.papelera > 0 ||
    (!categoria.parentId && categoria.conteo.eliminados > 0);
  const tieneSubcategorias = categoria.conteo.subcategorias > 0;
  const requiereDestino = tieneProductos || tieneSubcategorias;

  const candidatas = useMemo(() => {
    const porId = new Map(todas.map((c) => [c.id, c]));
    return todas
      .filter((c) => c.id !== categoria.id)
      .map((c) => {
        const padre = c.parentId ? porId.get(c.parentId) : null;
        return {
          ...c,
          etiqueta: padre ? `${padre.name} / ${c.name}` : c.isDepartment ? `${c.name} (Departamento)` : c.name,
        };
      });
  }, [todas, categoria.id]);

  const raicesValidas = useMemo(
    () => todas.filter((c) => c.parentId === null && c.id !== categoria.id),
    [todas, categoria.id],
  );

  const destinoInicial = useMemo(() => {
    if (categoria.parentId && candidatas.some((c) => c.id === categoria.parentId)) {
      return categoria.parentId;
    }
    return candidatas[0]?.id ?? '';
  }, [categoria.parentId, candidatas]);

  const [modoVacia, setModoVacia] = useState<'eliminar' | 'fusionar'>('eliminar');
  const [destinoId, setDestinoId] = useState(destinoInicial);
  const [subcategoriasModo, setSubcategoriasModo] = useState<'promover' | 'mover'>('promover');
  const [subcategoriasDestinoId, setSubcategoriasDestinoId] = useState(() => {
    const destEsRaiz = raicesValidas.find((r) => r.id === destinoInicial);
    return destEsRaiz?.id ?? raicesValidas[0]?.id ?? '';
  });
  const [avisoEdicion, setAvisoEdicion] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const usaFusion = requiereDestino || modoVacia === 'fusionar';

  const inventario = useMemo(() => {
    const partes: string[] = [];
    if (categoria.conteo.publicados > 0) {
      partes.push(
        `${categoria.conteo.publicados} ${categoria.conteo.publicados === 1 ? 'producto publicado' : 'productos publicados'}`,
      );
    }
    const noPublicados = categoria.conteo.borradores + categoria.conteo.archivados;
    if (noPublicados > 0) {
      partes.push(`${noPublicados} en borrador o archivados`);
    }
    if (categoria.conteo.papelera > 0) {
      partes.push(`${categoria.conteo.papelera} en la papelera`);
    }
    if (!categoria.parentId && categoria.conteo.eliminados > 0) {
      partes.push(`${categoria.conteo.eliminados} en historial de eliminados`);
    }
    if (categoria.conteo.subcategorias > 0) {
      partes.push(
        `${categoria.conteo.subcategorias} ${categoria.conteo.subcategorias === 1 ? 'subcategoría' : 'subcategorías'}`,
      );
    }
    if (categoria.promocionesCount > 0) {
      partes.push(
        `${categoria.promocionesCount} ${categoria.promocionesCount === 1 ? 'promoción asociada' : 'promociones asociadas'}`,
      );
    }
    return partes;
  }, [categoria]);

  const destinoActual = candidatas.find((c) => c.id === destinoId) ?? null;

  const puedeConfirmar = useMemo(() => {
    if (eliminando) return false;
    if (usaFusion && !destinoId) return false;
    if (tieneSubcategorias && subcategoriasModo === 'mover' && !subcategoriasDestinoId) return false;
    return true;
  }, [eliminando, usaFusion, destinoId, tieneSubcategorias, subcategoriasModo, subcategoriasDestinoId]);

  const ejecutar = async (forzar = false) => {
    if (!puedeConfirmar) return;
    setEliminando(true);
    try {
      const qs = new URLSearchParams({ id: categoria.id });
      if (forzar) qs.set('forzar', '1');

      const body = usaFusion
        ? JSON.stringify({
            destinoId,
            ...(tieneSubcategorias
              ? {
                  subcategoriasModo,
                  ...(subcategoriasModo === 'mover' ? { subcategoriasDestinoId } : {}),
                }
              : {}),
          })
        : undefined;

      const res = await fetch(`/api/categories?${qs.toString()}`, {
        method: 'DELETE',
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body } : {}),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        conflicto?: string;
        fusionada?: boolean;
      } | null;

      if (res.status === 409 && data?.conflicto === 'en_edicion') {
        setAvisoEdicion(data.error || 'Otra persona del equipo está editando esta categoría ahora mismo.');
        return;
      }

      if (!res.ok) {
        toast.error(data?.error || 'No se pudo eliminar la categoría');
        return;
      }

      toast.success(
        usaFusion && destinoActual
          ? `Categoría fusionada en "${destinoActual.name}" con redirección 308`
          : 'Categoría eliminada',
      );
      onEliminada(categoria.id, usaFusion ? destinoId : null);
      onCerrar();
    } catch {
      toast.error('Error de conexión al eliminar la categoría');
    } finally {
      setEliminando(false);
    }
  };

  return (
    <>
      <div className={adminModalHeader}>
        <h2 id="modal-eliminar-cat-titulo" className={adminModalTitle}>
          {requiereDestino ? `Mover y eliminar "${categoria.name}"` : `Eliminar "${categoria.name}"`}
        </h2>
        <button
          type="button"
          onClick={onCerrar}
          className={`${adminIconButton} h-11 w-11`}
          aria-label="Cerrar diálogo"
        >
          <IconoCerrar className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className={`${adminModalBody} space-y-4`}>
        {requiereDestino ? (
          <div className={`${adminNotice('warning')} flex items-start gap-3`}>
            <IconoAdvertencia aria-hidden="true" />
            <div className="space-y-1 text-sm text-ink">
              <p className="font-semibold">
                Esta categoría tiene {inventario.join(', ')}.
              </p>
              <p className="text-ink-soft">
                Elige a qué categoría pasar todo en un solo paso. No se borrará ningún producto y la dirección{' '}
                <code className="rounded bg-white px-1 py-0.5 text-xs">/categorias/{categoria.slug}</code>{' '}
                redirigirá de forma permanente (308).
              </p>
            </div>
          </div>
        ) : (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-ink">
              Esta categoría está vacía. ¿Qué quieres hacer con su dirección?
            </legend>
            <div role="radiogroup" aria-label="Modo de eliminación" className="grid gap-2">
              <Opcion
                role="radio"
                aria-checked={modoVacia === 'eliminar'}
                elegida={modoVacia === 'eliminar'}
                onClick={() => setModoVacia('eliminar')}
                icono={IconoEliminar}
                titulo="Eliminar definitivamente"
                detalle={`Borra "${categoria.name}" sin dejar redirección en /categorias/${categoria.slug}.`}
              />
              <Opcion
                role="radio"
                aria-checked={modoVacia === 'fusionar'}
                elegida={modoVacia === 'fusionar'}
                disabled={candidatas.length === 0}
                onClick={() => setModoVacia('fusionar')}
                icono={IconoEnlace}
                titulo="Fusionar y redirigir dirección (308)"
                detalle={
                  candidatas.length === 0
                    ? 'No hay otra categoría disponible para redirigir.'
                    : `Quien abra /categorias/${categoria.slug} irá directo a la categoría que elijas.`
                }
              />
            </div>
          </fieldset>
        )}

        {usaFusion && (
          <div className="space-y-4">
            {candidatas.length === 0 ? (
              <div className={`${adminNotice('warning')} flex items-start gap-3`}>
                <IconoAdvertencia aria-hidden="true" />
                <p className="text-sm text-ink">
                  Crea primero otra categoría para poder mover estos datos antes de eliminarla.
                </p>
              </div>
            ) : (
              <div>
                <label htmlFor="cat-eliminar-destino" className="mb-1.5 block text-sm font-semibold text-ink">
                  {tieneProductos
                    ? 'Mover productos, promociones y dirección hacia:'
                    : 'Redirigir dirección y fusionar hacia:'}
                </label>
                <select
                  id="cat-eliminar-destino"
                  value={destinoId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setDestinoId(next);
                    if (raicesValidas.some((r) => r.id === next)) {
                      setSubcategoriasDestinoId(next);
                    }
                  }}
                  className={adminInput()}
                >
                  {candidatas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.etiqueta}
                    </option>
                  ))}
                </select>
                {destinoActual && (
                  <p className="mt-1.5 flex flex-wrap items-center gap-1 text-xs text-muted">
                    <code>/categorias/{categoria.slug}</code>
                    <IconoFlechaDerecha className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <code className="font-semibold text-brand-700">/categorias/{destinoActual.slug}</code>
                    <span>(redirección 308 permanente)</span>
                  </p>
                )}
              </div>
            )}

            {tieneSubcategorias && (
              <div className="border-t border-line pt-4">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-ink">
                  ¿Qué hacemos con sus {categoria.conteo.subcategorias}{' '}
                  {categoria.conteo.subcategorias === 1 ? 'subcategoría' : 'subcategorías'}?
                </legend>
                <div role="radiogroup" aria-label="Destino de subcategorías" className="grid gap-2">
                  <Opcion
                    role="radio"
                    aria-checked={subcategoriasModo === 'promover'}
                    elegida={subcategoriasModo === 'promover'}
                    onClick={() => setSubcategoriasModo('promover')}
                    icono={IconoTienda}
                    titulo="Convertirlas en categorías principales"
                    detalle="Quedan en el primer nivel sin perder sus propios productos."
                  />
                  <Opcion
                    role="radio"
                    aria-checked={subcategoriasModo === 'mover'}
                    elegida={subcategoriasModo === 'mover'}
                    disabled={raicesValidas.length === 0}
                    onClick={() => setSubcategoriasModo('mover')}
                    icono={IconoLista}
                    titulo="Moverlas dentro de otra categoría principal"
                    detalle={
                      raicesValidas.length === 0
                        ? 'No hay otra categoría principal disponible.'
                        : 'Siguen siendo subcategorías bajo el padre que elijas (máximo 2 niveles).'
                    }
                  />
                </div>

                {subcategoriasModo === 'mover' && raicesValidas.length > 0 && (
                  <div className="pt-1">
                    <label htmlFor="cat-eliminar-sub-destino" className="mb-1.5 block text-xs font-semibold text-ink-soft">
                      Categoría principal que recibirá las subcategorías
                    </label>
                    <select
                      id="cat-eliminar-sub-destino"
                      value={subcategoriasDestinoId}
                      onChange={(e) => setSubcategoriasDestinoId(e.target.value)}
                      className={`${adminInput()} sm:max-w-sm`}
                    >
                      {raicesValidas.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                          {r.isDepartment ? ' (Departamento)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                </fieldset>
              </div>
            )}
          </div>
        )}

        {avisoEdicion && (
          <div className={`${adminNotice('warning')} flex items-start gap-3`} role="alert">
            <IconoAdvertencia aria-hidden="true" />
            <div className="space-y-1 text-sm text-ink">
              <p className="font-semibold">{avisoEdicion}</p>
              <p className="text-ink-soft">
                Si confirmas de nuevo, la categoría se eliminará de todos modos y esa persona verá el aviso.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className={adminModalFooter}>
        <button type="button" onClick={onCerrar} disabled={eliminando} className={adminSecondaryButton}>
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => void ejecutar(Boolean(avisoEdicion))}
          disabled={!puedeConfirmar}
          className={adminDangerButton}
        >
          {eliminando ? (
            <>
              <span className={adminSpinner} aria-hidden="true" /> Procesando…
            </>
          ) : avisoEdicion ? (
            'Eliminar de todos modos'
          ) : usaFusion ? (
            'Mover, fusionar y eliminar'
          ) : (
            'Eliminar categoría'
          )}
        </button>
      </div>
    </>
  );
}
