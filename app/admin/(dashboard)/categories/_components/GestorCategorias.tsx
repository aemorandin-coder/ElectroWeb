'use client';

import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'react-hot-toast';
import CategoryIconRenderer from '@/components/CategoryIconRenderer';
import Filtros, { type Filtro } from '@/components/admin/Filtros';
import {
  IconoAbrirAparte,
  IconoBuscar,
  IconoCerrar,
  IconoChevronAbajo,
  IconoChevronDerecha,
  IconoCopiar,
  IconoCuadricula,
  IconoEditar,
  IconoEliminar,
  IconoFlechaAbajo,
  IconoFlechaArriba,
  IconoInfo,
  IconoLista,
  IconoMas,
  IconoOferta,
  IconoPaquete,
  IconoTienda,
  IconoVer,
} from '@/components/iconos';
import ModalDialog from '@/components/ui/ModalDialog';
import {
  adminBadge,
  adminCard,
  adminCardFlush,
  adminDato,
  adminEmpty,
  adminIconButton,
  adminInput,
  adminModalBody,
  adminModalHeader,
  adminModalTitle,
  adminNotice,
  adminPageHeaderCompact,
  adminPageStack,
  adminPageSubtitle,
  adminPageTitle,
  adminPrimaryButton,
  adminSecondaryButton,
} from '@/lib/admin-ui';
import type { AdminCategoryDTO } from '@/lib/dto/category';
import { useCargarAlMontar } from '@/lib/hooks/useCargarAlMontar';
import type { PersonaEnLinea } from '@/lib/realtime/eventos';
import { useTiempoReal } from '@/lib/realtime/hooks';
import { normalizarTexto } from '@/lib/validations/category';
import ModalEliminarCategoria from './ModalEliminarCategoria';

type FiltroCategoria = 'todas' | 'visibles' | 'ocultas' | 'departamentos';

interface NodoArbol {
  raiz: AdminCategoryDTO;
  hijas: AdminCategoryDTO[];
}

function esVisibleEnTienda(c: AdminCategoryDTO): boolean {
  return (c.parentId ? c.conteo.publicados : c.conteo.publicadosConHijas) > 0;
}

function publicadosEfectivos(c: AdminCategoryDTO): number {
  return c.parentId ? c.conteo.publicados : c.conteo.publicadosConHijas;
}

interface Props {
  initialCategories: AdminCategoryDTO[];
  initialSelectedId: string | null;
  recienCreada: boolean;
}

/**
 * G-79: gestor en árbol de Categorías (maestro-detalle en escritorio, hoja modal en móvil < lg).
 * Muestra visibilidad real derivada (A1), reordenamiento manual persistente, presencia en vivo,
 * búsqueda sin acentos y eliminación/fusión atómica con redirección 308.
 */
export default function GestorCategorias({
  initialCategories,
  initialSelectedId,
  recienCreada,
}: Props) {
  const { data: sesion } = useSession();
  const yo = sesion?.user?.id;

  const [categorias, setCategorias] = useState<AdminCategoryDTO[]>(initialCategories);
  const [filtro, setFiltro] = useState<FiltroCategoria>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [seleccionadaId, setSeleccionadaId] = useState<string | null>(() => {
    if (initialSelectedId && initialCategories.some((c) => c.id === initialSelectedId)) {
      return initialSelectedId;
    }
    return initialCategories[0]?.id ?? null;
  });
  const [detalleMovilAbierto, setDetalleMovilAbierto] = useState(false);
  const [mostrarAvisoNueva, setMostrarAvisoNueva] = useState(recienCreada);
  const [colapsadas, setColapsadas] = useState<Record<string, boolean>>({});
  const [editoresPorId, setEditoresPorId] = useState<Record<string, PersonaEnLinea[]>>({});
  const [guardandoOrden, setGuardandoOrden] = useState(false);
  const [eliminarObjetivo, setEliminarObjetivo] = useState<AdminCategoryDTO | null>(null);

  const recargar = useCallback(async () => {
    try {
      const res = await fetch('/api/categories', { cache: 'no-store' });
      if (!res.ok) return;
      const lista = (await res.json()) as AdminCategoryDTO[];
      if (Array.isArray(lista)) {
        setCategorias(lista);
      }
    } catch {
      // Silencioso en recarga en segundo plano
    }
  }, []);

  useCargarAlMontar(async () => {
    try {
      const res = await fetch('/api/admin/presencia?tipo=category', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { presentes?: Record<string, PersonaEnLinea[]> };
      if (data.presentes) setEditoresPorId(data.presentes);
    } catch {
      // Presencia opcional
    }
  }, []);

  useTiempoReal((evento) => {
    if (evento.tipo === 'admin:presencia' && evento.recurso.startsWith('category:')) {
      const id = evento.recurso.slice('category:'.length);
      const otros = yo ? evento.editores.filter((e) => e.id !== yo) : evento.editores;
      setEditoresPorId((prev) => {
        if (otros.length === 0) {
          if (!(id in prev)) return prev;
          const copia = { ...prev };
          delete copia[id];
          return copia;
        }
        return { ...prev, [id]: otros };
      });
    }
    if (evento.tipo === 'admin:recurso_cambiado' && evento.recurso.startsWith('category:')) {
      if (!yo || evento.por.id !== yo) {
        void recargar();
      }
    }
  });

  const porId = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);

  const arbolCompleto = useMemo<NodoArbol[]>(() => {
    const hijasPorPadre = new Map<string, AdminCategoryDTO[]>();
    const raices: AdminCategoryDTO[] = [];

    for (const c of categorias) {
      if (c.parentId && porId.has(c.parentId)) {
        const lista = hijasPorPadre.get(c.parentId) ?? [];
        lista.push(c);
        hijasPorPadre.set(c.parentId, lista);
      } else {
        raices.push(c);
      }
    }

    return raices.map((raiz) => ({
      raiz,
      hijas: hijasPorPadre.get(raiz.id) ?? [],
    }));
  }, [categorias, porId]);

  const resumen = useMemo(() => {
    let raices = 0;
    let subcategorias = 0;
    let visibles = 0;
    let ocultas = 0;
    let departamentos = 0;
    let masSurtida: AdminCategoryDTO | null = null;

    for (const c of categorias) {
      if (c.parentId) subcategorias += 1;
      else raices += 1;
      if (esVisibleEnTienda(c)) visibles += 1;
      else ocultas += 1;
      const padre = c.parentId ? porId.get(c.parentId) : null;
      if (c.isDepartment || padre?.isDepartment) departamentos += 1;
      if (!c.parentId) {
        if (!masSurtida || c.conteo.publicadosConHijas > masSurtida.conteo.publicadosConHijas) {
          masSurtida = c;
        }
      }
    }

    return {
      total: categorias.length,
      raices,
      subcategorias,
      visibles,
      ocultas,
      departamentos,
      masSurtida: masSurtida && masSurtida.conteo.publicadosConHijas > 0 ? masSurtida : null,
    };
  }, [categorias, porId]);

  const filtrosConfig = useMemo<ReadonlyArray<Filtro<FiltroCategoria>>>(
    () => [
      {
        valor: 'todas',
        etiqueta: 'Todas',
        ayuda: 'Muestra el árbol completo de categorías y subcategorías',
        Icono: IconoCuadricula,
        cuenta: resumen.total,
      },
      {
        valor: 'visibles',
        etiqueta: 'En tienda',
        ayuda: 'Tienen al menos 1 producto publicado y aparecen en /categorias',
        Icono: IconoTienda,
        cuenta: resumen.visibles,
      },
      {
        valor: 'ocultas',
        etiqueta: 'Ocultas',
        ayuda: 'Tienen 0 productos publicados; se ocultan solas en la tienda',
        Icono: IconoVer,
        cuenta: resumen.ocultas,
      },
      {
        valor: 'departamentos',
        etiqueta: 'Departamentos',
        ayuda: 'Vitrinas aparte de Tecnología (como Ferretería) y sus subcategorías',
        Icono: IconoPaquete,
        cuenta: resumen.departamentos,
      },
    ],
    [resumen],
  );

  const arbolFiltrado = useMemo<NodoArbol[]>(() => {
    const q = normalizarTexto(busqueda);

    const coincideFiltro = (c: AdminCategoryDTO, esDeptoPadre: boolean): boolean => {
      if (filtro === 'visibles') return esVisibleEnTienda(c);
      if (filtro === 'ocultas') return !esVisibleEnTienda(c);
      if (filtro === 'departamentos') return c.isDepartment || esDeptoPadre;
      return true;
    };

    const coincideTexto = (c: AdminCategoryDTO): boolean => {
      if (!q) return true;
      return (
        normalizarTexto(c.name).includes(q) ||
        normalizarTexto(c.slug).includes(q) ||
        normalizarTexto(c.description ?? '').includes(q)
      );
    };

    const resultado: NodoArbol[] = [];
    for (const nodo of arbolCompleto) {
      const raizOk = coincideFiltro(nodo.raiz, false) && coincideTexto(nodo.raiz);
      const hijasOk = nodo.hijas.filter(
        (h) => coincideFiltro(h, nodo.raiz.isDepartment) && coincideTexto(h),
      );

      if (raizOk) {
        const hijasMostrar =
          q || filtro !== 'todas'
            ? hijasOk.length > 0
              ? hijasOk
              : nodo.hijas.filter((h) => coincideFiltro(h, nodo.raiz.isDepartment))
            : nodo.hijas;
        resultado.push({ raiz: nodo.raiz, hijas: hijasMostrar });
      } else if (hijasOk.length > 0) {
        resultado.push({ raiz: nodo.raiz, hijas: hijasOk });
      }
    }
    return resultado;
  }, [arbolCompleto, filtro, busqueda]);

  const seleccionada = useMemo(() => {
    if (seleccionadaId && porId.has(seleccionadaId)) return porId.get(seleccionadaId)!;
    return arbolFiltrado[0]?.raiz ?? categorias[0] ?? null;
  }, [seleccionadaId, porId, arbolFiltrado, categorias]);

  const puedeReordenar = filtro === 'todas' && !busqueda.trim() && !guardandoOrden;

  const moverEnGrupo = async (grupo: AdminCategoryDTO[], indice: number, direccion: -1 | 1) => {
    const destino = indice + direccion;
    if (!puedeReordenar || destino < 0 || destino >= grupo.length) return;

    const reordenado = [...grupo];
    const [movida] = reordenado.splice(indice, 1);
    reordenado.splice(destino, 0, movida);

    const items = reordenado.map((c, idx) => ({ id: c.id, sortOrder: idx + 1 }));
    const ordenPorId = new Map(items.map((it) => [it.id, it.sortOrder]));

    const anterior = categorias;
    setGuardandoOrden(true);
    setCategorias((prev) =>
      prev.map((c) => (ordenPorId.has(c.id) ? { ...c, sortOrder: ordenPorId.get(c.id)! } : c)),
    );

    try {
      const res = await fetch('/api/admin/categories/orden', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const data = (await res.json().catch(() => null)) as
        | AdminCategoryDTO[]
        | { error?: string }
        | null;
      if (!res.ok || !Array.isArray(data)) {
        setCategorias(anterior);
        const msg = data && !Array.isArray(data) ? data.error : null;
        toast.error(msg || 'No se pudo guardar el nuevo orden');
        return;
      }
      setCategorias(data);
      toast.success('Orden actualizado');
    } catch {
      setCategorias(anterior);
      toast.error('Error de conexión al guardar el orden');
    } finally {
      setGuardandoOrden(false);
    }
  };

  const copiarEnlace = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/categorias/${slug}`);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };

  const abrirDetalle = (id: string) => {
    setSeleccionadaId(id);
    if (typeof window !== 'undefined' && !window.matchMedia('(min-width: 1024px)').matches) {
      setDetalleMovilAbierto(true);
    }
  };

  const raicesConHijas = useMemo(
    () => arbolCompleto.filter((n) => n.hijas.length > 0).map((n) => n.raiz.id),
    [arbolCompleto],
  );
  const todasColapsadas =
    raicesConHijas.length > 0 && raicesConHijas.every((id) => Boolean(colapsadas[id]));

  const alternarTodas = () => {
    if (todasColapsadas) {
      setColapsadas({});
    } else {
      setColapsadas(Object.fromEntries(raicesConHijas.map((id) => [id, true])));
    }
  };

  const renderDetalle = (cat: AdminCategoryDTO, enModalMovil: boolean) => {
    const padre = cat.parentId ? porId.get(cat.parentId) ?? null : null;
    const hijas = categorias.filter((c) => c.parentId === cat.id);
    const visible = esVisibleEnTienda(cat);
    const editores = editoresPorId[cat.id] ?? [];

    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="iconos-marca flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <CategoryIconRenderer iconName={cat.icon} categoryName={cat.name} className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            {!enModalMovil && (
              <h2 className="text-lg font-semibold text-ink [overflow-wrap:anywhere]">{cat.name}</h2>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={adminBadge(visible ? 'success' : 'neutral')}>
                {visible ? 'Visible en tienda' : 'Oculta en tienda'}
              </span>
              {cat.isDepartment && (
                <span className={adminDato}>
                  <IconoTienda className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                  Departamento
                </span>
              )}
              {padre && (
                <button
                  type="button"
                  onClick={() => setSeleccionadaId(padre.id)}
                  className={`${adminDato} hover:border-brand-200 hover:bg-brand-50`}
                >
                  Dentro de {padre.name}
                </button>
              )}
            </div>
            <p className="text-xs text-muted">
              <code>/categorias/{cat.slug}</code>
              {cat.sortOrder > 0 ? ` · Orden #${cat.sortOrder}` : ' · Orden automático'}
            </p>
          </div>
        </div>

        {editores.length > 0 && (
          <div className={`${adminNotice('brand')} flex items-start gap-2.5`}>
            <IconoInfo className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <p className="text-xs text-ink">
              {editores.map((e) => e.nombre).join(' y ')} la está editando ahora mismo.
            </p>
          </div>
        )}

        {!visible && (
          <div className={`${adminNotice('brand')} flex items-start gap-2.5`}>
            <IconoInfo className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <p className="text-xs text-ink">
              Esta categoría no aparece en <code>/categorias</code> ni en el menú porque tiene{' '}
              <strong>0 productos publicados</strong>. Al publicar uno, se muestra sola.
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl bg-surface p-3">
            <p className="text-xs text-muted">Publicados</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">
              {cat.conteo.publicados}
            </p>
            {!cat.parentId && cat.conteo.subcategorias > 0 && (
              <p className="text-xs text-ink-soft">
                {cat.conteo.publicadosConHijas} con subcat.
              </p>
            )}
          </div>
          <div className="rounded-xl bg-surface p-3">
            <p className="text-xs text-muted">Borradores</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">
              {cat.conteo.borradores}
            </p>
            {cat.conteo.archivados > 0 && (
              <p className="text-xs text-ink-soft">{cat.conteo.archivados} archivados</p>
            )}
          </div>
          <div className="rounded-xl bg-surface p-3">
            <p className="text-xs text-muted">Promociones</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">
              {cat.promocionesCount}
            </p>
            {cat.conteo.papelera > 0 && (
              <p className="text-xs text-ink-soft">{cat.conteo.papelera} en papelera</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Descripción</p>
          <p className="text-sm text-ink-soft">
            {cat.description ||
              'Sin descripción personalizada (la tienda genera una automáticamente para Google y WhatsApp).'}
          </p>
          {cat.previousSlugs.length > 0 && (
            <p className="pt-1 text-xs text-muted">
              Redirige (308) desde:{' '}
              {cat.previousSlugs.map((s) => `/categorias/${s}`).join(', ')}
            </p>
          )}
        </div>

        {!cat.parentId && (
          <div className="space-y-2 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Subcategorías ({hijas.length})
              </p>
              <Link
                href={`/admin/categories/nueva?padre=${encodeURIComponent(cat.id)}`}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-600 hover:bg-brand-50"
              >
                <IconoMas className="h-3.5 w-3.5" aria-hidden="true" /> Crear subcategoría
              </Link>
            </div>
            {hijas.length === 0 ? (
              <p className="text-xs text-muted">
                Todavía no tiene subcategorías. Puedes agrupar líneas específicas debajo de esta categoría.
              </p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {hijas.map((h) => {
                  const visHija = esVisibleEnTienda(h);
                  return (
                    <li key={h.id} className="flex items-center justify-between gap-2 bg-white px-3 py-2">
                      <button
                        type="button"
                        onClick={() => setSeleccionadaId(h.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium text-ink hover:text-brand-600"
                      >
                        <CategoryIconRenderer
                          iconName={h.icon}
                          categoryName={h.name}
                          className="h-4 w-4 shrink-0 text-brand-700"
                        />
                        <span className="truncate">{h.name}</span>
                      </button>
                      <span className="shrink-0 text-xs tabular-nums text-muted">
                        {h.conteo.publicados} pub.
                      </span>
                      <span className={adminBadge(visHija ? 'success' : 'neutral')}>
                        {visHija ? 'Visible' : 'Oculta'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        <div className="space-y-2 border-t border-line pt-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Link href={`/admin/categories/${encodeURIComponent(cat.id)}`} className={adminPrimaryButton}>
              <IconoEditar className="h-4 w-4" aria-hidden="true" /> Editar categoría
            </Link>
            <Link
              href={`/admin/products/new?categoria=${encodeURIComponent(cat.id)}`}
              className={adminSecondaryButton}
            >
              <IconoMas className="h-4 w-4" aria-hidden="true" /> Agregar producto aquí
            </Link>
            <Link
              href={`/admin/products?categoria=${encodeURIComponent(cat.id)}`}
              className={adminSecondaryButton}
            >
              <IconoPaquete className="h-4 w-4" aria-hidden="true" /> Ver productos ({cat.conteo.totalConHijas})
            </Link>
            <a
              href={`/categorias/${cat.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={adminSecondaryButton}
            >
              <IconoAbrirAparte className="h-4 w-4" aria-hidden="true" /> Ver en tienda
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => void copiarEnlace(cat.slug)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-600 transition-colors hover:bg-brand-50"
            >
              <IconoCopiar className="h-4 w-4" aria-hidden="true" /> Copiar enlace
            </button>
            <button
              type="button"
              onClick={() => {
                setDetalleMovilAbierto(false);
                setEliminarObjetivo(cat);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger/10"
            >
              <IconoEliminar className="h-4 w-4" aria-hidden="true" /> Eliminar o fusionar…
            </button>
          </div>
        </div>
      </div>
    );
  };

  const raicesOrdenadas = useMemo(() => arbolCompleto.map((n) => n.raiz), [arbolCompleto]);

  return (
    <div className={adminPageStack}>
      <header className={adminPageHeaderCompact}>
        <div className="min-w-0 space-y-1">
          <h1 className={adminPageTitle}>Categorías</h1>
          <p className={adminPageSubtitle}>
            Organiza departamentos y categorías en hasta 2 niveles. Las vacías se ocultan solas en la tienda.
          </p>
        </div>
        <Link href="/admin/categories/nueva" className={adminPrimaryButton}>
          <IconoMas className="h-4 w-4" aria-hidden="true" /> Nueva categoría
        </Link>
      </header>

      {/* Tira compacta de métricas reales */}
      <div className="flex flex-wrap items-center gap-2">
        <span className={adminDato}>
          <IconoCuadricula className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
          {resumen.raices} principales · {resumen.subcategorias} subcategorías
        </span>
        <span className={adminDato}>
          <IconoTienda className="h-3.5 w-3.5 text-success-strong" aria-hidden="true" />
          {resumen.visibles} en tienda
        </span>
        <span className={adminDato}>
          <IconoVer className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
          {resumen.ocultas} ocultas
        </span>
        {resumen.masSurtida && (
          <button
            type="button"
            onClick={() => abrirDetalle(resumen.masSurtida!.id)}
            className={`${adminDato} hover:border-brand-200 hover:bg-brand-50`}
          >
            <IconoOferta className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
            Más surtida: <strong>{resumen.masSurtida.name}</strong> ({resumen.masSurtida.conteo.publicadosConHijas})
          </button>
        )}
      </div>

      {/* Aviso post-creación */}
      {mostrarAvisoNueva && seleccionada && (
        <div className={`${adminNotice('brand')} flex flex-wrap items-center justify-between gap-3`}>
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <IconoInfo className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
            <p className="text-sm text-ink">
              Categoría <strong>{seleccionada.name}</strong> creada. Mientras tenga 0 productos publicados permanecerá oculta en la tienda.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/admin/products/new?categoria=${encodeURIComponent(seleccionada.id)}`}
              className={adminPrimaryButton}
            >
              <IconoMas className="h-4 w-4" aria-hidden="true" /> Agregar producto aquí
            </Link>
            <button
              type="button"
              onClick={() => setMostrarAvisoNueva(false)}
              className={`${adminIconButton} h-10 w-10`}
              aria-label="Cerrar aviso"
            >
              <IconoCerrar className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Filtros + Buscador sin acentos */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Filtros
          filtros={filtrosConfig}
          valor={filtro}
          onCambiar={setFiltro}
          etiqueta="Filtrar categorías"
          tamano="chica"
          ocultarAyudaElegida
        />

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-64">
            <IconoBuscar
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar categoría…"
              aria-label="Buscar categoría"
              className={`${adminInput()} pl-9 pr-9`}
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-ink"
                aria-label="Limpiar búsqueda"
              >
                <IconoCerrar className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {raicesConHijas.length > 0 && (
            <button
              type="button"
              onClick={alternarTodas}
              className={`${adminSecondaryButton} shrink-0 whitespace-nowrap`}
            >
              <IconoLista className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{todasColapsadas ? 'Desplegar' : 'Contraer'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Maestro-Detalle */}
      {arbolFiltrado.length === 0 ? (
        <div className={adminEmpty}>
          <IconoCuadricula className="mx-auto mb-2 h-8 w-8 text-muted" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink">No encontramos categorías con ese filtro</p>
          <p className="mt-1 text-xs text-muted">
            Prueba borrando la búsqueda o cambiando a &ldquo;Todas&rdquo;.
          </p>
          {(filtro !== 'todas' || busqueda) && (
            <button
              type="button"
              onClick={() => {
                setFiltro('todas');
                setBusqueda('');
              }}
              className={`${adminSecondaryButton} mt-4`}
            >
              Ver todas las categorías
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]">
          {/* Árbol de categorías */}
          <section className={adminCardFlush} aria-label="Árbol de categorías">
            <ul className="divide-y divide-line">
              {arbolFiltrado.map(({ raiz, hijas }) => {
                const activa = seleccionada?.id === raiz.id;
                const visible = esVisibleEnTienda(raiz);
                const colapsada = Boolean(colapsadas[raiz.id]) && !busqueda.trim();
                const idxRaiz = raicesOrdenadas.findIndex((r) => r.id === raiz.id);
                const editoresRaiz = editoresPorId[raiz.id] ?? [];

                return (
                  <li key={raiz.id} className="bg-white">
                    <div
                      className={`flex items-center gap-2 px-3 py-2.5 transition-colors sm:px-4 ${
                        activa ? 'bg-brand-50/70' : 'hover:bg-surface/70'
                      }`}
                    >
                      {hijas.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setColapsadas((prev) => ({ ...prev, [raiz.id]: !prev[raiz.id] }))
                          }
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-white hover:text-ink"
                          aria-label={colapsada ? `Desplegar ${raiz.name}` : `Contraer ${raiz.name}`}
                          aria-expanded={!colapsada}
                        >
                          {colapsada ? (
                            <IconoChevronDerecha className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <IconoChevronAbajo className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        <span className="h-9 w-9 shrink-0" aria-hidden="true" />
                      )}

                      <button
                        type="button"
                        onClick={() => abrirDetalle(raiz.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                      >
                        <span className="iconos-marca flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                          <CategoryIconRenderer
                            iconName={raiz.icon}
                            categoryName={raiz.name}
                            className="h-5 w-5"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-ink">
                              {raiz.name}
                            </span>
                            {raiz.isDepartment && (
                              <span className="rounded-md bg-brand-100 px-1.5 py-0.5 text-xs font-semibold text-brand-800">
                                Depto.
                              </span>
                            )}
                            {editoresRaiz.length > 0 && (
                              <span className={adminBadge('brand')}>
                                {editoresRaiz[0].nombre.split(' ')[0]} editando
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {publicadosEfectivos(raiz)}{' '}
                            {publicadosEfectivos(raiz) === 1 ? 'publicado' : 'publicados'}
                            {raiz.conteo.borradores > 0 ? ` · +${raiz.conteo.borradores} borrador` : ''}
                            {hijas.length > 0 ? ` · ${hijas.length} subcat.` : ''}
                            <span className={`sm:hidden ${visible ? 'font-semibold text-success-strong' : 'text-muted'}`}>
                              {' · '}
                              {visible ? 'Visible' : 'Oculta'}
                            </span>
                          </p>
                        </div>
                      </button>

                      <span className="hidden shrink-0 sm:inline-flex">
                        <span className={adminBadge(visible ? 'success' : 'neutral')}>
                          {visible ? 'Visible' : 'Oculta'}
                        </span>
                      </span>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={!puedeReordenar || idxRaiz <= 0}
                          onClick={() => void moverEnGrupo(raicesOrdenadas, idxRaiz, -1)}
                          title={
                            puedeReordenar
                              ? `Subir ${raiz.name}`
                              : 'Muestra "Todas" sin búsqueda para reordenar'
                          }
                          aria-label={`Subir ${raiz.name}`}
                          className={`${adminIconButton} h-9 w-9 disabled:opacity-35`}
                        >
                          <IconoFlechaArriba className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!puedeReordenar || idxRaiz < 0 || idxRaiz >= raicesOrdenadas.length - 1}
                          onClick={() => void moverEnGrupo(raicesOrdenadas, idxRaiz, 1)}
                          title={
                            puedeReordenar
                              ? `Bajar ${raiz.name}`
                              : 'Muestra "Todas" sin búsqueda para reordenar'
                          }
                          aria-label={`Bajar ${raiz.name}`}
                          className={`${adminIconButton} h-9 w-9 disabled:opacity-35`}
                        >
                          <IconoFlechaAbajo className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <span className="hidden sm:inline-flex">
                          <Link
                            href={`/admin/categories/${encodeURIComponent(raiz.id)}`}
                            aria-label={`Editar ${raiz.name}`}
                            className={`${adminIconButton} h-9 w-9`}
                          >
                            <IconoEditar className="h-4 w-4" aria-hidden="true" />
                          </Link>
                        </span>
                      </div>
                    </div>

                    {/* Subcategorías (nivel 2) */}
                    {hijas.length > 0 && !colapsada && (
                      <ul className="divide-y divide-line border-t border-line bg-surface/50">
                        {hijas.map((hija, idxHija) => {
                          const activaHija = seleccionada?.id === hija.id;
                          const visHija = esVisibleEnTienda(hija);
                          const editoresHija = editoresPorId[hija.id] ?? [];
                          const hermanasCompletas = categorias.filter((c) => c.parentId === raiz.id);
                          const idxRealHija = hermanasCompletas.findIndex((c) => c.id === hija.id);

                          return (
                            <li
                              key={hija.id}
                              className={`flex items-center gap-2 py-2 pl-10 pr-3 transition-colors sm:pl-14 sm:pr-4 ${
                                activaHija ? 'bg-brand-50/80' : 'hover:bg-surface'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => abrirDetalle(hija.id)}
                                className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                              >
                                <span className="iconos-marca flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-brand-700">
                                  <CategoryIconRenderer
                                    iconName={hija.icon}
                                    categoryName={hija.name}
                                    className="h-4 w-4"
                                  />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="truncate text-sm font-medium text-ink">
                                      {hija.name}
                                    </span>
                                    {editoresHija.length > 0 && (
                                      <span className={adminBadge('brand')}>
                                        {editoresHija[0].nombre.split(' ')[0]} editando
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-muted">
                                    {hija.conteo.publicados}{' '}
                                    {hija.conteo.publicados === 1 ? 'publicado' : 'publicados'}
                                    {hija.conteo.borradores > 0
                                      ? ` · +${hija.conteo.borradores} borrador`
                                      : ''}
                                    <span className={`sm:hidden ${visHija ? 'font-semibold text-success-strong' : 'text-muted'}`}>
                                      {' · '}
                                      {visHija ? 'Visible' : 'Oculta'}
                                    </span>
                                  </p>
                                </div>
                              </button>

                              <span className="hidden shrink-0 sm:inline-flex">
                                <span className={adminBadge(visHija ? 'success' : 'neutral')}>
                                  {visHija ? 'Visible' : 'Oculta'}
                                </span>
                              </span>

                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={!puedeReordenar || idxHija <= 0}
                                  onClick={() => void moverEnGrupo(hermanasCompletas, idxRealHija, -1)}
                                  aria-label={`Subir ${hija.name}`}
                                  className={`${adminIconButton} h-9 w-9 disabled:opacity-35`}
                                >
                                  <IconoFlechaArriba className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    !puedeReordenar || idxRealHija >= hermanasCompletas.length - 1
                                  }
                                  onClick={() => void moverEnGrupo(hermanasCompletas, idxRealHija, 1)}
                                  aria-label={`Bajar ${hija.name}`}
                                  className={`${adminIconButton} h-9 w-9 disabled:opacity-35`}
                                >
                                  <IconoFlechaAbajo className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <span className="hidden sm:inline-flex">
                                  <Link
                                    href={`/admin/categories/${encodeURIComponent(hija.id)}`}
                                    aria-label={`Editar ${hija.name}`}
                                    className={`${adminIconButton} h-9 w-9`}
                                  >
                                    <IconoEditar className="h-4 w-4" aria-hidden="true" />
                                  </Link>
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Inspector lateral fijo en escritorio (lg+) */}
          <aside className="hidden lg:sticky lg:top-20 lg:block" aria-label="Detalle de categoría seleccionada">
            {seleccionada ? (
              <div className={`${adminCard} p-5`}>{renderDetalle(seleccionada, false)}</div>
            ) : (
              <div className={adminEmpty}>
                <p className="text-sm text-muted">Elige una categoría para ver su estado y acciones.</p>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Hoja modal de detalle en móvil (< lg) */}
      <ModalDialog
        open={detalleMovilAbierto && Boolean(seleccionada)}
        onClose={() => setDetalleMovilAbierto(false)}
        size="lg"
        panelClassName="lg:hidden"
        ariaLabelledBy="modal-detalle-cat-movil"
      >
        {seleccionada && (
          <>
            <div className={adminModalHeader}>
              <h2 id="modal-detalle-cat-movil" className={`${adminModalTitle} truncate`}>
                {seleccionada.name}
              </h2>
              <button
                type="button"
                onClick={() => setDetalleMovilAbierto(false)}
                className={`${adminIconButton} h-11 w-11`}
                aria-label="Cerrar detalle"
              >
                <IconoCerrar className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className={`${adminModalBody} pb-6`}>{renderDetalle(seleccionada, true)}</div>
          </>
        )}
      </ModalDialog>

      <ModalEliminarCategoria
        abierta={Boolean(eliminarObjetivo)}
        categoria={eliminarObjetivo}
        todas={categorias}
        onCerrar={() => setEliminarObjetivo(null)}
        onEliminada={(eliminadaId, destinoId) => {
          setEliminarObjetivo(null);
          if (destinoId) setSeleccionadaId(destinoId);
          else if (seleccionadaId === eliminadaId) setSeleccionadaId(null);
          void recargar();
        }}
      />
    </div>
  );
}
