'use client';

import { useState, type KeyboardEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  IconoAdvertencia, IconoClientes, IconoCopiar, IconoDigital, IconoEditar, IconoEliminar,
  IconoEstrella, IconoMasOpciones, IconoPaquete, IconoVer,
} from '@/components/iconos';
import { adminBadge, adminIconButton, adminRowZebra, adminTable, adminTableWrap, adminTd, adminTh, type AdminTone } from '@/lib/admin-ui';
import { formatUSD } from '@/lib/currency';
import { desglosePrecio, formatMargen } from '@/lib/precio-sugerido';
import { parseDimensionesCaja } from '@/lib/productos/reglas-publicacion';
import CeldaPrecioDirecto from './CeldaPrecioDirecto';
import CeldaStockDirecto from './CeldaStockDirecto';
import {
  ETIQUETA_ESTADO, type BorradorFilaLote, type Categoria, type ConflictoFilaLote,
  type EstadoProducto, type PresetLote, type ProductoLista,
} from './tipos';

const TONO_ESTADO: Record<EstadoProducto, AdminTone> = {
  PUBLISHED: 'success',
  DRAFT: 'neutral',
  ARCHIVED: 'neutral',
};

interface Props {
  productos: ProductoLista[];
  categorias: Categoria[];
  marcas: string[];
  seleccion: Set<string>;
  onSeleccionar: (id: string) => void;
  onSeleccionarTodos: () => void;
  tasaVES: number;
  ivaPercent: number;
  verCosto: boolean;
  stockBajo: number;
  modoLote: boolean;
  presetLote: PresetLote;
  borradoresLote: Record<string, BorradorFilaLote>;
  conflictosLote: Record<string, ConflictoFilaLote>;
  onCambioLote: (id: string, campo: keyof BorradorFilaLote, valor: string) => void;
  onStockDirectoActualizado: (id: string, nuevoStock: number, nuevoUpdatedAt: string, reservedStock?: number) => void;
  onPrecioDirectoActualizado: (id: string, precioNuevo: number, tachadoNuevo: number | null, updatedAt: string) => void;
  onVer: (p: ProductoLista) => void;
  onDuplicar: (p: ProductoLista) => void;
  onEstado: (p: ProductoLista) => void;
  onDestacar: (p: ProductoLista) => void;
  onEliminar: (p: ProductoLista) => void;
  duplicando: string | null;
  editando?: Record<string, string[]>;
}

function Miniatura({ p, size }: { p: ProductoLista; size: number }) {
  const [fallo, setFallo] = useState(false);
  const src = p.mainImage || p.images[0];
  return (
    <div className="relative shrink-0 overflow-hidden rounded-lg border border-line bg-white" style={{ width: size, height: size }}>
      {src && !fallo ? (
        <Image src={src} alt="" fill sizes={`${size}px`} className="object-contain p-1" onError={() => setFallo(true)} unoptimized={!src.startsWith('/')} />
      ) : (
        <div className="flex h-full items-center justify-center text-subtle">
          <IconoPaquete className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

function Etiquetas({ p, editando }: { p: ProductoLista; editando?: string[] }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      {editando && editando.length > 0 && (
        <span className={adminBadge('brand')} title="Tiene este producto abierto para editarlo ahora mismo">
          <IconoClientes className="h-3 w-3" aria-hidden="true" />
          {editando.join(' y ')} {editando.length === 1 ? 'lo edita' : 'lo editan'}
        </span>
      )}
      {p.productType === 'DIGITAL' && (
        <span className={adminBadge('brand')}>
          <IconoDigital className="h-3 w-3" aria-hidden="true" />Digital
        </span>
      )}
      {p.isFeatured && p.status === 'PUBLISHED' && (
        <span className={adminBadge('brand')}>
          <IconoEstrella lleno className="h-3 w-3" aria-hidden="true" />Destacado
        </span>
      )}
      {p.isFeatured && p.status === 'DRAFT' && (
        <span className="text-xs text-muted" title="Está marcado como destacado, pero la tienda no lo muestra mientras esté en borrador">
          Destacado (no se ve: borrador)
        </span>
      )}
    </span>
  );
}

function BotonEstado({ p, puedeEditar, onEstado, className = '' }: { p: ProductoLista; puedeEditar: boolean; onEstado: (p: ProductoLista) => void; className?: string }) {
  if (!puedeEditar) {
    return <span className={`${adminBadge(TONO_ESTADO[p.status])} ${className}`}>{ETIQUETA_ESTADO[p.status]}</span>;
  }
  return (
    <button
      type="button"
      onClick={() => onEstado(p)}
      className={`${adminBadge(TONO_ESTADO[p.status])} min-h-8 ${className}`}
      title={p.status === 'PUBLISHED' ? 'Pasar a borrador' : 'Activar'}
    >
      {ETIQUETA_ESTADO[p.status]}
    </button>
  );
}

function BotonDestacar({ p, onDestacar, className }: { p: ProductoLista; onDestacar: (p: ProductoLista) => void; className: string }) {
  if (p.status === 'ARCHIVED') return null;
  return (
    <button
      type="button"
      onClick={() => onDestacar(p)}
      aria-pressed={p.isFeatured}
      className={className}
      aria-label={p.isFeatured ? `Quitar ${p.name} de Destacados` : `Destacar ${p.name} en el inicio`}
      title={p.isFeatured ? 'Quitar de Destacados' : 'Destacar en el inicio'}
    >
      <IconoEstrella lleno={p.isFeatured} className={`h-4 w-4 ${p.isFeatured ? 'text-brand-500' : ''}`} aria-hidden="true" />
    </button>
  );
}

function Costo({ p, ivaPercent }: { p: ProductoLista; ivaPercent: number }) {
  if (p.costPerItem === null || !(p.costPerItem > 0)) {
    return <span className="text-xs text-muted">{p.productType === 'DIGITAL' ? '—' : 'Sin costo'}</span>;
  }
  const margen = p.hasVariants ? null : desglosePrecio(p.priceUSD, p.costPerItem, ivaPercent)?.margenPercent ?? null;
  return (
    <span className="block whitespace-nowrap">
      <span className="tabular-nums text-ink">{formatUSD(p.costPerItem)}</span>
      {margen !== null && (
        <span className={`block text-xs tabular-nums ${margen <= 0 ? 'font-semibold text-deal' : 'text-muted'}`}>
          Margen {formatMargen(margen)}
        </span>
      )}
    </span>
  );
}

function Proveedor({ p }: { p: ProductoLista }) {
  if (!p.supplier) return null;
  return (
    <p className="break-words text-xs text-muted" title={p.supplierSyncedAt ? `Su lista lo actualizó el ${new Date(p.supplierSyncedAt).toLocaleDateString('es-VE')}` : undefined}>
      {p.supplier.name}
      {p.supplierSku && <span className="font-mono"> · {p.supplierSku}</span>}
    </p>
  );
}

function navegarEnterVertical(e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>, filaIdx: number, col: string) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const selector = `[data-lote-row="${filaIdx + 1}"][data-lote-col="${col}"]`;
  const siguiente = document.querySelector<HTMLElement>(selector);
  if (siguiente) {
    siguiente.focus();
    if (siguiente instanceof HTMLInputElement) siguiente.select();
  }
}

function InputLote({
  valor,
  unidad,
  sucio,
  error,
  filaIdx,
  col,
  etiqueta,
  decimal = true,
  placeholder = '',
  onChange,
}: {
  valor: string;
  unidad?: string;
  sucio: boolean;
  error?: boolean;
  filaIdx: number;
  col: string;
  etiqueta: string;
  decimal?: boolean;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="relative flex min-w-0 items-center">
      <input
        type="text"
        aria-label={etiqueta}
        data-lote-row={filaIdx}
        data-lote-col={col}
        inputMode={decimal ? 'decimal' : 'numeric'}
        value={valor}
        placeholder={placeholder}
        onKeyDown={(e) => navegarEnterVertical(e, filaIdx, col)}
        onChange={(e) => onChange(decimal ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value.replace(/\D/g, ''))}
        className={`h-11 w-full min-w-20 rounded-lg border px-2.5 ${unidad ? 'pr-8' : ''} text-sm tabular-nums transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${
          error
            ? 'border-deal bg-deal-bg text-deal'
            : sucio
              ? 'border-brand-500 bg-brand-50/70 font-semibold text-ink'
              : 'border-line bg-white text-ink'
        }`}
      />
      {unidad && (
        <span className="pointer-events-none absolute right-2.5 text-xs font-medium text-muted" aria-hidden="true">
          {unidad}
        </span>
      )}
    </div>
  );
}

export default function ListaProductos(props: Props) {
  const {
    productos, categorias, marcas, seleccion, onSeleccionar, onSeleccionarTodos, tasaVES, ivaPercent,
    verCosto, stockBajo, modoLote, presetLote, borradoresLote, conflictosLote, onCambioLote,
    onStockDirectoActualizado, onPrecioDirectoActualizado, onVer, onDuplicar, onEstado, onDestacar, onEliminar,
    duplicando, editando,
  } = props;
  const [abierto, setAbierto] = useState<string | null>(null);
  const todos = productos.length > 0 && productos.every((p) => seleccion.has(p.id));
  const algunos = !todos && productos.some((p) => seleccion.has(p.id));

  const leerLotePrecio = (p: ProductoLista) => borradoresLote[p.id]?.priceUSD ?? String(p.priceUSD).replace('.', ',');
  const leerLoteCosto = (p: ProductoLista) => borradoresLote[p.id]?.costPerItem ?? (p.costPerItem !== null ? String(p.costPerItem).replace('.', ',') : '');
  const leerLoteStock = (p: ProductoLista) => borradoresLote[p.id]?.stockExacto ?? String(p.stock);
  const leerLotePeso = (p: ProductoLista) => borradoresLote[p.id]?.weightKg ?? (p.weightKg && p.weightKg > 0 ? String(p.weightKg).replace('.', ',') : '');
  const leerLoteMedidas = (p: ProductoLista) => {
    const dims = parseDimensionesCaja(p.dimensions);
    const b = borradoresLote[p.id];
    return {
      length: b?.length ?? (dims ? String(dims.length).replace('.', ',') : ''),
      width: b?.width ?? (dims ? String(dims.width).replace('.', ',') : ''),
      height: b?.height ?? (dims ? String(dims.height).replace('.', ',') : ''),
    };
  };
  const leerLoteMarca = (p: ProductoLista) => borradoresLote[p.id]?.brandName ?? (p.brandName ?? '');
  const leerLoteCat = (p: ProductoLista) => borradoresLote[p.id]?.categoryId ?? (p.category?.id ?? '');

  const margenEnVivoLote = (p: ProductoLista): number | null => {
    if (p.productType === 'DIGITAL') return null;
    const precio = Number.parseFloat(leerLotePrecio(p).replace(',', '.'));
    const costoTxt = leerLoteCosto(p).trim();
    const costo = costoTxt ? Number.parseFloat(costoTxt.replace(',', '.')) : null;
    if (!Number.isFinite(precio) || precio <= 0 || !costo || !(costo > 0)) return null;
    return desglosePrecio(precio, costo, ivaPercent)?.margenPercent ?? null;
  };

  return (
    <>
      {modoLote && (
        <datalist id="marcas-lote">
          {marcas.map((m) => <option key={m} value={m} />)}
        </datalist>
      )}

      {/* Teléfono y tableta (< lg): tarjetas */}
      <ul className="space-y-2 lg:hidden">
        {verCosto && !modoLote && (
          <li className="flex items-center gap-2 px-1">
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink-soft">
              <input type="checkbox" className="h-5 w-5" checked={todos} ref={(el) => { if (el) el.indeterminate = algunos; }} onChange={onSeleccionarTodos} />
              Seleccionar {productos.length === 1 ? 'el producto' : `los ${productos.length}`}
            </label>
          </li>
        )}

        {productos.map((p, idx) => {
          const b = borradoresLote[p.id];
          const conflicto = conflictosLote[p.id];
          const sucio = Boolean(b && Object.keys(b).length > 0);
          const medidas = leerLoteMedidas(p);
          const margenLote = modoLote && presetLote === 'precios' ? margenEnVivoLote(p) : null;

          return (
            <li
              key={p.id}
              className={`rounded-2xl border bg-white p-3 transition-colors ${
                conflicto ? 'border-deal bg-deal-bg/20' : seleccion.has(p.id) || sucio ? 'border-brand-500 bg-brand-50/20' : 'border-line'
              }`}
            >
              <div className="flex gap-3">
                {verCosto && !modoLote && (
                  <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={seleccion.has(p.id)} onChange={() => onSeleccionar(p.id)} aria-label={`Seleccionar ${p.name}`} />
                )}
                <Miniatura p={p} size={56} />
                <div className="min-w-0 flex-1 space-y-1">
                  <Link href={`/admin/products/${p.id}`} className="line-clamp-2 text-sm font-semibold text-ink hover:text-brand-600">{p.name}</Link>
                  <p className="truncate font-mono text-xs text-muted">{p.sku}{p.category ? ` · ${p.category.name}` : ''}</p>
                  <Proveedor p={p} />
                  <Etiquetas p={p} editando={editando?.[p.id]} />
                </div>
              </div>

              {conflicto && (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-deal/30 bg-deal-bg px-2.5 py-2 text-xs font-semibold text-deal" role="alert">
                  <IconoAdvertencia className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{conflicto.motivo}</span>
                </p>
              )}

              {modoLote ? (
                <div className="mt-3 space-y-2 border-t border-line pt-3">
                  {presetLote === 'precios' && (
                    p.productType === 'DIGITAL' ? (
                      <p className="text-xs text-muted">Digital: precios y montos se editan dentro de la ficha.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="mb-1 block text-xs font-medium text-muted">Precio ($)</span>
                          <InputLote
                            valor={leerLotePrecio(p)}
                            unidad="$"
                            sucio={b?.priceUSD !== undefined}
                            filaIdx={idx}
                            col="priceUSD"
                            etiqueta={`Precio de ${p.name}`}
                            onChange={(v) => onCambioLote(p.id, 'priceUSD', v)}
                          />
                        </div>
                        <div>
                          <span className="mb-1 block text-xs font-medium text-muted">Stock (u.)</span>
                          <InputLote
                            valor={leerLoteStock(p)}
                            unidad="u."
                            sucio={b?.stockExacto !== undefined}
                            filaIdx={idx}
                            col="stockExacto"
                            decimal={false}
                            etiqueta={`Stock de ${p.name}`}
                            onChange={(v) => onCambioLote(p.id, 'stockExacto', v)}
                          />
                        </div>
                        <div>
                          <span className="mb-1 block text-xs font-medium text-muted">Costo ($)</span>
                          <InputLote
                            valor={leerLoteCosto(p)}
                            unidad="$"
                            sucio={b?.costPerItem !== undefined}
                            filaIdx={idx}
                            col="costPerItem"
                            placeholder="0,00"
                            etiqueta={`Costo de ${p.name}`}
                            onChange={(v) => onCambioLote(p.id, 'costPerItem', v)}
                          />
                        </div>
                        <div className="flex flex-col justify-end pb-2">
                          <span className="text-xs text-muted">Margen en vivo</span>
                          <span className={`text-sm font-bold tabular-nums ${margenLote === null ? 'text-muted' : margenLote <= 0 ? 'text-deal' : 'text-success-strong'}`}>
                            {margenLote === null ? '—' : formatMargen(margenLote)}
                          </span>
                        </div>
                      </div>
                    )
                  )}

                  {presetLote === 'medidas' && (
                    p.productType === 'DIGITAL' ? (
                      <p className="text-xs text-muted">Digital: no lleva envío ni medidas.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="mb-1 block text-xs font-medium text-muted">Peso (kg)</span>
                          <InputLote
                            valor={leerLotePeso(p)}
                            unidad="kg"
                            sucio={b?.weightKg !== undefined}
                            filaIdx={idx}
                            col="weightKg"
                            etiqueta={`Peso de ${p.name}`}
                            onChange={(v) => onCambioLote(p.id, 'weightKg', v)}
                          />
                        </div>
                        <div>
                          <span className="mb-1 block text-xs font-medium text-muted">Largo (cm)</span>
                          <InputLote
                            valor={medidas.length}
                            unidad="cm"
                            sucio={b?.length !== undefined}
                            filaIdx={idx}
                            col="length"
                            etiqueta={`Largo de ${p.name}`}
                            onChange={(v) => onCambioLote(p.id, 'length', v)}
                          />
                        </div>
                        <div>
                          <span className="mb-1 block text-xs font-medium text-muted">Ancho (cm)</span>
                          <InputLote
                            valor={medidas.width}
                            unidad="cm"
                            sucio={b?.width !== undefined}
                            filaIdx={idx}
                            col="width"
                            etiqueta={`Ancho de ${p.name}`}
                            onChange={(v) => onCambioLote(p.id, 'width', v)}
                          />
                        </div>
                        <div>
                          <span className="mb-1 block text-xs font-medium text-muted">Alto (cm)</span>
                          <InputLote
                            valor={medidas.height}
                            unidad="cm"
                            sucio={b?.height !== undefined}
                            filaIdx={idx}
                            col="height"
                            etiqueta={`Alto de ${p.name}`}
                            onChange={(v) => onCambioLote(p.id, 'height', v)}
                          />
                        </div>
                      </div>
                    )
                  )}

                  {presetLote === 'marca' && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <span className="mb-1 block text-xs font-medium text-muted">Marca</span>
                        <input
                          type="text"
                          list="marcas-lote"
                          aria-label={`Marca de ${p.name}`}
                          value={leerLoteMarca(p)}
                          onChange={(e) => onCambioLote(p.id, 'brandName', e.target.value)}
                          placeholder="Ej: Sony"
                          className={`h-11 w-full rounded-lg border px-2.5 text-sm ${b?.brandName !== undefined ? 'border-brand-500 bg-brand-50/70 font-semibold' : 'border-line bg-white'}`}
                        />
                      </div>
                      <div>
                        <span className="mb-1 block text-xs font-medium text-muted">Categoría</span>
                        <select
                          aria-label={`Categoría de ${p.name}`}
                          value={leerLoteCat(p)}
                          onChange={(e) => onCambioLote(p.id, 'categoryId', e.target.value)}
                          className={`h-11 w-full rounded-lg border px-2.5 text-sm ${b?.categoryId !== undefined ? 'border-brand-500 bg-brand-50/70 font-semibold' : 'border-line bg-white'}`}
                        >
                          {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                    <CeldaPrecioDirecto
                      p={p}
                      tasaVES={tasaVES}
                      ivaPercent={ivaPercent}
                      puedeEditar={verCosto}
                      onActualizado={onPrecioDirectoActualizado}
                    />
                    <CeldaStockDirecto
                      p={p}
                      stockBajo={stockBajo}
                      puedeEditar={verCosto}
                      onActualizado={onStockDirectoActualizado}
                    />
                    <BotonEstado p={p} puedeEditar={verCosto} onEstado={onEstado} />
                  </div>
                  {verCosto && p.productType !== 'DIGITAL' && (
                    <div className="mt-1 text-xs text-muted">Costo: <Costo p={p} ivaPercent={ivaPercent} /></div>
                  )}
                  <div className="mt-2 flex gap-2 border-t border-line pt-2">
                    {verCosto && (
                      <Link href={`/admin/products/${p.id}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg text-sm font-semibold text-brand-600 hover:bg-brand-50">
                        <IconoEditar className="h-4 w-4" aria-hidden="true" /> Editar
                      </Link>
                    )}
                    <button type="button" onClick={() => onVer(p)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg text-sm font-semibold text-ink-soft hover:bg-surface">
                      <IconoVer className="h-4 w-4" aria-hidden="true" /> Ver
                    </button>
                    {verCosto && (
                      <button
                        type="button"
                        onClick={() => setAbierto(abierto === p.id ? null : p.id)}
                        aria-expanded={abierto === p.id}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg text-sm font-semibold text-ink-soft hover:bg-surface"
                      >
                        <IconoMasOpciones className="h-4 w-4" aria-hidden="true" /> Más
                      </button>
                    )}
                  </div>
                  {verCosto && abierto === p.id && (
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => onDuplicar(p)} disabled={duplicando === p.id} className="min-h-11 rounded-lg border border-line text-sm text-ink hover:bg-surface">
                        {duplicando === p.id ? 'Duplicando…' : 'Duplicar'}
                      </button>
                      <button type="button" onClick={() => onEstado(p)} className="min-h-11 rounded-lg border border-line text-sm text-ink hover:bg-surface">
                        {p.status === 'PUBLISHED' ? 'Desactivar' : 'Activar'}
                      </button>
                      {p.status !== 'ARCHIVED' && (
                        <button
                          type="button"
                          onClick={() => onDestacar(p)}
                          aria-pressed={p.isFeatured}
                          className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-line text-sm text-ink hover:bg-surface"
                        >
                          <IconoEstrella lleno={p.isFeatured} className={`h-4 w-4 ${p.isFeatured ? 'text-brand-500' : ''}`} aria-hidden="true" />
                          {p.isFeatured ? 'Quitar destacado' : 'Destacar'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEliminar(p)}
                        className={`min-h-11 rounded-lg border border-deal/30 text-sm text-deal hover:bg-deal-bg ${p.status === 'ARCHIVED' ? 'col-span-2' : ''}`}
                      >
                        A la papelera
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>

      {/* Escritorio (>= lg): tabla homologada Kit 2.0 */}
      <div className={`hidden lg:block ${adminTableWrap}`}>
        <table className={adminTable}>
          <thead>
            <tr>
              {!modoLote && verCosto && (
                <th className={`${adminTh} w-12`}>
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={todos}
                    ref={(el) => { if (el) el.indeterminate = algunos; }}
                    onChange={onSeleccionarTodos}
                    aria-label="Seleccionar todos los productos de la lista"
                  />
                </th>
              )}
              <th className={adminTh}>Producto</th>
              {modoLote ? (
                presetLote === 'precios' ? (
                  <>
                    <th className={adminTh}>Precio ($)</th>
                    <th className={adminTh}>Costo ($)</th>
                    <th className={adminTh}>Margen</th>
                    <th className={adminTh}>Stock (u.)</th>
                  </>
                ) : presetLote === 'medidas' ? (
                  <>
                    <th className={adminTh}>Peso (kg)</th>
                    <th className={adminTh}>Largo (cm)</th>
                    <th className={adminTh}>Ancho (cm)</th>
                    <th className={adminTh}>Alto (cm)</th>
                  </>
                ) : (
                  <>
                    <th className={adminTh}>Marca</th>
                    <th className={adminTh}>Categoría</th>
                  </>
                )
              ) : (
                <>
                  <th className={`${adminTh} hidden 2xl:table-cell`}>Categoría</th>
                  <th className={adminTh}>Precio</th>
                  {verCosto && <th className={`${adminTh} hidden xl:table-cell`}>Costo</th>}
                  <th className={adminTh}>Stock</th>
                  <th className={`${adminTh} hidden xl:table-cell`}>Estado</th>
                  <th className={`${adminTh} px-2! xl:px-4! text-right`}>Acciones</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {productos.map((p, idx) => {
              const b = borradoresLote[p.id];
              const conflicto = conflictosLote[p.id];
              const sucio = Boolean(b && Object.keys(b).length > 0);
              const medidas = leerLoteMedidas(p);
              const margenLote = modoLote && presetLote === 'precios' ? margenEnVivoLote(p) : null;

              return (
                <tr
                  key={p.id}
                  className={
                    conflicto
                      ? 'bg-deal-bg/40'
                      : seleccion.has(p.id) || sucio
                        ? 'bg-brand-50/70'
                        : adminRowZebra
                  }
                >
                  {!modoLote && verCosto && (
                    <td className={adminTd}>
                      <input type="checkbox" className="h-4 w-4" checked={seleccion.has(p.id)} onChange={() => onSeleccionar(p.id)} aria-label={`Seleccionar ${p.name}`} />
                    </td>
                  )}
                  <td className={adminTd}>
                    <div className="flex items-center gap-3">
                      <Miniatura p={p} size={44} />
                      <div className="min-w-0">
                        <Link href={`/admin/products/${p.id}`} className="line-clamp-2 max-w-80 font-medium text-ink hover:text-brand-600" title={p.name}>
                          {p.name}
                        </Link>
                        <p className="font-mono text-xs text-muted">
                          {p.sku}
                          {!modoLote && p.category && <span className="font-sans 2xl:hidden"> · {p.category.name}</span>}
                          {!modoLote && p.brandName && <span className="font-sans"> · {p.brandName}</span>}
                        </p>
                        <Proveedor p={p} />
                        <Etiquetas p={p} editando={editando?.[p.id]} />
                        {!modoLote && <BotonEstado p={p} puedeEditar={verCosto} onEstado={onEstado} className="mt-1 xl:hidden" />}
                        {conflicto && (
                          <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-deal" role="alert">
                            <IconoAdvertencia className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {conflicto.motivo}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  {modoLote ? (
                    presetLote === 'precios' ? (
                      p.productType === 'DIGITAL' ? (
                        <td colSpan={4} className={`${adminTd} text-xs text-muted`}>
                          Producto digital: edita montos y precios dentro de su ficha.
                        </td>
                      ) : (
                        <>
                          <td className={adminTd}>
                            <InputLote
                              valor={leerLotePrecio(p)}
                              unidad="$"
                              sucio={b?.priceUSD !== undefined}
                              error={Boolean(conflicto)}
                              filaIdx={idx}
                              col="priceUSD"
                              etiqueta={`Precio USD de ${p.name}`}
                              onChange={(v) => onCambioLote(p.id, 'priceUSD', v)}
                            />
                          </td>
                          <td className={adminTd}>
                            <InputLote
                              valor={leerLoteCosto(p)}
                              unidad="$"
                              sucio={b?.costPerItem !== undefined}
                              filaIdx={idx}
                              col="costPerItem"
                              placeholder="0,00"
                              etiqueta={`Costo USD de ${p.name}`}
                              onChange={(v) => onCambioLote(p.id, 'costPerItem', v)}
                            />
                          </td>
                          <td className={`${adminTd} whitespace-nowrap tabular-nums`}>
                            {margenLote === null ? (
                              <span className="text-xs text-muted">—</span>
                            ) : (
                              <span className={`font-bold ${margenLote <= 0 ? 'text-deal' : 'text-success-strong'}`}>
                                {formatMargen(margenLote)}
                              </span>
                            )}
                          </td>
                          <td className={adminTd}>
                            <InputLote
                              valor={leerLoteStock(p)}
                              unidad="u."
                              sucio={b?.stockExacto !== undefined}
                              error={Boolean(conflicto)}
                              filaIdx={idx}
                              col="stockExacto"
                              decimal={false}
                              etiqueta={`Stock de ${p.name}`}
                              onChange={(v) => onCambioLote(p.id, 'stockExacto', v)}
                            />
                          </td>
                        </>
                      )
                    ) : presetLote === 'medidas' ? (
                      p.productType === 'DIGITAL' ? (
                        <td colSpan={4} className={`${adminTd} text-xs text-muted`}>
                          Producto digital: no requiere peso ni medidas de envío.
                        </td>
                      ) : (
                        <>
                          <td className={adminTd}>
                            <InputLote
                              valor={leerLotePeso(p)}
                              unidad="kg"
                              sucio={b?.weightKg !== undefined}
                              filaIdx={idx}
                              col="weightKg"
                              etiqueta={`Peso en kg de ${p.name}`}
                              onChange={(v) => onCambioLote(p.id, 'weightKg', v)}
                            />
                          </td>
                          <td className={adminTd}>
                            <InputLote
                              valor={medidas.length}
                              unidad="cm"
                              sucio={b?.length !== undefined}
                              filaIdx={idx}
                              col="length"
                              etiqueta={`Largo en cm de ${p.name}`}
                              onChange={(v) => onCambioLote(p.id, 'length', v)}
                            />
                          </td>
                          <td className={adminTd}>
                            <InputLote
                              valor={medidas.width}
                              unidad="cm"
                              sucio={b?.width !== undefined}
                              filaIdx={idx}
                              col="width"
                              etiqueta={`Ancho en cm de ${p.name}`}
                              onChange={(v) => onCambioLote(p.id, 'width', v)}
                            />
                          </td>
                          <td className={adminTd}>
                            <InputLote
                              valor={medidas.height}
                              unidad="cm"
                              sucio={b?.height !== undefined}
                              filaIdx={idx}
                              col="height"
                              etiqueta={`Alto en cm de ${p.name}`}
                              onChange={(v) => onCambioLote(p.id, 'height', v)}
                            />
                          </td>
                        </>
                      )
                    ) : (
                      <>
                        <td className={adminTd}>
                          <input
                            type="text"
                            list="marcas-lote"
                            aria-label={`Marca de ${p.name}`}
                            data-lote-row={idx}
                            data-lote-col="brandName"
                            value={leerLoteMarca(p)}
                            onKeyDown={(e) => navegarEnterVertical(e, idx, 'brandName')}
                            onChange={(e) => onCambioLote(p.id, 'brandName', e.target.value)}
                            placeholder="Sin marca"
                            className={`h-11 w-full min-w-36 rounded-lg border px-2.5 text-sm ${
                              b?.brandName !== undefined ? 'border-brand-500 bg-brand-50/70 font-semibold' : 'border-line bg-white'
                            }`}
                          />
                        </td>
                        <td className={adminTd}>
                          <select
                            aria-label={`Categoría de ${p.name}`}
                            data-lote-row={idx}
                            data-lote-col="categoryId"
                            value={leerLoteCat(p)}
                            onKeyDown={(e) => navegarEnterVertical(e, idx, 'categoryId')}
                            onChange={(e) => onCambioLote(p.id, 'categoryId', e.target.value)}
                            className={`h-11 w-full min-w-44 rounded-lg border px-2.5 text-sm ${
                              b?.categoryId !== undefined ? 'border-brand-500 bg-brand-50/70 font-semibold' : 'border-line bg-white'
                            }`}
                          >
                            {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </td>
                      </>
                    )
                  ) : (
                    <>
                      <td className={`${adminTd} hidden text-ink-soft 2xl:table-cell`}>{p.category?.name ?? '—'}</td>
                      <td className={adminTd}>
                        <CeldaPrecioDirecto
                          p={p}
                          tasaVES={tasaVES}
                          ivaPercent={ivaPercent}
                          puedeEditar={verCosto}
                          onActualizado={onPrecioDirectoActualizado}
                        />
                        {verCosto && p.productType !== 'DIGITAL' && (
                          <span className="mt-1 block text-xs text-muted xl:hidden">
                            Costo <Costo p={p} ivaPercent={ivaPercent} />
                          </span>
                        )}
                      </td>
                      {verCosto && (
                        <td className={`${adminTd} hidden xl:table-cell`}>
                          <Costo p={p} ivaPercent={ivaPercent} />
                        </td>
                      )}
                      <td className={adminTd}>
                        <CeldaStockDirecto
                          p={p}
                          stockBajo={stockBajo}
                          puedeEditar={verCosto}
                          onActualizado={onStockDirectoActualizado}
                        />
                      </td>
                      <td className={`${adminTd} hidden xl:table-cell`}>
                        <BotonEstado p={p} puedeEditar={verCosto} onEstado={onEstado} />
                      </td>
                      <td className={`${adminTd} px-2! xl:px-4!`}>
                        <div className="flex justify-end gap-0.5 xl:gap-1">
                          {verCosto && p.status === 'ARCHIVED' && <span className="h-9 w-9 xl:h-11 xl:w-11" aria-hidden="true" />}
                          {verCosto && <BotonDestacar p={p} onDestacar={onDestacar} className={`${adminIconButton} h-9 w-9 xl:h-11 xl:w-11`} />}
                          <button
                            type="button"
                            onClick={() => onVer(p)}
                            className={`${adminIconButton} h-9 w-9 xl:h-11 xl:w-11`}
                            aria-label={`Vista rápida de ${p.name}`}
                            title="Vista rápida"
                          >
                            <IconoVer className="h-4 w-4" aria-hidden="true" />
                          </button>
                          {verCosto && (
                            <>
                              <Link href={`/admin/products/${p.id}`} className={`${adminIconButton} h-9 w-9 xl:h-11 xl:w-11`} aria-label={`Editar ${p.name}`} title="Editar">
                                <IconoEditar className="h-4 w-4" aria-hidden="true" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => onDuplicar(p)}
                                disabled={duplicando === p.id}
                                className={`${adminIconButton} h-9 w-9 xl:h-11 xl:w-11`}
                                aria-label={`Duplicar ${p.name}`}
                                title="Duplicar"
                              >
                                <IconoCopiar className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onEliminar(p)}
                                className={`${adminIconButton} h-9 w-9 xl:h-11 xl:w-11 hover:text-deal`}
                                aria-label={`Mover ${p.name} a la papelera`}
                                title="Mover a la papelera"
                              >
                                <IconoEliminar className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
