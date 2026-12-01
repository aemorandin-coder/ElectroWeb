'use client';

import { useId, useState } from 'react';
import ModalDialog from '@/components/ui/ModalDialog';
import { adminModalBody, adminModalFooter, adminModalHeader, adminModalTitle, adminNotice, adminPrimaryButton, adminSecondaryButton } from '@/lib/admin-ui';

export type Eleccion = 'mio' | 'suyo';

export interface ConflictoCampo {
  campo: string;
  base: unknown;
  mio: unknown;
  suyo: unknown;
}

export function valorEnTexto(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '(vacío)';
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (Array.isArray(valor)) return `${valor.length} ${valor.length === 1 ? 'elemento' : 'elementos'}`;
  if (typeof valor === 'object') return `${Object.keys(valor as object).length} datos`;
  const texto = String(valor);
  return texto.length > 120 ? `${texto.slice(0, 117)}…` : texto;
}

interface Props {
  quien: string;
  conflictos: ConflictoCampo[];
  etiquetas: Record<string, string>;
  formatear?: (campo: string, valor: unknown) => string;
  guardando?: boolean;
  onGuardar: (elecciones: Record<string, Eleccion>) => void;
  onCancelar: () => void;
}

/**
 * G-78: no preselecciona 'mio' automáticamente: exige elegir explícitamente cada campo en conflicto antes de guardar.
 */
export default function DialogoConflicto({ quien, conflictos, etiquetas, formatear, guardando, onGuardar, onCancelar }: Props) {
  const id = useId();
  const [elecciones, setElecciones] = useState<Partial<Record<string, Eleccion>>>({});
  const mostrar = (campo: string, valor: unknown) => (formatear ? formatear(campo, valor) : valorEnTexto(valor));
  const pendientes = conflictos.filter((c) => !elecciones[c.campo]).length;
  const listo = pendientes === 0;

  return (
    <ModalDialog open onClose={onCancelar} ariaLabelledBy={`${id}-titulo`} size="lg">
      <div className={adminModalHeader}>
        <div className="min-w-0">
          <h2 id={`${id}-titulo`} className={adminModalTitle}>{quien} y tú cambiaron lo mismo</h2>
          <p className="mt-1 text-xs text-muted">
            Lo demás que cambió cada uno ya se combinó. Elige qué valor queda en {conflictos.length === 1 ? 'este campo' : 'cada campo'}.
          </p>
        </div>
      </div>

      <div className={`${adminModalBody} space-y-4`}>
        {pendientes > 0 && (
          <p className={`${adminNotice('warning')} text-xs font-semibold`}>
            Elige una opción en {pendientes === 1 ? 'el campo restante' : `los ${pendientes} campos restantes`} para continuar.
          </p>
        )}

        <ul className="space-y-4">
          {conflictos.map((c) => (
            <li key={c.campo}>
              <fieldset>
                <legend className="text-sm font-semibold text-ink">{etiquetas[c.campo] ?? c.campo}</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {([['mio', 'Tu cambio', c.mio], ['suyo', `Lo de ${quien}`, c.suyo]] as const).map(([valor, titulo, contenido]) => (
                    <label
                      key={valor}
                      className={`flex min-h-12 cursor-pointer items-start gap-2 rounded-xl border-2 p-3 text-sm transition-colors ${
                        elecciones[c.campo] === valor ? 'border-brand-500 bg-brand-50' : 'border-line bg-white hover:border-brand-200'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`${id}-${c.campo}`}
                        checked={elecciones[c.campo] === valor}
                        onChange={() => setElecciones((previas) => ({ ...previas, [c.campo]: valor }))}
                        className="mt-1"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-muted">{titulo}</span>
                        <span className="block font-medium text-ink [overflow-wrap:anywhere]">{mostrar(c.campo, contenido)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </li>
          ))}
        </ul>
      </div>

      <div className={adminModalFooter}>
        <button type="button" onClick={onCancelar} disabled={guardando} className={adminSecondaryButton}>Cancelar y revisar</button>
        <button
          type="button"
          onClick={() => onGuardar(elecciones as Record<string, Eleccion>)}
          disabled={guardando || !listo}
          className={adminPrimaryButton}
        >
          {guardando ? 'Guardando…' : 'Guardar combinado'}
        </button>
      </div>
    </ModalDialog>
  );
}
