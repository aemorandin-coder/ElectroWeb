'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  IconoAbrirAparte,
  IconoAdvertencia,
  IconoCheck,
  IconoFlechaDerecha,
  IconoFlechaIzquierda,
  IconoGuardar,
  IconoMas,
  IconoMenos,
  IconoReloj,
} from '@/components/iconos';
import ModalDialog from '@/components/ui/ModalDialog';
import AvisoPresencia from '@/components/admin/edicion/AvisoPresencia';
import AvisoCambioAjeno from '@/components/admin/edicion/AvisoCambioAjeno';
import BorradorRecuperado from '@/components/admin/edicion/BorradorRecuperado';
import HistorialRecurso from '@/components/admin/edicion/HistorialRecurso';
import DialogoConflicto from '@/components/admin/edicion/DialogoConflicto';
import {
  adminBadge,
  adminDato,
  adminError,
  adminInput,
  adminModalBody,
  adminModalFooter,
  adminModalHeader,
  adminModalTitle,
  adminNotice,
  adminPrimaryButton,
  adminSecondaryButton,
  adminSpinner,
  adminTab,
  adminTabList,
  adminTabScroll,
} from '@/lib/admin-ui';
import ImagePanel from './wizard/ImagePanel';
import PhysicalStep1BasicInfo from './wizard/physical/Step1BasicInfo';
import PhysicalStep2Prices from './wizard/physical/Step2Prices';
import ConditionSection from './wizard/physical/ConditionSection';
import PhysicalStep3Specs from './wizard/physical/Step3Specs';
import DigitalStep1Platform from './wizard/digital/Step1Platform';
import DigitalStep2Variants from './wizard/digital/Step2Variants';
import DigitalStep3Delivery from './wizard/digital/Step3Delivery';
import StepSEO from './wizard/StepSEO';
import { Seccion } from './wizard/Campo';
import KardexProducto from './KardexProducto';
import { vistaRecordada } from './lista/vista';
import { tabPorSeccion, useEditorProducto, type TabFicha } from './editor/useEditorProducto';
import type { EstadoProducto } from './wizard/producto-a-formulario';

const ESTADO_INFO: Record<EstadoProducto, { texto: string; tono: 'success' | 'brand' | 'neutral' }> = {
  PUBLISHED: { texto: 'Publicado', tono: 'success' },
  DRAFT: { texto: 'Borrador', tono: 'brand' },
  ARCHIVED: { texto: 'Archivado', tono: 'neutral' },
};

const SECCIONES_VALIDAS: Set<string> = new Set([
  'general',
  'fotos',
  'envio',
  'condicion',
  'especificaciones',
  'seo',
  'historial',
  'montos',
  'entrega',
]);

/**
 * G-78: editor directo por pestañas para productos existentes (/admin/products/[id]).
 * Sustituye el asistente de 5 pasos al editar: permite cambiar precio, stock, fotos o envío al instante
 * con guardado diferencial y confirmación Antes -> Después sobre productos publicados.
 */
export default function FichaProducto({ productId }: { productId: string }) {
  const searchParams = useSearchParams();
  const editor = useEditorProducto(productId);
  const { data, base, categories, errors, faltantesPublicacion, isFetching, isLoading, estadoGuardado, estadoDestino } = editor;
  const isPhysical = (data.productType ?? 'PHYSICAL') === 'PHYSICAL';

  const seccionUrl = searchParams.get('seccion');
  const [tabManual, setTabManual] = useState<{ url: string | null; tab: TabFicha } | null>(null);
  const tabDesdeUrl: TabFicha = seccionUrl && SECCIONES_VALIDAS.has(seccionUrl) ? (seccionUrl as TabFicha) : 'general';
  const tab: TabFicha = tabManual && tabManual.url === seccionUrl ? tabManual.tab : tabDesdeUrl;
  const setTab = (siguiente: TabFicha) => setTabManual({ url: seccionUrl, tab: siguiente });

  // Confirmación Antes -> Después al editar o activar algo publicado
  const [confirmarModal, setConfirmarModal] = useState<{ open: boolean; volverAlTerminar: boolean }>({
    open: false,
    volverAlTerminar: false,
  });
  const confirmarTituloId = useId();

  // Controles de stock directo inline (Tab general de productos físicos)
  const [notaStock, setNotaStock] = useState('');
  const baseStock = data.stock || '0';
  const [conteoBorrador, setConteoBorrador] = useState<{ base: string; valor: string } | null>(null);
  const conteoExacto = conteoBorrador && conteoBorrador.base === baseStock ? conteoBorrador.valor : baseStock;
  const setConteoExacto = (valor: string) => setConteoBorrador({ base: baseStock, valor });
  const [stockOcupado, setStockOcupado] = useState(false);
  const [errorStock, setErrorStock] = useState('');
  const [bajoApartado, setBajoApartado] = useState<{ apartado: number; nuevoStock: number } | null>(null);

  if (isFetching) {
    return (
      <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3">
        <div className={adminSpinner} />
        <p className="text-sm font-medium text-muted">Cargando producto…</p>
      </div>
    );
  }

  const tabs: Array<{ id: TabFicha; label: string }> = isPhysical
    ? [
        { id: 'general', label: 'General y precios' },
        { id: 'fotos', label: `Fotos (${data.images.length})` },
        { id: 'envio', label: 'Envío y medidas' },
        { id: 'condicion', label: 'Condición y detalles' },
        { id: 'especificaciones', label: `Especificaciones (${Object.keys(data.specifications).length})` },
        { id: 'seo', label: 'Google y redes' },
        { id: 'historial', label: 'Historial y Kardex' },
      ]
    : [
        { id: 'general', label: 'General y plataforma' },
        { id: 'montos', label: `Montos (${data.digitalVariants.length})` },
        { id: 'fotos', label: `Fotos (${data.images.length})` },
        { id: 'entrega', label: 'Entrega' },
        { id: 'seo', label: 'Google y redes' },
        { id: 'historial', label: 'Historial' },
      ];

  const solicitarGuardar = async (volverAlTerminar: boolean) => {
    if (editor.bloqueado) {
      toast.error('Este producto está en la papelera: restáuralo o guárdalo como producto nuevo');
      return;
    }
    const valid = editor.validarAntesDeGuardar();
    if (!valid.ok) {
      if (valid.tabError) setTab(valid.tabError);
      return;
    }
    const requiereResumenPublicado = estadoGuardado === 'PUBLISHED' || estadoDestino === 'PUBLISHED';
    if (requiereResumenPublicado && editor.cambiosResumen.length > 0) {
      setConfirmarModal({ open: true, volverAlTerminar });
      return;
    }
    const res = await editor.enviar(data, estadoDestino, 0, volverAlTerminar);
    if (!res.ok && res.publicadoFaltantes?.length) {
      setTab(tabPorSeccion(res.publicadoFaltantes[0].seccion, isPhysical ? 'PHYSICAL' : 'DIGITAL'));
    }
  };

  const confirmarGuardarPublicado = async () => {
    const { volverAlTerminar } = confirmarModal;
    setConfirmarModal({ open: false, volverAlTerminar: false });
    const res = await editor.enviar(data, estadoDestino, 0, volverAlTerminar);
    if (!res.ok && res.publicadoFaltantes?.length) {
      setTab(tabPorSeccion(res.publicadoFaltantes[0].seccion, isPhysical ? 'PHYSICAL' : 'DIGITAL'));
    }
  };

  const ajustarStockDelta = async (delta: number, confirmar = false) => {
    if (stockOcupado || editor.bloqueado) return;
    setErrorStock('');
    setBajoApartado(null);
    setStockOcupado(true);
    try {
      const res = await fetch(`/api/admin/products/${productId}/stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modo: 'delta',
          delta,
          nota: notaStock.trim() || undefined,
          confirmarBajoApartado: confirmar,
        }),
      });
      const cuerpo = (await res.json().catch(() => ({}))) as {
        error?: string;
        codigo?: string;
        apartado?: number;
        nuevoStock?: number;
        stock?: number;
        reservedStock?: number;
        updatedAt?: string;
      };
      if (!res.ok) {
        if (res.status === 409 && cuerpo.codigo === 'bajo_apartado' && cuerpo.apartado !== undefined && cuerpo.nuevoStock !== undefined) {
          setBajoApartado({ apartado: cuerpo.apartado, nuevoStock: cuerpo.nuevoStock });
          return;
        }
        setErrorStock(cuerpo.error || 'No se pudo ajustar el stock');
        return;
      }
      if (typeof cuerpo.stock === 'number' && cuerpo.updatedAt) {
        editor.aplicarStockDirectoActualizado(cuerpo.stock, cuerpo.updatedAt, cuerpo.reservedStock);
        setNotaStock('');
        toast.success(`Stock actualizado: ${cuerpo.stock} u.`);
      }
    } catch {
      setErrorStock('Error de conexión al ajustar el stock');
    } finally {
      setStockOcupado(false);
    }
  };

  const aplicarConteoExacto = async (confirmar = false) => {
    if (stockOcupado || editor.bloqueado) return;
    setErrorStock('');
    setBajoApartado(null);
    const limpio = conteoExacto.trim();
    if (!/^\d+$/.test(limpio)) {
      setErrorStock('Escribe un número entero (0 o mayor)');
      return;
    }
    const n = Number(limpio);
    setStockOcupado(true);
    try {
      const res = await fetch(`/api/admin/products/${productId}/stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modo: 'exacto',
          stock: n,
          nota: notaStock.trim() || undefined,
          baseUpdatedAt: base?.version ?? undefined,
          expectedStock: Number(base?.form.stock ?? data.stock),
          confirmarBajoApartado: confirmar,
        }),
      });
      const cuerpo = (await res.json().catch(() => ({}))) as {
        error?: string;
        codigo?: string;
        apartado?: number;
        nuevoStock?: number;
        stock?: number;
        stockActual?: number;
        reservedStock?: number;
        updatedAt?: string | null;
      };
      if (!res.ok) {
        if (res.status === 409 && cuerpo.codigo === 'bajo_apartado' && cuerpo.apartado !== undefined && cuerpo.nuevoStock !== undefined) {
          setBajoApartado({ apartado: cuerpo.apartado, nuevoStock: cuerpo.nuevoStock });
          return;
        }
        if (res.status === 409 && cuerpo.codigo === 'conflicto' && typeof cuerpo.stockActual === 'number' && cuerpo.updatedAt) {
          editor.aplicarStockDirectoActualizado(cuerpo.stockActual, cuerpo.updatedAt);
          setConteoExacto(String(cuerpo.stockActual));
        }
        setErrorStock(cuerpo.error || 'No se pudo fijar el conteo');
        return;
      }
      if (typeof cuerpo.stock === 'number' && cuerpo.updatedAt) {
        editor.aplicarStockDirectoActualizado(cuerpo.stock, cuerpo.updatedAt, cuerpo.reservedStock);
        setNotaStock('');
        toast.success(`Conteo guardado: ${cuerpo.stock} u.`);
      }
    } catch {
      setErrorStock('Error de conexión al guardar el conteo');
    } finally {
      setStockOcupado(false);
    }
  };

  const infoEstado = ESTADO_INFO[estadoGuardado];

  return (
    <div className="min-w-0 space-y-5">
      {/* Cabecera sticky alineada con el header de AdminLayout (h-16 -> top-16) */}
      <div className="z-[var(--z-sticky)] -mx-3 border-b border-line bg-white/95 px-3 py-3 backdrop-blur-sm sm:sticky sm:top-16 sm:-mx-4 sm:px-4 lg:-mx-6 lg:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1 lg:flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Link
                href={vistaRecordada()}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-1.5 font-semibold text-brand-700 hover:bg-brand-50"
              >
                <IconoFlechaIzquierda className="h-4 w-4" aria-hidden="true" /> Productos
              </Link>
              <span className={adminBadge(infoEstado.tono)}>{infoEstado.texto}</span>
              <span className={adminDato}>{isPhysical ? 'Físico' : 'Digital'}</span>
              {estadoGuardado === 'PUBLISHED' && editor.slugActual && (
                <a
                  href={`/productos/${editor.slugActual}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-semibold text-brand-700 hover:bg-brand-50"
                >
                  Ver en tienda <IconoAbrirAparte className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
            <h1 className="truncate text-lg font-bold text-ink sm:text-xl">
              {data.name.trim() || 'Editar producto'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
            <select
              aria-label="Estado al guardar"
              value={estadoDestino}
              disabled={editor.bloqueado || isLoading}
              onChange={(e) => editor.setEstadoDestino(e.target.value as EstadoProducto)}
              className="h-11 rounded-lg border border-line-strong bg-white px-3 text-sm font-semibold text-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-50"
            >
              <option value="PUBLISHED">Publicado</option>
              <option value="DRAFT">Borrador</option>
              <option value="ARCHIVED">Archivado</option>
            </select>

            {editor.hayCambios && (
              <button
                type="button"
                onClick={() => editor.descartarCambios()}
                disabled={isLoading}
                className={`${adminSecondaryButton} px-3!`}
              >
                Descartar
              </button>
            )}

            <button
              type="button"
              onClick={() => void solicitarGuardar(false)}
              disabled={isLoading || !editor.hayCambios || editor.bloqueado}
              className={adminPrimaryButton}
            >
              <IconoGuardar className="h-4 w-4" aria-hidden="true" />
              {isLoading ? 'Guardando…' : 'Guardar'}
            </button>

            <button
              type="button"
              onClick={() => void solicitarGuardar(true)}
              disabled={isLoading || !editor.hayCambios || editor.bloqueado}
              className={`${adminSecondaryButton} hidden! sm:inline-flex!`}
            >
              Guardar y volver
            </button>
          </div>
        </div>
      </div>

      {/* Avisos de equipo, borradores y errores */}
      <AvisoPresencia otros={editor.otros} recurso="este producto" />

      {editor.borrador && (
        <BorradorRecuperado
          guardadoEn={editor.borrador.guardadoEn}
          que="cambios sin guardar en este producto"
          onRecuperar={editor.recuperarBorrador}
          onDescartar={editor.limpiarBorrador}
        />
      )}

      {editor.aviso && (
        <AvisoCambioAjeno
          cambio={editor.aviso}
          recurso="producto"
          ocupado={editor.restaurando}
          onRestaurar={editor.restaurarYSeguir}
          onGuardarComoNuevo={editor.guardarComoNuevo}
          onCerrar={editor.olvidarCambio}
        />
      )}

      {errors.general && (
        <div className={`${adminNotice('danger')} flex items-start gap-2.5 font-semibold`} role="alert">
          <IconoAdvertencia className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{errors.general}</span>
        </div>
      )}

      {faltantesPublicacion.length > 0 && (
        <div className={`${adminNotice('warning')} space-y-2`} role="alert">
          <p className="font-semibold text-ink">Para publicar este producto falta completar:</p>
          <ul className="space-y-1.5">
            {faltantesPublicacion.map((f) => (
              <li key={f.campo} className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
                <span>• {f.etiqueta}</span>
                <button
                  type="button"
                  onClick={() => setTab(tabPorSeccion(f.seccion, isPhysical ? 'PHYSICAL' : 'DIGITAL'))}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-200 hover:bg-brand-100"
                >
                  Completar <IconoFlechaDerecha className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Pestañas directas de sección */}
      <div className={adminTabScroll}>
        <div role="tablist" aria-label="Secciones del producto" className={adminTabList}>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={adminTab(tab === t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Contenido de la pestaña activa */}
      <div className="rounded-2xl border border-line bg-white p-4 sm:p-6">
        {isPhysical && tab === 'general' && (
          <div className="space-y-8">
            <PhysicalStep2Prices
              data={data}
              onChange={editor.merge}
              errors={errors}
              categories={categories}
              secciones={{ precio: true, stock: false, envio: false }}
            />

            <Seccion id="sec-stock" titulo="Existencias (stock directo)">
              <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-2xl font-bold tabular-nums text-ink">{data.stock || '0'} u.</span>
                    {editor.reservedStock > 0 && (
                      <span className={adminDato}>{editor.reservedStock} apartadas por confirmar</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('historial')}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                  >
                    <IconoReloj className="h-4 w-4" aria-hidden="true" /> Ver Kardex
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={stockOcupado || editor.bloqueado || Number(data.stock || 0) <= 0}
                    onClick={() => void ajustarStockDelta(-1)}
                    className={`${adminSecondaryButton} min-w-14 px-3!`}
                    aria-label="Restar 1 al stock"
                  >
                    <IconoMenos className="h-4 w-4" aria-hidden="true" /> 1
                  </button>
                  <button
                    type="button"
                    disabled={stockOcupado || editor.bloqueado}
                    onClick={() => void ajustarStockDelta(1)}
                    className={`${adminSecondaryButton} min-w-14 px-3!`}
                    aria-label="Sumar 1 al stock"
                  >
                    <IconoMas className="h-4 w-4" aria-hidden="true" /> 1
                  </button>
                  <button
                    type="button"
                    disabled={stockOcupado || editor.bloqueado}
                    onClick={() => void ajustarStockDelta(5)}
                    className={`${adminSecondaryButton} min-w-14 px-3!`}
                    aria-label="Sumar 5 al stock"
                  >
                    <IconoMas className="h-4 w-4" aria-hidden="true" /> 5
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
                  <div>
                    <label htmlFor="ficha-stock-exacto" className="mb-1 block text-xs font-semibold text-ink-soft">
                      Conteo exacto
                    </label>
                    <input
                      id="ficha-stock-exacto"
                      type="text"
                      inputMode="numeric"
                      value={conteoExacto}
                      disabled={stockOcupado || editor.bloqueado}
                      onChange={(e) => setConteoExacto(e.target.value.replace(/\D/g, ''))}
                      className={`${adminInput(Boolean(errorStock))} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="ficha-stock-nota" className="mb-1 block text-xs font-semibold text-ink-soft">
                      Motivo opcional
                    </label>
                    <input
                      id="ficha-stock-nota"
                      type="text"
                      maxLength={300}
                      value={notaStock}
                      disabled={stockOcupado || editor.bloqueado}
                      onChange={(e) => setNotaStock(e.target.value)}
                      placeholder="Ej: Conteo en depósito / reposición"
                      className={adminInput()}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={stockOcupado || editor.bloqueado || conteoExacto.trim() === (data.stock || '0')}
                    onClick={() => void aplicarConteoExacto(false)}
                    className={adminSecondaryButton}
                  >
                    Fijar conteo
                  </button>
                </div>

                {errorStock && <p className={adminError} role="alert">{errorStock}</p>}

                {bajoApartado && (
                  <div className={`${adminNotice('warning')} space-y-2`} role="alert">
                    <p className="text-sm font-semibold text-ink">
                      Hay {bajoApartado.apartado} {bajoApartado.apartado === 1 ? 'unidad apartada' : 'unidades apartadas'} por pagos en verificación. ¿Seguro que quieres fijarlo en {bajoApartado.nuevoStock} u.?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void aplicarConteoExacto(true)}
                        disabled={stockOcupado}
                        className={adminPrimaryButton}
                      >
                        Confirmar conteo en {bajoApartado.nuevoStock} u.
                      </button>
                      <button
                        type="button"
                        onClick={() => setBajoApartado(null)}
                        disabled={stockOcupado}
                        className={adminSecondaryButton}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </Seccion>

            <div className="border-t border-line pt-6">
              <PhysicalStep1BasicInfo
                data={data}
                onChange={editor.merge}
                errors={errors}
                categories={categories}
                ocultarCondicion
              />
            </div>
          </div>
        )}

        {!isPhysical && tab === 'general' && (
          <DigitalStep1Platform
            data={data}
            onChange={editor.merge}
            errors={errors}
            categories={categories}
          />
        )}

        {!isPhysical && tab === 'montos' && (
          <DigitalStep2Variants
            data={data}
            onChange={editor.merge}
            errors={errors}
            categories={categories}
          />
        )}

        {tab === 'fotos' && (
          <div className="max-w-xl">
            <ImagePanel
              images={data.images}
              onChange={(imgs) => editor.merge({ images: imgs })}
              error={errors.images}
              badge={!isPhysical || data.condition === 'NEW'}
              sinSticky
            />
          </div>
        )}

        {isPhysical && tab === 'envio' && (
          <PhysicalStep2Prices
            data={data}
            onChange={editor.merge}
            errors={errors}
            categories={categories}
            secciones={{ precio: false, stock: false, envio: true }}
          />
        )}

        {!isPhysical && tab === 'entrega' && (
          <DigitalStep3Delivery
            data={data}
            onChange={editor.merge}
            errors={errors}
            categories={categories}
          />
        )}

        {isPhysical && tab === 'condicion' && (
          <ConditionSection data={data} onChange={editor.merge} errors={errors} />
        )}

        {isPhysical && tab === 'especificaciones' && (
          <PhysicalStep3Specs
            data={data}
            onChange={editor.merge}
            errors={errors}
            categories={categories}
          />
        )}

        {tab === 'seo' && (
          <StepSEO
            data={data}
            onChange={editor.merge}
            errors={errors}
            categories={categories}
            slugActual={editor.slugActual}
          />
        )}

        {tab === 'historial' && (
          <div className="space-y-6">
            {isPhysical && (
              <section aria-labelledby="ficha-kardex-titulo" className="space-y-3">
                <h2 id="ficha-kardex-titulo" className="text-base font-semibold text-ink">
                  Movimientos de stock (Kardex)
                </h2>
                <KardexProducto productId={productId} recargar={base?.version} />
              </section>
            )}
            <HistorialRecurso
              recurso={`product:${productId}`}
              recargar={editor.aviso?.en ?? base?.version}
            />
          </div>
        )}
      </div>

      {/* Confirmación Antes -> Después al cambiar algo publicado */}
      <ModalDialog
        open={confirmarModal.open}
        onClose={() => setConfirmarModal({ open: false, volverAlTerminar: false })}
        ariaLabelledBy={confirmarTituloId}
        size="lg"
      >
        <div className={adminModalHeader}>
          <h2 id={confirmarTituloId} className={adminModalTitle}>
            {estadoDestino === 'PUBLISHED' && estadoGuardado !== 'PUBLISHED'
              ? 'Publicar producto en la tienda'
              : 'Revisar cambios en producto publicado'}
          </h2>
        </div>
        <div className={`${adminModalBody} space-y-3`}>
          <p className="text-sm text-muted">
            Revisa qué cambia antes de confirmar. Estos datos aplican directo en el catálogo:
          </p>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {editor.cambiosResumen.map((c) => (
              <li key={c.campo} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[12rem_1fr] sm:items-center sm:gap-3">
                <span className="font-semibold text-ink">{c.etiqueta}</span>
                <span className="flex flex-wrap items-center gap-2 text-xs sm:text-sm [overflow-wrap:anywhere]">
                  <span className="rounded bg-white px-2 py-0.5 text-muted line-through ring-1 ring-inset ring-line">
                    {c.antes}
                  </span>
                  <IconoFlechaDerecha className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                  <span className="rounded bg-brand-50 px-2 py-0.5 font-semibold text-brand-700 ring-1 ring-inset ring-brand-200">
                    {c.despues}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className={adminModalFooter}>
          <button
            type="button"
            onClick={() => setConfirmarModal({ open: false, volverAlTerminar: false })}
            disabled={isLoading}
            className={adminSecondaryButton}
          >
            Volver a editar
          </button>
          <button
            type="button"
            onClick={() => void confirmarGuardarPublicado()}
            disabled={isLoading}
            className={adminPrimaryButton}
          >
            <IconoCheck className="h-4 w-4" aria-hidden="true" />
            {isLoading ? 'Guardando…' : 'Confirmar y guardar'}
          </button>
        </div>
      </ModalDialog>

      {editor.conflicto && (
        <DialogoConflicto
          quien={editor.conflicto.quien}
          conflictos={editor.conflicto.conflictos}
          etiquetas={editor.etiquetasConflicto}
          formatear={editor.formatearConflicto}
          guardando={isLoading}
          onGuardar={editor.resolverConflicto}
          onCancelar={() => editor.setConflicto(null)}
        />
      )}
    </div>
  );
}
