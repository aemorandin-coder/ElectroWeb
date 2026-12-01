'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  IconoAdvertencia, IconoArchivar, IconoBaseDeDatos, IconoBuscar, IconoCerrar, IconoCupon,
  IconoDescargar, IconoEditar, IconoEliminar, IconoEstrella, IconoImagen, IconoLista, IconoMas,
  IconoMasOpciones, IconoPaquete, IconoPorcentaje, IconoSubir, IconoTienda, IconoVariantes,
} from '@/components/iconos';
import Filtros from '@/components/admin/Filtros';
import {
  adminInput, adminNotice, adminPageHeaderCompact, adminPageStack, adminPageSubtitle, adminPageTitle,
  adminPrimaryButton, adminSecondaryButton, adminSpinner, adminTab, adminTabList, adminTabScroll,
} from '@/lib/admin-ui';
import { useConfirm } from '@/contexts/ConfirmDialogContext';
import { hasPermission } from '@/lib/auth-helpers';
import { useCargarAlMontar } from '@/lib/hooks/useCargarAlMontar';
import { parseDimensionesCaja, type FaltantePublicacion } from '@/lib/productos/reglas-publicacion';
import type { PersonaEnLinea } from '@/lib/realtime/eventos';
import { useTiempoReal } from '@/lib/realtime/hooks';
import BarraEdicionLote from './_components/lista/BarraEdicionLote';
import ListaProductos from './_components/lista/ListaProductos';
import ModalCompletarPublicacion from './_components/lista/ModalCompletarPublicacion';
import { EdicionMasiva, VistaRapida } from './_components/lista/Modales';
import PapeleraProductos from './_components/lista/PapeleraProductos';
import {
  esFiltroRevisar, FILTROS_REVISAR, ORDENES, REVISAR,
  type BorradorFilaLote, type CampoMasivo, type Categoria, type ConflictoFilaLote,
  type EstadoProducto, type FiltroEstado, type OrdenLista, type PresetLote, type ProductoLista,
} from './_components/lista/tipos';
import { direccionDeVista, recordarVista, type Pestana } from './_components/lista/vista';

interface Pagina {
  productos: ProductoLista[];
  total: number;
  pagina: number;
  paginas: number;
  porPagina: number;
  conteos: Record<FiltroEstado, number>;
  resumen: { catalogo: number; activos: number; destacados: number; papelera?: number; eliminados?: number };
}

interface Proveedor { id: string; name: string; productos: number }

const FILTROS_BASE: Array<{ value: FiltroEstado; label: string; ayuda: string; Icono: typeof IconoLista }> = [
  { value: 'todos', label: 'Todos', ayuda: 'Sin archivados', Icono: IconoLista },
  { value: 'publicados', label: 'Activos', ayuda: 'En la tienda', Icono: IconoTienda },
  { value: 'borradores', label: 'Borradores', ayuda: 'Sin publicar', Icono: IconoEditar },
  { value: 'sin-stock', label: 'Sin stock', ayuda: 'Activos agotados', Icono: IconoAdvertencia },
  { value: 'stock-bajo', label: 'Stock bajo', ayuda: 'Pocas unidades', Icono: IconoPaquete },
  { value: 'destacados', label: 'Destacados', ayuda: 'En el inicio', Icono: IconoEstrella },
  { value: 'sin-ganancia', label: 'Sin ganancia', ayuda: 'Bajo el costo', Icono: IconoPorcentaje },
  { value: 'archivados', label: 'Archivados', ayuda: 'Ocultos', Icono: IconoArchivar },
];

const REVISAR_CORTO: Record<(typeof FILTROS_REVISAR)[number], { ayuda: string; Icono: typeof IconoLista }> = {
  'sin-foto': { ayuda: 'Publicados sin foto', Icono: IconoImagen },
  'sin-marca': { ayuda: 'Google y Meta la piden', Icono: IconoCupon },
  'sin-medidas': { ayuda: 'El envío se estima', Icono: IconoPaquete },
};

const FILTROS_VALIDOS = new Set<string>([...FILTROS_BASE.map((f) => f.value), ...FILTROS_REVISAR]);
const ORDENES_VALIDOS = new Set<string>(ORDENES.map((o) => o.value));
const PESTANAS = new Set<string>(['local', 'papelera']);
const ESPERA_BUSQUEDA_MS = 300;
const miles = (n: number) => n.toLocaleString('es-VE');

function consultaDeVista(v: { q: string; filtro: FiltroEstado; categoria: string; proveedor: string; orden: OrdenLista }): URLSearchParams {
  const p = new URLSearchParams();
  if (v.q.trim()) p.set('q', v.q.trim());
  if (v.filtro !== 'todos') p.set('filtro', v.filtro);
  if (v.categoria) p.set('categoria', v.categoria);
  if (v.proveedor) p.set('proveedor', v.proveedor);
  if (v.orden !== 'recientes') p.set('orden', v.orden);
  return p;
}

function numerosDePagina(actual: number, total: number): Array<number | '…'> {
  const set = new Set([1, total, actual - 1, actual, actual + 1].filter((n) => n >= 1 && n <= total));
  const orden = [...set].sort((a, b) => a - b);
  const out: Array<number | '…'> = [];
  orden.forEach((n, i) => { if (i > 0 && n - orden[i - 1] > 1) out.push('…'); out.push(n); });
  return out;
}

function Paginador({ pagina, paginas, onIr }: { pagina: number; paginas: number; onIr: (n: number) => void }) {
  if (paginas <= 1) return null;
  const boton = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-3 text-sm font-semibold tabular-nums';
  return (
    <nav aria-label="Páginas de productos" className="flex flex-wrap items-center justify-center gap-1.5">
      <button type="button" onClick={() => onIr(pagina - 1)} disabled={pagina <= 1} className={`${boton} border-line bg-white text-ink hover:bg-surface disabled:opacity-40`}>Anterior</button>
      {numerosDePagina(pagina, paginas).map((n, i) =>
        n === '…'
          ? <span key={`s${i}`} className="px-1 text-muted" aria-hidden="true">…</span>
          : (
            <button
              key={n}
              type="button"
              onClick={() => onIr(n)}
              aria-current={n === pagina ? 'page' : undefined}
              className={`${boton} ${n === pagina ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink hover:bg-surface'}`}
            >
              {n}
            </button>
          ),
      )}
      <button type="button" onClick={() => onIr(pagina + 1)} disabled={pagina >= paginas} className={`${boton} border-line bg-white text-ink hover:bg-surface disabled:opacity-40`}>Siguiente</button>
    </nav>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-12" role="status" aria-label="Cargando productos"><div className={adminSpinner} /></div>}>
      <Productos />
    </Suspense>
  );
}

function Productos() {
  const router = useRouter();
  const params = useSearchParams();
  const { confirm } = useConfirm();
  const { data: sesion } = useSession();
  const yo = sesion?.user?.id;
  const verCosto = hasPermission(sesion ?? null, 'MANAGE_PRODUCTS');

  const [tab, setTab] = useState<Pestana>(() => (PESTANAS.has(params.get('pestana') ?? '') ? (params.get('pestana') as Pestana) : 'local'));
  const [enPapelera, setEnPapelera] = useState(0);
  const [eliminados, setEliminados] = useState(0);
  const [editando, setEditando] = useState<Record<string, string[]>>({});
  const temporizadorRecarga = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [datos, setDatos] = useState<Pagina | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [marcas, setMarcas] = useState<string[]>([]);
  const [tasaVES, setTasaVES] = useState(0);
  const [ivaPercent, setIvaPercent] = useState(0);
  const [stockBajo, setStockBajo] = useState(5);
  const [maxDestacados, setMaxDestacados] = useState(8);
  const [recargas, setRecargas] = useState(0);
  const [claveCargada, setClaveCargada] = useState('');

  const [busqueda, setBusqueda] = useState(() => params.get('q') ?? '');
  const [q, setQ] = useState(() => params.get('q') ?? '');
  const [categoria, setCategoria] = useState(() => params.get('categoria') ?? params.get('category') ?? '');
  const [proveedor, setProveedor] = useState(() => params.get('proveedor') ?? '');
  const [filtro, setFiltro] = useState<FiltroEstado>(() => (FILTROS_VALIDOS.has(params.get('filtro') ?? '') ? (params.get('filtro') as FiltroEstado) : 'todos'));
  const [orden, setOrden] = useState<OrdenLista>(() => (ORDENES_VALIDOS.has(params.get('orden') ?? '') ? (params.get('orden') as OrdenLista) : 'recientes'));
  const [pagina, setPagina] = useState(() => Math.max(1, Number.parseInt(params.get('pagina') ?? '1', 10) || 1));

  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [conocidos, setConocidos] = useState<Map<string, ProductoLista>>(new Map());
  const [digitalesTodos, setDigitalesTodos] = useState<Set<string>>(new Set());
  const [seleccionandoTodos, setSeleccionandoTodos] = useState(false);

  // Modo "Edición en lote" (G-78 / R2)
  const [modoLote, setModoLote] = useState(false);
  const [presetLote, setPresetLote] = useState<PresetLote>('precios');
  const [borradoresLote, setBorradoresLote] = useState<Record<string, BorradorFilaLote>>({});
  const [conflictosLote, setConflictosLote] = useState<Record<string, ConflictoFilaLote>>({});
  const [guardandoLote, setGuardandoLote] = useState(false);

  const [vista, setVista] = useState<ProductoLista | null>(null);
  const [masivo, setMasivo] = useState<{ campo: CampoMasivo; valor: string } | null>(null);
  const [faltanteModal, setFaltanteModal] = useState<{ producto: ProductoLista; faltantes: FaltantePublicacion[] } | null>(null);
  const [masAcciones, setMasAcciones] = useState(false);
  const menuMas = useRef<HTMLDivElement>(null);
  const [duplicando, setDuplicando] = useState<string | null>(null);

  const productos = useMemo(() => datos?.productos ?? [], [datos]);
  const cargando = datos === null;
  const consulta = useMemo(() => consultaDeVista({ q, filtro, categoria, proveedor, orden }), [q, filtro, categoria, proveedor, orden]);
  const clavePedida = `${consulta}|${pagina}|${recargas}`;
  const actualizando = tab === 'local' && clavePedida !== claveCargada;
  const hayCambiosLote = Object.keys(borradoresLote).length > 0;

  // Búsqueda diferida + alerta si hay ediciones sin guardar en lote
  useEffect(() => {
    if (busqueda === q) return;
    const t = setTimeout(() => {
      if (modoLote && hayCambiosLote) {
        toast('Guarda o descarta los cambios en lote antes de cambiar la búsqueda');
        setBusqueda(q);
        return;
      }
      setSeleccion(new Set());
      setDigitalesTodos(new Set());
      setQ(busqueda);
      setPagina(1);
    }, ESPERA_BUSQUEDA_MS);
    return () => clearTimeout(t);
  }, [busqueda, q, modoLote, hayCambiosLote]);

  // Avisar antes de cerrar pestaña si hay cambios en edición por lote
  useEffect(() => {
    if (!modoLote || !hayCambiosLote) return;
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [modoLote, hayCambiosLote]);

  useEffect(() => {
    let vigente = true;
    Promise.all([
      fetch('/api/categories').then((r) => (r.ok ? r.json() : [])).catch(() => []),
      fetch('/api/settings').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      verCosto ? fetch('/api/admin/proveedores').then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
      verCosto ? fetch('/api/admin/products/marcas').then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null),
    ]).then(([cats, ajustes, provs, marcasResp]) => {
      if (!vigente) return;
      setCategorias(Array.isArray(cats) ? cats.map((c: Categoria) => ({ id: c.id, name: c.name })) : []);
      setProveedores(Array.isArray(provs?.proveedores) ? provs.proveedores : []);
      setMarcas(Array.isArray(marcasResp?.marcas) ? marcasResp.marcas : []);
      setTasaVES(Number(ajustes?.exchangeRateVES) || 0);
      setIvaPercent(ajustes?.taxEnabled ? Number(ajustes.taxPercent) || 0 : 0);
      if (Number.isFinite(Number(ajustes?.lowStockThreshold))) setStockBajo(Number(ajustes.lowStockThreshold));
      if (Number(ajustes?.maxFeaturedProducts) > 0) setMaxDestacados(Number(ajustes.maxFeaturedProducts));
    });
    return () => { vigente = false; };
  }, [verCosto]);

  useEffect(() => {
    if (tab !== 'local') return;
    const control = new AbortController();
    const clave = `${consulta}|${pagina}|${recargas}`;
    const p = new URLSearchParams(consulta);
    if (pagina > 1) p.set('pagina', String(pagina));
    fetch(`/api/admin/products/lista?${p}`, { signal: control.signal })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok || !d) { toast.error(d?.error || 'No se pudieron cargar los productos'); return; }
        const nueva = d as Pagina;
        setConocidos((previo) => { const m = new Map(previo); nueva.productos.forEach((x) => m.set(x.id, x)); return m; });
        setDatos(nueva);
        if (typeof nueva.resumen.papelera === 'number') setEnPapelera(nueva.resumen.papelera);
        if (typeof nueva.resumen.eliminados === 'number') setEliminados(nueva.resumen.eliminados);
        if (nueva.pagina !== pagina) setPagina(nueva.pagina);
      })
      .catch((e) => { if (e?.name !== 'AbortError') toast.error('No se pudieron cargar los productos'); })
      .finally(() => { if (!control.signal.aborted) setClaveCargada(clave); });
    return () => control.abort();
  }, [consulta, pagina, recargas, tab]);

  // Al entrar directo en pestaña papelera también cargamos su conteo si todavía no se leyó la lista
  useEffect(() => {
    if (tab !== 'papelera') return;
    let vigente = true;
    fetch('/api/products?papelera=conteo').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((c) => {
      if (!vigente || !c) return;
      setEnPapelera(Number(c.conteo) || 0);
      setEliminados(Number(c.eliminados) || 0);
    });
    return () => { vigente = false; };
  }, [recargas, tab]);

  useEffect(() => {
    const direccion = direccionDeVista({ pestana: tab, filtro, categoria, busqueda: q, proveedor, orden, pagina });
    if (direccion !== window.location.pathname + window.location.search) window.history.replaceState(null, '', direccion);
    recordarVista(direccion);
  }, [tab, filtro, categoria, q, proveedor, orden, pagina]);

  useEffect(() => {
    if (!masAcciones) return;
    const fuera = (e: PointerEvent) => { if (!menuMas.current?.contains(e.target as Node)) setMasAcciones(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setMasAcciones(false); };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla); };
  }, [masAcciones]);

  const recargar = () => setRecargas((n) => n + 1);

  const confirmarSalidaLoteSiHayCambios = async (): Promise<boolean> => {
    if (!modoLote || !hayCambiosLote) return true;
    return confirm({
      title: 'Tienes cambios en lote sin guardar',
      message: `Hay ${Object.keys(borradoresLote).length} producto(s) editados en la tabla. Si cambias de vista ahora se perderán.`,
      confirmText: 'Descartar cambios',
      cancelText: 'Seguir editando',
      type: 'warning',
    });
  };

  const cambiarVista = async (cambio: () => void) => {
    if (!(await confirmarSalidaLoteSiHayCambios())) return;
    setBorradoresLote({});
    setConflictosLote({});
    setSeleccion(new Set());
    setDigitalesTodos(new Set());
    cambio();
    setPagina(1);
  };

  useCargarAlMontar(async () => {
    const r = await fetch('/api/admin/presencia?tipo=product').catch(() => null);
    if (!r?.ok) return;
    const datosPresencia = (await r.json().catch(() => null)) as { presentes?: Record<string, PersonaEnLinea[]> } | null;
    setEditando(
      Object.fromEntries(
        Object.entries(datosPresencia?.presentes ?? {}).map(([recurso, personas]) => [
          recurso.slice('product:'.length),
          personas.map((x) => x.nombre),
        ]),
      ),
    );
  });

  // Tiempo real: presencia, cambios ajenos y stock en vivo (ventas/ajustes desde otra pestaña)
  useTiempoReal((evento) => {
    if (evento.tipo === 'admin:presencia' && evento.recurso.startsWith('product:')) {
      const id = evento.recurso.slice('product:'.length);
      const nombres = evento.editores.filter((e) => e.id !== yo).map((e) => e.nombre);
      setEditando((previo) => {
        const siguiente = { ...previo };
        if (nombres.length > 0) siguiente[id] = nombres;
        else delete siguiente[id];
        return siguiente;
      });
    }
    if (evento.tipo === 'inventory:stock_changed') {
      setDatos((prev) =>
        prev
          ? {
              ...prev,
              productos: prev.productos.map((p) => (p.id === evento.productId ? { ...p, stock: evento.stock } : p)),
            }
          : prev,
      );
      setConocidos((prev) => {
        const cur = prev.get(evento.productId);
        if (!cur) return prev;
        const next = new Map(prev);
        next.set(evento.productId, { ...cur, stock: evento.stock });
        return next;
      });
      if (modoLote && borradoresLote[evento.productId]?.stockExacto !== undefined) {
        setConflictosLote((c) => ({
          ...c,
          [evento.productId]: { motivo: `Stock actualizado en vivo a ${evento.stock} u. mientras editabas`, stockActual: evento.stock },
        }));
      }
    }
    if (evento.tipo === 'admin:recurso_cambiado' && evento.recurso.startsWith('product:') && evento.por.id !== yo) {
      if (evento.accion === 'papelera') toast(`${evento.por.nombre} movió un producto a la papelera`);
      if (evento.accion === 'restaurado') toast(`${evento.por.nombre} restauró un producto`);
      if (modoLote) return;
      if (temporizadorRecarga.current) clearTimeout(temporizadorRecarga.current);
      temporizadorRecarga.current = setTimeout(() => setRecargas((n) => n + 1), 800);
    }
  });

  const conteo = datos?.conteos ?? null;
  const filtrosVisibles = FILTROS_BASE.filter((f) => {
    if (f.value === 'archivados') return (conteo?.archivados ?? 0) > 0 || filtro === 'archivados';
    if (f.value === 'sin-ganancia') return verCosto && ((conteo?.['sin-ganancia'] ?? 0) > 0 || filtro === 'sin-ganancia');
    return true;
  });
  const porRevisar = FILTROS_REVISAR.filter((f) => (conteo?.[f] ?? 0) > 0 || filtro === f);

  const seleccionar = (id: string) => setSeleccion((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const seleccionarTodos = () => setSeleccion((s) => {
    const todos = productos.every((p) => s.has(p.id));
    const n = new Set(s);
    productos.forEach((p) => (todos ? n.delete(p.id) : n.add(p.id)));
    return n;
  });
  const quitarSeleccion = () => { setSeleccion(new Set()); setDigitalesTodos(new Set()); };

  const seleccionarLosQueCoinciden = async () => {
    setSeleccionandoTodos(true);
    try {
      const r = await fetch(`/api/admin/products/lista?${consulta}&soloIds=1`);
      const d = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(d?.ids)) { toast.error(d?.error || 'No se pudo seleccionar'); return; }
      setSeleccion(new Set(d.ids as string[]));
      setDigitalesTodos(new Set(d.digitales as string[]));
      if (d.recortado) toast(`Se seleccionaron los primeros ${miles(d.ids.length)}: acota la búsqueda para el resto`);
    } finally {
      setSeleccionandoTodos(false);
    }
  };

  const digitalesSeleccionados = [...seleccion].filter((id) => digitalesTodos.has(id) || conocidos.get(id)?.productType === 'DIGITAL').length;
  const paginaEntera = productos.length > 0 && productos.every((p) => seleccion.has(p.id));
  const ofrecerTodos = paginaEntera && datos !== null && datos.total > seleccion.size;
  const muestrasSeleccionadas = useMemo(
    () => [...seleccion].slice(0, 6).map((id) => conocidos.get(id)).filter((x): x is ProductoLista => Boolean(x)),
    [seleccion, conocidos],
  );

  const cambiarEstado = async (p: ProductoLista, destino?: EstadoProducto) => {
    const nuevo: EstadoProducto = destino ?? (p.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED');
    const r = await fetch(`/api/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nuevo }),
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 422 && data.codigo === 'faltantes_publicacion' && Array.isArray(data.faltantes)) {
      setFaltanteModal({ producto: p, faltantes: data.faltantes as FaltantePublicacion[] });
      return;
    }
    if (!r.ok) { toast.error(data.error || 'No se pudo cambiar el estado'); return; }
    recargar();
    if (destino) { toast.success(`"${p.name}" quedó como estaba`); return; }
    const texto = nuevo === 'PUBLISHED' ? `"${p.name}" ya se ve en la tienda` : `"${p.name}" quedó en borrador: no se ve en la tienda`;
    toast((t) => (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {texto}
        <button type="button" onClick={() => { toast.dismiss(t.id); void cambiarEstado({ ...p, status: nuevo }, p.status); }} className="font-semibold text-brand-600 underline">
          Deshacer
        </button>
      </span>
    ), { duration: 8_000 });
  };

  const destacar = async (p: ProductoLista) => {
    const nuevo = !p.isFeatured;
    const r = await fetch(`/api/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isFeatured: nuevo }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(data.error || 'No se pudo cambiar'); return; }
    setDatos((d) => (d ? { ...d, productos: d.productos.map((x) => (x.id === p.id ? { ...x, isFeatured: nuevo } : x)) } : d));
    recargar();
    toast.success(!nuevo ? `"${p.name}" ya no está en Destacados` : p.status === 'PUBLISHED' ? `"${p.name}" sale en Destacados del inicio` : `"${p.name}" quedó destacado: sale en el inicio cuando lo actives`);
  };

  const moverAPapelera = async (p: Pick<ProductoLista, 'id' | 'name'>): Promise<boolean> => {
    let r = await fetch(`/api/products/${p.id}`, { method: 'DELETE' });
    let data = await r.json().catch(() => ({}));
    if (r.status === 409 && data.conflicto === 'en_edicion') {
      const seguir = await confirm({
        title: 'Lo están editando ahora',
        message: `${data.error}. Si lo mueves a la papelera, verá un aviso con la opción de restaurarlo y no perderá lo que escribió. ¿Moverlo igual?`,
        confirmText: 'Mover a la papelera', cancelText: 'Cancelar', type: 'warning',
      });
      if (!seguir) return false;
      r = await fetch(`/api/products/${p.id}?forzar=1`, { method: 'DELETE' });
      data = await r.json().catch(() => ({}));
    }
    if (!r.ok) { toast.error(data.error || 'No se pudo mover a la papelera'); return false; }
    return true;
  };

  const restaurarVarios = async (ids: string[]) => {
    const r = await fetch('/api/admin/products/papelera/lote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'restaurar', ids }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(data.error || 'No se pudieron restaurar'); return; }
    const n = Number(data.restaurados) || 0;
    toast.success(n === 1 ? 'Producto restaurado' : `${miles(n)} productos restaurados`);
    recargar();
  };

  const avisarConDeshacer = (ids: string[], texto: string) => {
    toast((t) => (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {texto}
        <button type="button" onClick={() => { toast.dismiss(t.id); void restaurarVarios(ids); }} className="font-semibold text-brand-600 underline">
          Deshacer
        </button>
      </span>
    ), { duration: 10_000 });
  };

  const eliminar = async (p: ProductoLista) => {
    const ok = await confirm({
      title: 'Mover a la papelera',
      message: `¿Mover "${p.name}" a la papelera? Deja de verse en la tienda y se puede restaurar durante 30 días.`,
      confirmText: 'Mover a la papelera', cancelText: 'Cancelar', type: 'danger',
    });
    if (!ok) return;
    if (!(await moverAPapelera(p))) return;
    avisarConDeshacer([p.id], `"${p.name}" está en la papelera`);
    setSeleccion((s) => { const n = new Set(s); n.delete(p.id); return n; });
    recargar();
  };

  const eliminarSeleccion = async () => {
    const ids = [...seleccion];
    const ok = await confirm({
      title: `Mover ${miles(ids.length)} productos a la papelera`,
      message: 'Dejan de verse en la tienda y se pueden restaurar durante 30 días.',
      confirmText: 'Mover a la papelera', cancelText: 'Cancelar', type: 'danger',
    });
    if (!ok) return;

    let res = await fetch('/api/admin/products/papelera/lote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'mover', ids }),
    });
    let data = await res.json().catch(() => ({}));

    if (res.status === 409 && data.conflicto === 'en_edicion') {
      const seguir = await confirm({
        title: 'Hay productos en edición ahora mismo',
        message: 'Otro administrador tiene abierto al menos uno de los productos seleccionados. ¿Moverlos igual?',
        confirmText: 'Mover igual', cancelText: 'Cancelar', type: 'warning',
      });
      if (!seguir) return;
      res = await fetch('/api/admin/products/papelera/lote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'mover', ids, forzar: true }),
      });
      data = await res.json().catch(() => ({}));
    }

    if (!res.ok) { toast.error(data.error || 'No se pudieron mover a la papelera'); return; }
    const movidos: string[] = Array.isArray(data.ids) ? data.ids : [];
    if (movidos.length > 0) {
      avisarConDeshacer(movidos, movidos.length === 1 ? '1 producto está en la papelera' : `${miles(movidos.length)} productos están en la papelera`);
    }
    quitarSeleccion();
    recargar();
  };

  const aplicarMasivo = async (campo: CampoMasivo, valor: string): Promise<boolean> => {
    const body = { productIds: [...seleccion], field: campo, value: campo === 'status' || campo === 'category' ? valor : valor.replace(',', '.') };
    const r = await fetch('/api/products/bulk/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(data.error || 'No se pudo aplicar'); return false; }
    toast.success(data.message || 'Listo');
    quitarSeleccion();
    recargar();
    return true;
  };

  // Lógica de "Edición en lote"
  const activarModoLote = () => {
    const preset: PresetLote = filtro === 'sin-medidas' ? 'medidas' : filtro === 'sin-marca' ? 'marca' : 'precios';
    setPresetLote(preset);
    setBorradoresLote({});
    setConflictosLote({});
    setSeleccion(new Set());
    setModoLote(true);
  };

  const salirModoLote = async () => {
    if (!(await confirmarSalidaLoteSiHayCambios())) return;
    setModoLote(false);
    setBorradoresLote({});
    setConflictosLote({});
  };

  const cambiarCeldaLote = (id: string, campo: keyof BorradorFilaLote, valor: string) => {
    setConflictosLote((c) => {
      if (!c[id]) return c;
      const next = { ...c };
      delete next[id];
      return next;
    });

    setBorradoresLote((prev) => {
      const p = conocidos.get(id);
      const fila = { ...(prev[id] ?? {}) };
      const origDims = p ? parseDimensionesCaja(p.dimensions) : null;

      const valorOriginal = (): string => {
        if (!p) return '';
        if (campo === 'priceUSD') return String(p.priceUSD).replace('.', ',');
        if (campo === 'costPerItem') return p.costPerItem !== null ? String(p.costPerItem).replace('.', ',') : '';
        if (campo === 'stockExacto') return String(p.stock);
        if (campo === 'weightKg') return p.weightKg && p.weightKg > 0 ? String(p.weightKg).replace('.', ',') : '';
        if (campo === 'length') return origDims ? String(origDims.length).replace('.', ',') : '';
        if (campo === 'width') return origDims ? String(origDims.width).replace('.', ',') : '';
        if (campo === 'height') return origDims ? String(origDims.height).replace('.', ',') : '';
        if (campo === 'brandName') return p.brandName ?? '';
        if (campo === 'categoryId') return p.category?.id ?? '';
        return '';
      };

      if (valor === valorOriginal()) {
        delete fila[campo];
      } else {
        fila[campo] = valor;
      }

      const next = { ...prev };
      if (Object.keys(fila).length === 0) delete next[id];
      else next[id] = fila;
      return next;
    });
  };

  const guardarLote = async () => {
    const filas = Object.entries(borradoresLote).map(([id, b]) => {
      const p = conocidos.get(id);
      const dims = p ? parseDimensionesCaja(p.dimensions) : null;
      const tieneMedidas = b.length !== undefined || b.width !== undefined || b.height !== undefined;
      return {
        id,
        baseUpdatedAt: p?.updatedAt ?? null,
        ...(b.priceUSD !== undefined ? { priceUSD: b.priceUSD.replace(',', '.') } : {}),
        ...(b.costPerItem !== undefined ? { costPerItem: b.costPerItem.trim() ? b.costPerItem.replace(',', '.') : null } : {}),
        ...(b.stockExacto !== undefined ? { stockModo: 'exacto' as const, stockValor: b.stockExacto || '0', confirmarBajoApartado: true } : {}),
        ...(b.weightKg !== undefined ? { weightKg: b.weightKg.replace(',', '.') } : {}),
        ...(tieneMedidas
          ? {
              dimensions: {
                length: Number.parseFloat((b.length ?? String(dims?.length ?? 0)).replace(',', '.')),
                width: Number.parseFloat((b.width ?? String(dims?.width ?? 0)).replace(',', '.')),
                height: Number.parseFloat((b.height ?? String(dims?.height ?? 0)).replace(',', '.')),
              },
            }
          : {}),
        ...(b.brandName !== undefined ? { brandName: b.brandName } : {}),
        ...(b.categoryId !== undefined ? { categoryId: b.categoryId } : {}),
      };
    });

    if (filas.length === 0) return;
    setGuardandoLote(true);
    try {
      const r = await fetch('/api/products/bulk/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: 'lote', filas }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok || !data) {
        toast.error(data?.error || 'No se pudo guardar el lote');
        return;
      }

      const actualizadosIds = new Set<string>(Array.isArray(data.idsActualizados) ? data.idsActualizados : []);
      const nuevosConflictos: Record<string, ConflictoFilaLote> = {};
      for (const c of (data.conflictos ?? []) as Array<{ id: string; motivo: string; stockActual?: number; apartado?: number; updatedAt?: string }>) {
        nuevosConflictos[c.id] = { motivo: c.motivo, stockActual: c.stockActual, apartado: c.apartado, updatedAt: c.updatedAt };
      }
      for (const e of (data.errores ?? []) as Array<{ id: string; error: string }>) {
        nuevosConflictos[e.id] = { motivo: e.error };
      }

      // Limpiamos solo las filas que guardaron limpio; las que tuvieron conflicto se quedan en pantalla para no perderlas
      setBorradoresLote((prev) => {
        const next: Record<string, BorradorFilaLote> = {};
        for (const [id, b] of Object.entries(prev)) {
          if (!actualizadosIds.has(id)) next[id] = b;
        }
        return next;
      });
      setConflictosLote(nuevosConflictos);

      if (actualizadosIds.size > 0) {
        toast.success(`${actualizadosIds.size} ${actualizadosIds.size === 1 ? 'producto actualizado' : 'productos actualizados'}`);
        recargar();
      }
      const totalFallos = Object.keys(nuevosConflictos).length;
      if (totalFallos > 0) {
        toast.error(`${totalFallos} ${totalFallos === 1 ? 'fila requiere revisión' : 'filas requieren revisión'} (marcadas en rojo)`);
      } else {
        setModoLote(false);
      }
    } finally {
      setGuardandoLote(false);
    }
  };

  const duplicar = async (p: ProductoLista) => {
    setDuplicando(p.id);
    try {
      const r = await fetch(`/api/products/${p.id}/duplicate`, { method: 'POST' });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(data.error || 'No se pudo duplicar'); return; }
      toast.success(`Copia creada en borrador (${data.sku}). Revísala y publícala.`);
      router.push(`/admin/products/${data.id}`);
    } finally {
      setDuplicando(null);
    }
  };

  const actualizarStockFila = (productoId: string, nuevoStock: number, nuevoUpdatedAt: string, reservedStock?: number) => {
    setDatos((prev) =>
      prev
        ? {
            ...prev,
            productos: prev.productos.map((x) =>
              x.id === productoId
                ? { ...x, stock: nuevoStock, updatedAt: nuevoUpdatedAt, ...(reservedStock !== undefined ? { reservedStock } : {}) }
                : x,
            ),
          }
        : prev,
    );
    recargar();
  };

  const actualizarPrecioFila = (productoId: string, precioNuevo: number, tachadoNuevo: number | null, updatedAt: string) => {
    setDatos((prev) =>
      prev
        ? {
            ...prev,
            productos: prev.productos.map((x) =>
              x.id === productoId
                ? { ...x, priceUSD: precioNuevo, compareAtPriceUSD: tachadoNuevo, updatedAt }
                : x,
            ),
          }
        : prev,
    );
    recargar();
  };

  const hayFiltros = Boolean(q.trim() || categoria || proveedor || filtro !== 'todos');
  const limpiarFiltros = () => void cambiarVista(() => { setBusqueda(''); setQ(''); setCategoria(''); setProveedor(''); setFiltro('todos'); });
  const desde = datos && datos.total > 0 ? (datos.pagina - 1) * datos.porPagina + 1 : 0;
  const hasta = datos ? Math.min(datos.total, datos.pagina * datos.porPagina) : 0;
  const irAPagina = async (n: number) => {
    if (!(await confirmarSalidaLoteSiHayCambios())) return;
    setBorradoresLote({});
    setConflictosLote({});
    setPagina(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className={adminPageStack}>
      <div className={adminPageHeaderCompact}>
        <div className="min-w-0">
          <h1 className={adminPageTitle}>Productos</h1>
          <p className={adminPageSubtitle}>
            {datos ? (
              <>
                {miles(datos.resumen.catalogo)} en el catálogo · {miles(datos.resumen.activos)} activos · {datos.resumen.destacados}{' '}
                {datos.resumen.destacados === 1 ? 'destacado' : 'destacados'}
                {datos.resumen.destacados > maxDestacados && ` (el inicio muestra los ${maxDestacados} más nuevos)`}
              </>
            ) : 'Cargando…'}
          </p>
        </div>
        {tab === 'local' && verCosto && (
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            {modoLote ? (
              <button type="button" onClick={() => void salirModoLote()} className={adminSecondaryButton}>
                <IconoCerrar className="h-4 w-4" aria-hidden="true" /> Salir de edición en lote
              </button>
            ) : (
              <>
                <Link href="/admin/products/new" className={adminPrimaryButton}>
                  <IconoMas className="h-4 w-4" aria-hidden="true" /> Nuevo producto
                </Link>
                <button type="button" onClick={activarModoLote} className={adminSecondaryButton}>
                  <IconoEditar className="h-4 w-4" aria-hidden="true" /> Edición en lote
                </button>
                <div className="relative" ref={menuMas}>
                  <button type="button" onClick={() => setMasAcciones((v) => !v)} aria-expanded={masAcciones} className={adminSecondaryButton}>
                    <IconoMasOpciones className="h-4 w-4" aria-hidden="true" /> Más
                  </button>
                  {masAcciones && (
                    <div className="absolute right-0 z-[var(--z-dropdown)] mt-1 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-line bg-white p-1 shadow-lg" role="menu">
                      <Link href="/admin/products/proveedor" role="menuitem" onClick={() => setMasAcciones(false)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-surface">
                        <IconoBaseDeDatos className="h-4 w-4" aria-hidden="true" /> Lista del proveedor (Excel)
                      </Link>
                      <Link href="/admin/products/importar" role="menuitem" onClick={() => setMasAcciones(false)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-surface">
                        <IconoSubir className="h-4 w-4" aria-hidden="true" /> Importar (.json)
                      </Link>
                      <a href={`/api/admin/products/lista?${consulta}&formato=csv`} role="menuitem" onClick={() => setMasAcciones(false)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-surface">
                        <IconoDescargar className="h-4 w-4" aria-hidden="true" /> {hayFiltros ? 'Exportar esta vista (CSV)' : 'Exportar todo (CSV)'}
                      </a>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Dos pestañas claras: Catálogo y Papelera (SADES retirado en G-78) */}
      {verCosto && (
        <div className={adminTabScroll}>
          <div className={adminTabList} role="tablist" aria-label="Vistas de productos">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'local'}
              onClick={async () => {
                if (tab === 'local') return;
                setTab('local');
              }}
              className={adminTab(tab === 'local')}
            >
              <IconoPaquete className="h-4 w-4" aria-hidden="true" /> Catálogo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'papelera'}
              onClick={async () => {
                if (tab === 'papelera') return;
                if (!(await confirmarSalidaLoteSiHayCambios())) return;
                setModoLote(false);
                setBorradoresLote({});
                setTab('papelera');
              }}
              className={adminTab(tab === 'papelera')}
            >
              <IconoEliminar className="h-4 w-4" aria-hidden="true" /> Papelera
              {enPapelera > 0 && (
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${tab === 'papelera' ? 'bg-white/20 text-white' : 'bg-surface text-muted'}`}>
                  {enPapelera}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {tab === 'papelera' && verCosto ? (
        <PapeleraProductos puedeBorrarParaSiempre={hasPermission(sesion ?? null, 'MANAGE_SETTINGS')} recargas={recargas} eliminados={eliminados} onCambio={recargar} />
      ) : (
        <>
          <div className="space-y-2.5">
            <Filtros
              etiqueta="Filtrar por estado"
              valor={filtro}
              onCambiar={(v) => void cambiarVista(() => setFiltro(v))}
              filtros={filtrosVisibles.map((f) => ({
                valor: f.value,
                etiqueta: f.label,
                ayuda: f.ayuda,
                Icono: f.Icono,
                cuenta: conteo ? conteo[f.value] : null,
                ...((f.value === 'sin-stock' || f.value === 'stock-bajo' || f.value === 'sin-ganancia') && (conteo?.[f.value] ?? 0) > 0
                  ? { tono: 'aviso' as const }
                  : {}),
              }))}
            />

            {conteo && porRevisar.length > 0 && (
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
                <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">Por revisar</span>
                <Filtros
                  etiqueta="Por revisar"
                  tamano="chica"
                  ocultarAyudaElegida
                  valor={filtro}
                  onCambiar={(v) => void cambiarVista(() => setFiltro(filtro === v ? 'todos' : v))}
                  filtros={porRevisar.map((f) => ({
                    valor: f,
                    etiqueta: REVISAR[f].label,
                    ayuda: REVISAR_CORTO[f].ayuda,
                    Icono: REVISAR_CORTO[f].Icono,
                    cuenta: conteo[f],
                    tono: 'aviso' as const,
                  }))}
                />
              </div>
            )}
          </div>

          {filtro === 'archivados' && (
            <p className={adminNotice('neutral')}>
              Los archivados no se ven en la tienda ni en &quot;Todos&quot;. Para quitar uno del todo, muévelo a la papelera.
            </p>
          )}
          {esFiltroRevisar(filtro) && <p className={adminNotice('warning')}>{REVISAR[filtro].ayuda}.</p>}

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_13rem_13rem_13rem]">
            <div className="relative sm:col-span-2 xl:col-span-1">
              <IconoBuscar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar productos"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, SKU, marca o código"
                className={`${adminInput()} pl-9`}
              />
            </div>
            <div>
              <label htmlFor="filtro-cat" className="sr-only">Categoría</label>
              <select id="filtro-cat" className={adminInput()} value={categoria} onChange={(e) => void cambiarVista(() => setCategoria(e.target.value))}>
                <option value="">Todas las categorías</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            {verCosto && (
              <div>
                <label htmlFor="filtro-prov" className="sr-only">Proveedor</label>
                <select id="filtro-prov" className={adminInput()} value={proveedor} onChange={(e) => void cambiarVista(() => setProveedor(e.target.value))}>
                  <option value="">Todos los proveedores</option>
                  {proveedores.map((p) => <option key={p.id} value={p.id}>{p.name} ({miles(p.productos)})</option>)}
                  <option value="ninguno">Sin proveedor</option>
                </select>
              </div>
            )}
            <div className={verCosto ? '' : 'xl:col-span-2'}>
              <label htmlFor="orden" className="sr-only">Orden</label>
              <select id="orden" className={adminInput()} value={orden} onChange={(e) => void cambiarVista(() => setOrden(e.target.value as OrdenLista))}>
                {ORDENES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>

          {modoLote && (
            <div className="space-y-2 rounded-2xl border border-brand-200 bg-brand-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-brand-900">
                  Edición en lote: elige qué columnas quieres trabajar y presiona Enter o Tab entre celdas.
                </p>
                <div className={adminTabScroll}>
                  <div className={adminTabList} role="tablist" aria-label="Columnas de edición en lote">
                    <button type="button" role="tab" aria-selected={presetLote === 'precios'} onClick={() => setPresetLote('precios')} className={adminTab(presetLote === 'precios')}>
                      Precios y stock
                    </button>
                    <button type="button" role="tab" aria-selected={presetLote === 'medidas'} onClick={() => setPresetLote('medidas')} className={adminTab(presetLote === 'medidas')}>
                      Peso y medidas
                    </button>
                    <button type="button" role="tab" aria-selected={presetLote === 'marca'} onClick={() => setPresetLote('marca')} className={adminTab(presetLote === 'marca')}>
                      Marca y categoría
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {seleccion.size > 0 && verCosto && !modoLote && (
            <div className="sticky top-[4.5rem] z-[var(--z-sticky)] space-y-1 rounded-2xl bg-brand-600 p-2 text-white shadow-lg sm:flex sm:items-center sm:gap-2 sm:space-y-0">
              <div className="flex items-center justify-between gap-2 sm:contents">
                <span className="px-2 text-sm font-semibold">{miles(seleccion.size)} seleccionado{seleccion.size === 1 ? '' : 's'}</span>
                <button type="button" onClick={quitarSeleccion} className="inline-flex min-h-11 items-center gap-1 px-2 text-sm text-white/85 hover:text-white sm:order-last sm:ml-auto">
                  <IconoCerrar className="h-4 w-4" aria-hidden="true" /> Quitar selección
                </button>
              </div>
              <div className="-mx-2 flex gap-2 overflow-x-auto px-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                <button type="button" onClick={() => setMasivo({ campo: 'status', valor: 'PUBLISHED' })} className="min-h-11 shrink-0 rounded-lg border border-white/30 px-3 text-sm hover:bg-white/15">Activar</button>
                <button type="button" onClick={() => setMasivo({ campo: 'status', valor: 'DRAFT' })} className="min-h-11 shrink-0 rounded-lg border border-white/30 px-3 text-sm hover:bg-white/15">Desactivar</button>
                <button type="button" onClick={() => setMasivo({ campo: 'pricePercent', valor: '' })} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-white/30 px-3 text-sm hover:bg-white/15">
                  <IconoPorcentaje className="h-4 w-4" aria-hidden="true" /> Precio
                </button>
                <button type="button" onClick={() => setMasivo({ campo: 'category', valor: '' })} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-white/30 px-3 text-sm hover:bg-white/15">
                  <IconoVariantes className="h-4 w-4" aria-hidden="true" /> Categoría
                </button>
                <button type="button" onClick={() => setMasivo({ campo: 'stock', valor: '' })} className="min-h-11 shrink-0 rounded-lg border border-white/30 px-3 text-sm hover:bg-white/15">Stock fijo</button>
                <button type="button" onClick={() => void eliminarSeleccion()} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-white/30 px-3 text-sm hover:bg-white/15">
                  <IconoEliminar className="h-4 w-4" aria-hidden="true" /> A la papelera
                </button>
              </div>
            </div>
          )}

          {cargando ? (
            <div className="flex justify-center py-12" role="status" aria-label="Cargando productos"><div className={adminSpinner} /></div>
          ) : productos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
              <p className="font-semibold text-ink">{!hayFiltros && datos.resumen.catalogo === 0 ? 'Todavía no hay productos' : 'Ningún producto con estos filtros'}</p>
              {!hayFiltros && datos.resumen.catalogo === 0 && verCosto
                ? <Link href="/admin/products/new" className={`${adminPrimaryButton} mt-4`}><IconoMas className="h-4 w-4" aria-hidden="true" /> Nuevo producto</Link>
                : hayFiltros
                  ? <button type="button" onClick={limpiarFiltros} className={`${adminSecondaryButton} mt-4`}>Quitar filtros</button>
                  : null}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted" aria-live="polite">
                  {datos.total <= datos.porPagina ? `Mostrando ${miles(datos.total)}` : `Mostrando ${miles(desde)} a ${miles(hasta)} de ${miles(datos.total)}`}
                  {actualizando && <span className="ml-2 text-brand-600">Actualizando…</span>}
                </p>
                {ofrecerTodos && verCosto && !modoLote && (
                  <button type="button" onClick={() => void seleccionarLosQueCoinciden()} disabled={seleccionandoTodos} className="min-h-11 text-sm font-semibold text-brand-600 underline disabled:opacity-60">
                    {seleccionandoTodos ? 'Seleccionando…' : `Seleccionar los ${miles(datos.total)} que coinciden`}
                  </button>
                )}
              </div>
              <div className={actualizando ? 'opacity-70 transition-opacity' : ''}>
                <ListaProductos
                  productos={productos}
                  categorias={categorias}
                  marcas={marcas}
                  seleccion={seleccion}
                  onSeleccionar={seleccionar}
                  onSeleccionarTodos={seleccionarTodos}
                  tasaVES={tasaVES}
                  ivaPercent={ivaPercent}
                  verCosto={verCosto}
                  stockBajo={stockBajo}
                  modoLote={modoLote}
                  presetLote={presetLote}
                  borradoresLote={borradoresLote}
                  conflictosLote={conflictosLote}
                  onCambioLote={cambiarCeldaLote}
                  onStockDirectoActualizado={actualizarStockFila}
                  onPrecioDirectoActualizado={actualizarPrecioFila}
                  onVer={setVista}
                  onDuplicar={duplicar}
                  onEstado={(p) => void cambiarEstado(p)}
                  onDestacar={(p) => void destacar(p)}
                  onEliminar={eliminar}
                  duplicando={duplicando}
                  editando={editando}
                />
              </div>
              <Paginador pagina={datos.pagina} paginas={datos.paginas} onIr={(n) => void irAPagina(n)} />
            </>
          )}
        </>
      )}

      {modoLote && verCosto && tab === 'local' && (
        <BarraEdicionLote
          borradores={borradoresLote}
          conocidos={conocidos}
          categorias={categorias}
          ivaPercent={ivaPercent}
          guardando={guardandoLote}
          onDescartar={() => void salirModoLote()}
          onGuardar={guardarLote}
        />
      )}

      {vista && (
        <VistaRapida
          p={vista}
          tasaVES={tasaVES}
          ivaPercent={ivaPercent}
          verCosto={verCosto}
          puedeEditar={verCosto}
          onClose={() => setVista(null)}
          onEstado={(p) => void cambiarEstado(p)}
        />
      )}

      {faltanteModal && (
        <ModalCompletarPublicacion
          producto={faltanteModal.producto}
          faltantes={faltanteModal.faltantes}
          onClose={() => setFaltanteModal(null)}
          onPublicado={recargar}
        />
      )}

      {masivo && (
        <EdicionMasiva
          cantidad={seleccion.size}
          digitales={digitalesSeleccionados}
          campoInicial={masivo.campo}
          valorInicial={masivo.valor}
          categorias={categorias}
          muestras={muestrasSeleccionadas}
          onClose={() => setMasivo(null)}
          onAplicar={aplicarMasivo}
        />
      )}
    </div>
  );
}
