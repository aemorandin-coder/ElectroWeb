'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Afecta, Campo, ListaCambios, type CambioCampo } from '@/components/admin/Asistente';
import Ayuda from '@/components/admin/Ayuda';
import Opcion from '@/components/admin/Opcion';
import PresenciaEnEditor from '@/components/admin/edicion/PresenciaEnEditor';
import {
  IconoAbrirAparte,
  IconoCerrar,
  IconoCopiar,
  IconoCuadricula,
  IconoEliminar,
  IconoFlechaIzquierda,
  IconoGuardar,
  IconoLista,
  IconoOferta,
  IconoPaquete,
  IconoTienda,
  IconoVer,
} from '@/components/iconos';
import ModalDialog from '@/components/ui/ModalDialog';
import {
  adminBadge,
  adminCard,
  adminDato,
  adminIconButton,
  adminInput,
  adminModalBody,
  adminModalFooter,
  adminModalHeader,
  adminModalTitle,
  adminPageHeaderCompact,
  adminPageStack,
  adminPageTitle,
  adminPrimaryButton,
  adminSecondaryButton,
  adminSpinner,
} from '@/lib/admin-ui';
import { getAutoIcon, getCategoryIconOption } from '@/lib/category-icons';
import type { AdminCategoryDTO } from '@/lib/dto/category';
import { enviarConVersion } from '@/lib/edicion/guardado';
import { useConflictoDeFormulario } from '@/lib/edicion/useConflictoDeFormulario';
import { toSlugCategoria } from '@/lib/validations/category';
import ModalEliminarCategoria from './ModalEliminarCategoria';
import SelectorIconoCategoria from './SelectorIconoCategoria';
import VistaPreviaCategoria from './VistaPreviaCategoria';
import type { CategoriaRaizOpcion } from './servidor';

interface FormCat {
  name: string;
  description: string;
  icon: string;
  parentId: string;
  isDepartment: boolean;
  sortOrder: number;
}

const ETIQUETAS_CONFLICTO: Record<string, string> = {
  name: 'Nombre',
  description: 'Descripción',
  icon: 'Ícono',
  parentId: 'Categoría principal',
  isDepartment: 'Departamento aparte',
  sortOrder: 'Orden manual',
};

function dtoAForm(c: AdminCategoryDTO): FormCat {
  return {
    name: c.name,
    description: c.description ?? '',
    icon: c.icon ?? '',
    parentId: c.parentId ?? '',
    isDepartment: Boolean(c.isDepartment && !c.parentId),
    sortOrder: c.sortOrder ?? 0,
  };
}

function normalizarForm(f: FormCat): FormCat {
  const parentId = f.parentId.trim();
  const sortOrder = Number.isFinite(f.sortOrder)
    ? Math.max(0, Math.min(9999, Math.trunc(f.sortOrder)))
    : 0;
  return {
    name: f.name.trim(),
    description: f.description.trim(),
    icon: f.icon.trim(),
    parentId,
    isDepartment: parentId ? false : Boolean(f.isDepartment),
    sortOrder,
  };
}

function descripcionIcono(iconName: string, nombreCat: string): string {
  if (!iconName) {
    const auto = getCategoryIconOption(nombreCat ? getAutoIcon(nombreCat) : 'IconoCuadricula');
    return `Automático (${auto?.label ?? 'Otros'})`;
  }
  return getCategoryIconOption(iconName)?.label ?? iconName;
}

interface Props {
  inicial: AdminCategoryDTO;
  raices: CategoriaRaizOpcion[];
  todas: AdminCategoryDTO[];
}

/**
 * G-79: editor directo en 1 pantalla para cambiar una categoría existente (A4).
 * Conserva presencia en vivo, OCC con resolución de conflictos, vista previa lateral/móvil,
 * confirmación "Antes → Después" con impacto y eliminación/fusión atómica.
 */
export default function EditorCategoria({ inicial, raices, todas }: Props) {
  const router = useRouter();
  const [actual, setActual] = useState<AdminCategoryDTO>(inicial);
  const [base, setBase] = useState<FormCat>(() => dtoAForm(inicial));
  const [form, setForm] = useState<FormCat>(() => dtoAForm(inicial));
  const [baseUpdatedAt, setBaseUpdatedAt] = useState<string>(inicial.updatedAt);

  const [guardando, setGuardando] = useState(false);
  const [modalConfirmar, setModalConfirmar] = useState(false);
  const [modalVistaMovil, setModalVistaMovil] = useState(false);
  const [modalEliminar, setModalEliminar] = useState(false);

  const raicesPorId = useMemo(() => new Map(raices.map((r) => [r.id, r])), [raices]);

  const { resolver, dialogo: dialogoConflicto } = useConflictoDeFormulario(
    ETIQUETAS_CONFLICTO,
    (campo, valor) => {
      if (campo === 'parentId') {
        const id = typeof valor === 'string' ? valor : '';
        return id ? raicesPorId.get(id)?.name ?? id : 'Ninguna (categoría principal)';
      }
      if (campo === 'isDepartment') return valor ? 'Sí (departamento aparte)' : 'No (Tecnología y digital)';
      if (campo === 'icon') {
        const ic = typeof valor === 'string' ? valor : '';
        return descripcionIcono(ic, form.name);
      }
      if (campo === 'sortOrder') return Number(valor) === 0 ? 'Automático (0)' : String(valor);
      if (valor === '' || valor === null || valor === undefined) return 'Vacío';
      return String(valor);
    },
  );

  const formLimpio = useMemo(() => normalizarForm(form), [form]);
  const baseLimpia = useMemo(() => normalizarForm(base), [base]);

  const ubicacion: 'principal' | 'subcategoria' | 'departamento' = form.parentId
    ? 'subcategoria'
    : form.isDepartment
      ? 'departamento'
      : 'principal';

  const tieneSubcategorias = actual.conteo.subcategorias > 0;
  const padreActual = form.parentId ? raicesPorId.get(form.parentId) ?? null : null;

  const publicadosVisibles =
    ubicacion === 'subcategoria' ? actual.conteo.publicados : actual.conteo.publicadosConHijas;
  const visibleEnTienda = publicadosVisibles > 0;

  const errorValidacion = useMemo(() => {
    if (!formLimpio.name) return 'Escribe el nombre de la categoría';
    if (formLimpio.name.length < 2) return 'Usa al menos 2 caracteres para el nombre';
    if (formLimpio.name.length > 60) return 'El nombre no puede pasar de 60 caracteres';
    if (!toSlugCategoria(formLimpio.name)) return 'El nombre debe incluir letras o números';
    if (formLimpio.description.length > 300) return 'La descripción no puede pasar de 300 caracteres';
    if (formLimpio.parentId && tieneSubcategorias) {
      return 'Mueve sus subcategorías antes de convertirla en subcategoría';
    }
    if (ubicacion === 'subcategoria' && !padreActual) {
      return 'Elige una categoría principal válida';
    }
    return null;
  }, [formLimpio, tieneSubcategorias, ubicacion, padreActual]);

  const cambios = useMemo<CambioCampo[]>(() => {
    const lista: CambioCampo[] = [];
    if (formLimpio.name !== baseLimpia.name) {
      lista.push({ campo: 'name', nombre: 'Nombre', antes: baseLimpia.name, despues: formLimpio.name });
    }
    const ubAntes = baseLimpia.parentId
      ? `Subcategoría de ${raicesPorId.get(baseLimpia.parentId)?.name ?? 'otra categoría'}`
      : baseLimpia.isDepartment
        ? 'Departamento aparte'
        : 'Categoría principal';
    const ubDespues = formLimpio.parentId
      ? `Subcategoría de ${raicesPorId.get(formLimpio.parentId)?.name ?? 'otra categoría'}`
      : formLimpio.isDepartment
        ? 'Departamento aparte'
        : 'Categoría principal';
    if (ubAntes !== ubDespues) {
      lista.push({ campo: 'ubicacion', nombre: 'Ubicación', antes: ubAntes, despues: ubDespues });
    }
    if (formLimpio.sortOrder !== baseLimpia.sortOrder) {
      lista.push({
        campo: 'sortOrder',
        nombre: 'Orden',
        antes: baseLimpia.sortOrder === 0 ? 'Automático (0)' : `Posición ${baseLimpia.sortOrder}`,
        despues: formLimpio.sortOrder === 0 ? 'Automático (0)' : `Posición ${formLimpio.sortOrder}`,
      });
    }
    if (formLimpio.description !== baseLimpia.description) {
      lista.push({
        campo: 'description',
        nombre: 'Descripción',
        antes: baseLimpia.description || 'Sin descripción',
        despues: formLimpio.description || 'Sin descripción',
      });
    }
    if (formLimpio.icon !== baseLimpia.icon) {
      lista.push({
        campo: 'icon',
        nombre: 'Ícono',
        antes: descripcionIcono(baseLimpia.icon, baseLimpia.name),
        despues: descripcionIcono(formLimpio.icon, formLimpio.name),
      });
    }
    return lista;
  }, [formLimpio, baseLimpia, raicesPorId]);

  const hayCambios = cambios.length > 0;

  const filasImpacto = useMemo(() => {
    const filas: { icono: typeof IconoPaquete; texto: string }[] = [];
    if (actual.conteo.totalConHijas > 0) {
      const pub = actual.conteo.publicadosConHijas;
      filas.push({
        icono: IconoPaquete,
        texto: `${actual.conteo.totalConHijas} ${actual.conteo.totalConHijas === 1 ? 'producto asociado' : 'productos asociados'} (${pub} ${pub === 1 ? 'publicado visible' : 'publicados visibles'} en tienda).`,
      });
    }
    if (actual.conteo.subcategorias > 0) {
      filas.push({
        icono: IconoLista,
        texto: `${actual.conteo.subcategorias} ${actual.conteo.subcategorias === 1 ? 'subcategoría' : 'subcategorías'} bajo esta categoría.`,
      });
    }
    if (actual.promocionesCount > 0) {
      filas.push({
        icono: IconoOferta,
        texto: `${actual.promocionesCount} ${actual.promocionesCount === 1 ? 'promoción' : 'promociones'} configurada${actual.promocionesCount === 1 ? '' : 's'} sobre esta categoría.`,
      });
    }
    if (formLimpio.isDepartment !== baseLimpia.isDepartment) {
      filas.push({
        icono: IconoTienda,
        texto: formLimpio.isDepartment
          ? 'Pasará a tener vitrina propia como Departamento aparte en el inicio y /categorias.'
          : 'Volverá al bloque general de Tecnología y digital en el inicio y /categorias.',
      });
    }
    return filas;
  }, [actual, formLimpio.isDepartment, baseLimpia.isDepartment]);

  const guardar = async (datosGuardar: FormCat, version: string) => {
    const limpios = normalizarForm(datosGuardar);
    setGuardando(true);
    try {
      const res = await enviarConVersion<AdminCategoryDTO>(
        '/api/categories',
        'PATCH',
        {
          id: actual.id,
          name: limpios.name,
          description: limpios.description || null,
          icon: limpios.icon || null,
          parentId: limpios.parentId || null,
          isDepartment: limpios.isDepartment,
          sortOrder: limpios.sortOrder,
        },
        version,
      );

      if (res.ok) {
        const nuevoDto = res.datos;
        const nuevoForm = dtoAForm(nuevoDto);
        setActual(nuevoDto);
        setBase(nuevoForm);
        setForm(nuevoForm);
        setBaseUpdatedAt(nuevoDto.updatedAt);
        setModalConfirmar(false);
        toast.success('Cambios guardados');
        router.refresh();
        return;
      }

      if (res.conflicto?.tipo === 'cambiado' && res.conflicto.actual) {
        const servidorDto = res.conflicto.actual as AdminCategoryDTO;
        const suyo = dtoAForm(servidorDto);
        setModalConfirmar(false);
        setActual(servidorDto);
        setBaseUpdatedAt(servidorDto.updatedAt);
        resolver<FormCat>({
          base: baseLimpia,
          mio: limpios,
          suyo,
          quien: res.conflicto.por?.nombre || 'otra persona',
          continuar: async (combinado) => {
            setBase(suyo);
            setForm(combinado);
            await guardar(combinado, servidorDto.updatedAt);
          },
        });
        return;
      }

      if (res.conflicto?.tipo === 'no_existe') {
        toast.error(res.error);
        router.push('/admin/categories');
        return;
      }

      toast.error(res.error || 'No se pudieron guardar los cambios');
    } finally {
      setGuardando(false);
    }
  };

  const copiarEnlace = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/categorias/${actual.slug}`);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };

  const vistaPreviaNodo = (
    <VistaPreviaCategoria
      nombre={formLimpio.name || actual.name}
      slug={actual.slug}
      descripcion={formLimpio.description}
      iconName={formLimpio.icon}
      esSubcategoria={ubicacion === 'subcategoria'}
      nombrePadre={padreActual?.name}
      esDepartamento={ubicacion === 'departamento'}
      publicados={publicadosVisibles}
    />
  );

  return (
    <div className={adminPageStack}>
      <header className={adminPageHeaderCompact}>
        <div className="min-w-0 space-y-1">
          <Link
            href={`/admin/categories?categoria=${encodeURIComponent(actual.id)}`}
            className="inline-flex min-h-6 items-center gap-1 text-xs font-semibold text-brand-500 hover:underline"
          >
            <IconoFlechaIzquierda className="h-3.5 w-3.5" aria-hidden="true" /> Volver a Categorías
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className={`${adminPageTitle} [overflow-wrap:anywhere]`}>{actual.name}</h1>
            <span className={adminBadge(visibleEnTienda ? 'success' : 'neutral')}>
              {visibleEnTienda ? 'Visible en tienda' : 'Oculta en tienda'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className={adminDato}>
              <IconoPaquete className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
              {publicadosVisibles} {publicadosVisibles === 1 ? 'publicado' : 'publicados'}
              {actual.conteo.borradores > 0 ? ` · ${actual.conteo.borradores} borrador` : ''}
            </span>
            {actual.conteo.subcategorias > 0 && (
              <span className={adminDato}>
                <IconoLista className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                {actual.conteo.subcategorias}{' '}
                {actual.conteo.subcategorias === 1 ? 'subcategoría' : 'subcategorías'}
              </span>
            )}
            {actual.promocionesCount > 0 && (
              <span className={adminDato}>
                <IconoOferta className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                {actual.promocionesCount}{' '}
                {actual.promocionesCount === 1 ? 'promoción' : 'promociones'}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setModalVistaMovil(true)}
            className={`${adminSecondaryButton} lg:hidden`}
          >
            <IconoVer className="h-4 w-4" aria-hidden="true" /> Ver cómo queda
          </button>
          <a
            href={`/categorias/${actual.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className={adminSecondaryButton}
          >
            <IconoAbrirAparte className="h-4 w-4" aria-hidden="true" /> Ver en tienda
          </a>
        </div>
      </header>

      <PresenciaEnEditor
        recurso={`category:${actual.id}`}
        etiqueta={actual.name}
        nombreRecurso="categoría"
        femenino
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className={`${adminCard} max-w-3xl space-y-6 p-5 sm:p-6`}>
          <div className="space-y-4">
            <Campo
              etiqueta="Nombre de la categoría"
              id="cat-edit-nombre"
              error={form.name !== base.name && errorValidacion ? errorValidacion : undefined}
            >
              <input
                id="cat-edit-nombre"
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                maxLength={60}
                className={`${adminInput()} max-w-md`}
              />
            </Campo>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span className="font-semibold text-ink-soft">Dirección web fija:</span>
              <code className="rounded bg-surface px-2 py-1 font-semibold text-ink">
                /categorias/{actual.slug}
              </code>
              <button
                type="button"
                onClick={() => void copiarEnlace()}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-600 hover:bg-brand-50"
              >
                <IconoCopiar className="h-3.5 w-3.5" aria-hidden="true" /> Copiar
              </button>
              <Ayuda alinear="izquierda">
                La dirección web se mantiene fija aunque cambies el nombre, para no romper enlaces ya compartidos en WhatsApp, redes o Google.
              </Ayuda>
            </div>

            {actual.previousSlugs.length > 0 && (
              <p className="text-xs text-muted">
                Redirige automáticamente (308) desde:{' '}
                {actual.previousSlugs.map((s) => `/categorias/${s}`).join(', ')}
              </p>
            )}
          </div>

          <div className="border-t border-line pt-5">
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-semibold text-ink">¿Dónde va en la tienda?</legend>
            <div role="radiogroup" aria-label="Ubicación de la categoría" className="grid gap-2">
              <Opcion
                role="radio"
                aria-checked={ubicacion === 'principal'}
                elegida={ubicacion === 'principal'}
                onClick={() => setForm((f) => ({ ...f, parentId: '', isDepartment: false }))}
                icono={IconoCuadricula}
                titulo="Categoría principal (Tecnología y digital)"
                detalle="Aparece en el menú principal, chips del inicio y catálogo general."
              />
              <Opcion
                role="radio"
                aria-checked={ubicacion === 'subcategoria'}
                elegida={ubicacion === 'subcategoria'}
                disabled={tieneSubcategorias || raices.length === 0}
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    parentId: f.parentId || raices[0]?.id || '',
                    isDepartment: false,
                  }))
                }
                icono={IconoLista}
                titulo="Subcategoría dentro de otra"
                detalle={
                  tieneSubcategorias
                    ? `Tiene ${actual.conteo.subcategorias} ${actual.conteo.subcategorias === 1 ? 'subcategoría' : 'subcategorías'} dentro. Muévelas primero para mantener 2 niveles.`
                    : raices.length === 0
                      ? 'No hay otra categoría principal disponible.'
                      : 'Agrupa productos debajo de una categoría principal o departamento.'
                }
              />
              <Opcion
                role="radio"
                aria-checked={ubicacion === 'departamento'}
                elegida={ubicacion === 'departamento'}
                onClick={() => setForm((f) => ({ ...f, parentId: '', isDepartment: true }))}
                icono={IconoTienda}
                titulo="Departamento aparte"
                detalle="Vitrina propia separada de Tecnología (por ejemplo Ferretería o Electrodomésticos)."
              />
            </div>

            {ubicacion === 'subcategoria' && raices.length > 0 && (
              <div className="pt-2">
                <Campo etiqueta="Categoría principal" id="cat-edit-padre">
                  <select
                    id="cat-edit-padre"
                    value={form.parentId}
                    onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value, isDepartment: false }))}
                    className={`${adminInput()} sm:max-w-sm`}
                  >
                    {raices.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.isDepartment ? ' (Departamento)' : ''}
                      </option>
                    ))}
                  </select>
                </Campo>
              </div>
            )}
            </fieldset>
          </div>

          <div className="border-t border-line pt-5">
            <Campo
              etiqueta="Orden en menú y vitrinas"
              id="cat-edit-orden"
              pista="Usa 0 para orden automático (más productos primero). Un número positivo (1, 2, 3…) fija su posición."
            >
              <input
                id="cat-edit-orden"
                type="number"
                min={0}
                max={9999}
                step={1}
                value={form.sortOrder}
                onChange={(e) => {
                  const val = e.target.value === '' ? 0 : Number.parseInt(e.target.value, 10);
                  setForm((f) => ({ ...f, sortOrder: Number.isNaN(val) ? 0 : val }));
                }}
                className={`${adminInput()} sm:max-w-[11rem]`}
              />
            </Campo>
          </div>

          <div className="border-t border-line pt-5">
            <Campo
              etiqueta="Descripción corta (opcional)"
              id="cat-edit-descripcion"
              pista={`Se muestra al abrir la categoría y al compartirla en WhatsApp o Google. (${form.description.trim().length}/300)`}
            >
              <textarea
                id="cat-edit-descripcion"
                rows={2}
                maxLength={300}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Describe brevemente qué productos agrupa esta categoría."
                className={`${adminInput()} max-w-xl resize-y`}
              />
            </Campo>
          </div>

          <div className="border-t border-line pt-5">
            <Campo etiqueta="Ícono en la tienda">
              <SelectorIconoCategoria
                nombreCategoria={form.name}
                value={form.icon}
                onChange={(nextIcon) => setForm((f) => ({ ...f, icon: nextIcon }))}
              />
            </Campo>
          </div>

          <div className="-mx-5 -mb-5 flex flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t border-line bg-surface px-5 py-3.5 sm:-mx-6 sm:-mb-6 sm:px-6">
            <button
              type="button"
              onClick={() => setModalEliminar(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger/10"
            >
              <IconoEliminar className="h-4 w-4" aria-hidden="true" /> Eliminar o fusionar…
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {hayCambios && (
                <button
                  type="button"
                  onClick={() => setForm(base)}
                  disabled={guardando}
                  className={adminSecondaryButton}
                >
                  Descartar
                </button>
              )}
              <button
                type="button"
                disabled={!hayCambios || Boolean(errorValidacion) || guardando}
                onClick={() => setModalConfirmar(true)}
                className={adminPrimaryButton}
              >
                <IconoGuardar className="h-4 w-4" aria-hidden="true" /> Revisar y guardar
              </button>
            </div>
          </div>
        </section>

        <aside className="hidden lg:sticky lg:top-20 lg:block" aria-label="Vista previa en vivo">
          {vistaPreviaNodo}
        </aside>
      </div>

      {/* Modal de confirmación Antes → Después + impacto */}
      <ModalDialog
        open={modalConfirmar}
        onClose={() => !guardando && setModalConfirmar(false)}
        size="lg"
        ariaLabelledBy="modal-confirmar-cat-titulo"
      >
        <div className={adminModalHeader}>
          <h2 id="modal-confirmar-cat-titulo" className={adminModalTitle}>
            Confirmar cambios en {actual.name}
          </h2>
          <button
            type="button"
            onClick={() => !guardando && setModalConfirmar(false)}
            className={`${adminIconButton} h-11 w-11`}
            aria-label="Cerrar confirmación"
          >
            <IconoCerrar className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className={`${adminModalBody} space-y-4`}>
          <ListaCambios cambios={cambios}>
            <Afecta cargando={false} filas={filasImpacto} />
          </ListaCambios>
        </div>
        <div className={adminModalFooter}>
          <button
            type="button"
            disabled={guardando}
            onClick={() => setModalConfirmar(false)}
            className={adminSecondaryButton}
          >
            Volver a editar
          </button>
          <button
            type="button"
            disabled={guardando || !hayCambios}
            onClick={() => void guardar(formLimpio, baseUpdatedAt)}
            className={adminPrimaryButton}
          >
            {guardando ? (
              <>
                <span className={adminSpinner} aria-hidden="true" /> Guardando…
              </>
            ) : (
              <>
                <IconoGuardar className="h-4 w-4" aria-hidden="true" /> Guardar cambios
              </>
            )}
          </button>
        </div>
      </ModalDialog>

      {/* Vista previa en móvil */}
      <ModalDialog
        open={modalVistaMovil}
        onClose={() => setModalVistaMovil(false)}
        size="md"
        ariaLabelledBy="modal-vista-cat-titulo"
      >
        <div className={adminModalHeader}>
          <h2 id="modal-vista-cat-titulo" className={adminModalTitle}>
            Cómo queda en la tienda
          </h2>
          <button
            type="button"
            onClick={() => setModalVistaMovil(false)}
            className={`${adminIconButton} h-11 w-11`}
            aria-label="Cerrar vista previa"
          >
            <IconoCerrar className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className={`${adminModalBody} pb-6`}>{vistaPreviaNodo}</div>
      </ModalDialog>

      <ModalEliminarCategoria
        abierta={modalEliminar}
        categoria={actual}
        todas={todas}
        onCerrar={() => setModalEliminar(false)}
        onEliminada={(_id, destinoId) => {
          router.push(
            destinoId
              ? `/admin/categories?categoria=${encodeURIComponent(destinoId)}`
              : '/admin/categories',
          );
          router.refresh();
        }}
      />

      {dialogoConflicto}
    </div>
  );
}
