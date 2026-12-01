# Auditoría y Plan de Mejora — Admin Panel → Catálogo → Productos

* **Author:** Andrés y Luis (ElectroShopVe)
* **Date:** 2026-11-30

## Reviewer Status

| Reviewer | Lens | Status |
| --- | --- | --- |
| `egm-design` | Arquitectura, concurrencia, economía de consultas y riesgos | `completed` |
| `egm-codebase-details` | Bugs exactos en código, observabilidad y reutilización | `completed` |
| `egm-zoom-out` | Simplicidad, minimalismo y recorte (YAGNI) | `completed` |
| `egm-comprehension` | Lector nuevo / `herramientas-claras` (360 px y escritorio) | `completed` |
| `egm-implementation-readiness` | Decisiones abiertas, datos legacy, contratos API y QA | `completed` |
| `egm-structural` | Estructura, layout, responsive y estándar G-70/G-73/G-74 | `completed` |
| `egm-inventive-catalyst` | Eliminación de contradicciones (TRIZ) y Resultado Final Ideal | `completed` |

---

## Overview

Este documento consolida la auditoría técnica, estructural y de experiencia de uso de toda la sección **Admin Panel → Catálogo → Productos** (`app/admin/(dashboard)/products/*`, `lib/admin/productos-lista.ts` y endpoints de productos/SADES/proveedores) realizada por 7 evaluadores independientes con contexto limpio.

**Contexto operativo real:** la sección la operan únicamente **Luis y Andrés** (2 administradores con acceso completo, a veces en paralelo desde computadora o teléfono) mientras la tienda pública recibe compras y reservas de pagos manuales en vivo.

**Diagnóstico de fondo:** la sección se percibe incompleta y pesada no por falta de funciones, sino por tres problemas acumulados entre rondas históricas (C-51 a C-246):
1. **Stock en la primera pantalla oculto y roto bajo concurrencia:** existe solo detrás del modo global `"Edición rápida"`, cuya API (`POST /api/products/bulk/update`) pisa ventas online y cambios del otro administrador sin control de versión, sin eventos en tiempo real y sin bitácora de stock.
2. **Editor detallado hostil para cambios puntuales:** `/admin/products/[id]` reutiliza el wizard lineal de creación (`ProductWizard.tsx`, 759 líneas), envía los ~35 campos completos en cada `PATCH` y dispara validaciones cruzadas (peso, 3 medidas y fotos) que bloquean guardar un cambio simple de precio o stock en productos existentes o borradores.
3. **Seis vías fragmentadas con reglas, visuales y garantías distintas:** lista, edición rápida, edición masiva, wizard, Excel de proveedor, Importar `.json`, SADES y papelera aplican reglas incompatibles entre sí, incumplen estándares recientes del panel (G-70, G-73, G-74, `PLAN.md` §1.5–§1.10 y `herramientas-claras`) y acumulan fallos en móvil (360 px).

---

## Analysis

### 1. Hallazgos consolidados por severidad

#### 🔴 Blockers (bloqueos diarios, corrupción de datos y fallos críticos)

##### B-1. Edición de stock en la primera pantalla: oculta en UI e insegura ante ventas online y ediciones simultáneas
* **Evidencia en código:** `app/admin/(dashboard)/products/page.tsx:160-162, 262-279, 415-435, 482`, `ListaProductos.tsx:129-147, 253-255`, `app/api/products/bulk/update/route.ts:14-17, 35-101, 155-189`, `lib/admin/productos-lista.ts:124, 148-164`, `lib/reservas.ts:12-43`, `app/api/orders/route.ts:251, 896-913, 1050`.
* **Qué está mal:**
  1. **Sin acceso directo en la fila:** la celda `Stock` es texto muerto (`<span>`), a diferencia de `components/admin/dashboard/StockRapido.tsx`. Para ajustar 1 unidad hay que activar el modo global `"Edición rápida"`, bajar, editar y volver arriba al botón `"Guardar"`.
  2. **Sobrescritura silenciosa de ventas y cambios del compañero:** `POST /api/products/bulk/update` (Modos 1 y 2) escribe `stock` absoluto sin `baseUpdatedAt` ni `expectedStock`. Si Luis ve `10`, suma 2 unidades físicas y escribe `12` mientras se vendieron 3 online (stock real `7`), el guardado fija `12` y resucita las 3 unidades vendidas (sobreventa). Además, `filaParaPanel` (`lib/admin/productos-lista.ts:148-164`) descarta el `updatedAt` que Prisma ya consultó en la línea `124`.
  3. **Lista sorda a ventas online y conflictos con refetch:** `products/page.tsx:262-279` escucha `admin:presencia` y `admin:recurso_cambiado`, pero **ignora `inventory:stock_changed`**. Cuando llega `admin:recurso_cambiado`, recarga la página a los 800 ms sin reconciliar `cambios` locales; si un producto modificado sale del filtro o el operador cambia de página, su ID sigue oculto en `cambios` y se envía al pulsar Guardar.
  4. **Sin tiempo real ni bitácora de stock:** `bulk/update` nunca llama a `publicarStock()` (la tienda pública queda desactualizada) ni a `publicarRecursoCambiado()` (el otro admin no recibe aviso), y nunca registra cambios de stock (`PRODUCT_STOCK_CHANGED` existe en `lib/audit-labels.ts:24`, pero ninguna ruta lo emite).
  5. **Stock apartado (`StockReservation`) invisible:** pagos manuales pendientes apartan unidades sin descontar `product.stock`. Ninguna pantalla ni API de Productos consulta `StockReservation`; un ajuste puede bajar `stock` por debajo de lo apartado y hacer fallar la confirmación del pedido en `/admin/orders`.
  6. **Corrupción de digitales y validación floja en `bulk/update`:** `soloFisicos = field === 'price'` (`route.ts:171`) permite sobrescribir `stock` de productos `DIGITAL` (y Modo 1 tampoco lo bloquea); Modo 2 usa `parseInt(value)` sin tope `<= 1_000_000` ni rechazo de `"10abc"`.

##### B-2. Causa raíz del Dolor #2: `ProductWizard` bloquea ediciones puntuales, pisa datos legacy y dispara falsos conflictos 409
* **Evidencia en código:** `ProductWizard.tsx:76-152, 178, 213-219, 254, 303-343, 422-452, 560-561, 586-646, 731`, `wizard/types.ts:226-248, 299-307`, `StepPublish.tsx:34-54, 135-148`, `app/api/products/[id]/route.ts:116-139, 171, 192-196, 201-211, 259, 308, 328, 333, 349`, `DialogoConflicto.tsx:44`.
* **Qué está mal:**
  1. **Acoplamiento de paso entero (`pasosTocados`):** `Step2Prices` junta proveedor, costo, precio, tachado, stock, peso y 3 dimensiones en `step === 1`. Tocar solo `priceUSD` o `stock` marca todo el paso 1 y dispara `validatePhysicalStep2`, bloqueando el guardado si al producto existente le faltan `weightKg` o cualquiera de las 3 medidas.
  2. **`validatePublish` bloquea siempre:** `ProductWizard.tsx:440` exige ≥ 1 foto (≥ 3 en usados) en **todo** guardado, incluso en edición puntual de un producto "Sin foto" y al pulsar `"Guardar como borrador"`. Además, subir o quitar una foto en `ImagePanel` (`L731`) llama a `merge({ images })` y marca como tocado el paso visible en ese momento.
  3. **Payload completo de ~35 campos + daños colaterales:** aunque `PATCH /api/products/[id]` ya soporta actualizaciones parciales, `construirPayload` reenvía todos los campos: destruye `specs.__fichaWeb` (`lib/product-specs.ts:52`), no permite borrar `dimensions` (se omite si quedan vacías), convierte `weightKg: ""` en `0`, falla con condición usada legacy incompleta (`lib/product-condition.ts:107-110`) y produce falsos cambios por formato punto vs. coma (`"49.9"` vs `"49,90"`).
  4. **Falsos 409 bajo ventas online con atribución mentirosa:** las ventas online actualizan `Product.updatedAt` sin escribir en `AuditLog` de producto. Al guardar el editor, el servidor responde `409` y `respuestaDeConflicto` (`route.ts:132`) atribuye el cambio al último admin histórico en `AuditLog`; además `DialogoConflicto.tsx:44` preselecciona `'mio'` por defecto, induciendo a pisar la venta.
  5. **Fallos de integridad en `PATCH /api/products/[id]`:** `images: []` deja `mainImage` huérfana (rompiendo el filtro `"Sin foto"`); `Number(null)` y `Number("")` pasan como `stock = 0`; `priceUSD` acepta `0` y no usa `montoDecimal()`; `costPerItem`/`weightKg`/`shippingCost` usan `parseFloat` crudo (acepta negativos y lanza `500` con `NaN`); no valida `compareAtPriceUSD > priceUSD`; y acepta cambiar `productType` sin limpiar variantes/campos incompatibles.
  6. **Doble shell y cabecera sticky tapada (`ProductWizard.tsx:583-643`):** monta un contenedor `min-h-dvh` con `max-w-[1300px] mx-auto` (viola `PLAN.md §1.5`) y barra `sticky top-0 z-[var(--z-sticky)]` (`z=30`) debajo del header de `AdminLayout` (`h-16`, `z=40`): al hacer scroll, el header del panel tapa el botón `"Guardar cambios"` y los pasos.

##### B-3. Bugs críticos en Productos Digitales (guardado bloqueado, plataforma sucia, bitácora muda y término prohibido)
* **Evidencia en código:** `wizard/types.ts:281-287`, `ProductWizard.tsx:140-149`, `lib/digital-variants.ts:16`, `digital/Step1Platform.tsx:30-44`, `app/api/products/[id]/route.ts:318-325, 353, 377`, `app/api/products/[id]/duplicate/route.ts:61`, `lib/digital-catalog.ts:76`.
* **Qué está mal:**
  1. **Desalineación cliente/servidor en montos inactivos:** desactivar montos precargados sin ponerles precio pasa la validación del wizard y `StepPublish`, pero `lib/digital-variants.ts:16` rechaza con `400` cualquier variante con `priceUSD <= 0` aunque `isActive === false`.
  2. **Cambiar de plataforma conserva textos ajenos:** `Step1Platform.tsx:40-42` no reemplaza `accountFieldLabel` ni `redemptionInstructions` si ya tienen texto (cambiar de PlayStation a Xbox deja instrucciones de PSN).
  3. **Auditoría/realtime mudos y 3-way merge roto:** cambiar variantes digitales sin cambiar el precio mínimo devuelve `columnas = []` en `PATCH [id]` (sin `AuditLog`, sin SSE). En digitales legacy (`specs.digitalPricing`), `toVariantRows` genera claves aleatorias `Date.now()` que garantizan falsos conflictos en `combinar.ts`. Duplicar un digital lo crea con `stock: 0` en lugar de `999`.
  4. **Palabra prohibida visible al cliente:** `lib/digital-catalog.ts:76` (preset de Steam) contiene `"monedero"`, en contra de la regla legal venezolana del repo (`GEMINI.md`).

##### B-4. `SADES` destructivo en servidor, inseguro en disco y roto en "Nuevo producto"
* **Evidencia en código:** `app/api/admin/sades/sync/route.ts:28, 65-156`, `lib/sades.ts:108-109`, `SadesPanel.tsx:31-160, 198-209`, `ProductWizard.tsx:532-539`, `StepTypeSelector.tsx:88-103`, `SadesSearchModal.tsx:64-193`.
* **Qué está mal:**
  1. **Sincronización destructiva:** `sades/sync` busca por `sku` sin filtrar `deletedAt: null` ni `eliminadoAt: null` ni `productType: 'PHYSICAL'`; pisa `name`, `description`, `priceUSD`, `stock` y trunca `images` a 1 sola foto; no emite `publicarStock` ni `publicarRecursoCambiado`; corre un bucle desde el navegador sin lock (si Luis y Andrés lo ejecutan a la vez compiten y duplican categorías) e invoca `revalidateStorefront()` en cada lote de 5 productos (~200 veces por cada 1.000 productos).
  2. **Higiene de escritura legacy en disco:** el módulo legacy de SADES gestiona archivos en disco fuera del pipeline actual de subidas; retirarlo elimina esa superficie.
  3. **Botón roto en `Nuevo producto`:** `"Importar desde SADES"` promete importar especificaciones, pero `SadesSearchModal` no las trae ni fija `productType: 'PHYSICAL'`, y `ProductWizard.tsx:536` no avanza `step` a `0`: el modal se cierra y devuelve al usuario a `"¿Qué vas a vender?"` sin aviso.

##### B-5. Bloqueos severos de UX en móvil (360 px), `ImagePanel` con crash/violaciones y `Importar (.json)` sin guía
* **Evidencia en código:** `ProductWizard.tsx:671-737`, `StepPublish.tsx:39, 69`, `ImagePanel.tsx:63-77, 96-140, 168, 188, 193, 202`, `products/page.tsx:483-499, 593`, `Modales.tsx:16-31`, `importar/page.tsx:119-127, 214-240`, `lib/product-import.ts:214`.
* **Qué está mal:**
  1. **Fotos escondidas en teléfono y contradicción en usados:** en `< 1024 px`, `ImagePanel` queda debajo del botón `"Continuar"` y ningún paso se llama `"Fotos"`. En productos usados, `StepPublish.tsx:39` marca verde `"Listo para publicar"` con 1 foto y al pulsar el botón `validatePublish` lo rechaza pidiendo 3 fotos.
  2. **Crash `next/image` y violaciones en `ImagePanel`:** `ImagePanel.tsx:168,188` y `StepPublish.tsx:69` omiten `unoptimized={!src.startsWith('/')}` (rompe con URLs externas/SADES); mantiene `"Agregar por URL"` (prohibido por `PLAN.md §1.9`), usa `object-cover` recortando la cinta ES y botones táctiles de `24–32 px` (`< 44 px`).
  3. **Menú `"Más"` cortado a 360 px y barra masiva tapada:** en `page.tsx:488`, `absolute right-0 w-64` saca ~170 px del menú fuera del borde izquierdo cuando `"Más"` baja a la segunda fila; la barra sticky de selección (`L593`, `top-2 z-30`) queda tapada por el header (`h-16 z-40`).
  4. **Modales fuera de Top Layer:** `Modales.tsx` (`createPortal`) y `SadesSearchModal.tsx` (`<div>`) no usan `ModalDialog` (`<dialog>` de G-73): en `VistaRapida`, `Escape` y clic fuera no cierran el modal y el foco escapa.
  5. **`Importar (.json)` incumple `herramientas-claras`:** pide elegir `.json` y fotos en una sola selección (imposible en móvil entre Descargas y Galería), cita `"claude.ai, Gemini o ChatGPT"` sin enlaces/logos/prompt copiable, muestra errores en sintaxis JSON y exige 3 especificaciones (contradiciendo `Step3Specs`).

---

#### 🟡 Majors (fricción diaria, rendimiento, consistencia y deuda estructural)

* **M-1. Publicación sin compuerta en servidor y filtro `"Sin stock"` contradictorio:** tocar el estado en la lista o usar Masivo → Activar pasa borradores o archivados a `PUBLISHED` sin exigir precio `> 0`, foto ni variante digital activa. Además, `page.tsx:59` dice `"Publicados sin existencia"`, pero `WHERE_FILTRO['sin-stock']` (`lib/admin/productos-lista.ts:33`) incluye borradores, descuadrando los números frente al Dashboard. Faltan filtros operativos para `"Stock bajo"`, `"Sin ganancia"` (que el Dashboard ya avisa sin poder enlazar filtrado) y `"Destacados"`.
* **M-2. Cuatro estados confusos de "producto oculto" + `ARCHIVED` vibrando como alerta urgente:** conviven `Borrador`, `Archivado`, `Papelera` y `Eliminados por ventas`. `ARCHIVED` no tiene botón en la fila ni en el editor (solo existe en `EdicionMasiva`), y usa `adminBadge('warning')` (`ListaProductos.tsx:15`, `Modales.tsx:56`), activando la animación `admin-pendiente-vibra` (G-70) en productos que no requieren acción. En `VistaRapida`, `"Destacado"` usa ámbar (`text-warning-strong`), violando `PLAN.md §1.1`.
* **M-3. Sobrecarga vertical y desfase visual de `/admin/products` frente a G-70/G-74:** apila 5 bandas (~500–600 px) antes del primer producto; no usa `adminPageHeaderCompact`, `Filtros columnas`, `adminTableWrap`/`adminTh`/`adminRowZebra`; en 1024 px la tabla apila 4 metadatos en la columna Producto; `Edición rápida` en móvil muestra 2 inputs numéricos sin etiqueta `$` / `Stock`, no recalcula margen en vivo y deja `"Guardar"` arriba fuera de vista.
* **M-4. Economía de consultas y operaciones masivas N+1:** `listarProductosAdmin` + conteo de papelera lanzan **14–15 queries** por recarga e inyectan hasta 20.000 IDs en `WHERE id IN (...)` (cerca del límite de 32.767 parámetros de PostgreSQL). Faltan índices compuestos en `products`. `eliminarSeleccion` y `restaurarVarios` disparan hasta 5.000 requests HTTP individuales (y `Promise.all` sin límite de concurrencia al deshacer). `PapeleraProductos` consulta `/api/products?all=true` sin paginar.
* **M-5. Concurrencia y gasto duplicado de LLM en "Lista del proveedor":** `proponer-ia` tiene rate limit por usuario y no por `supplierId`; si Luis y Andrés procesan la misma lista a la vez, duplican llamadas a Claude sobre los mismos artículos. Además, `actualizarDesdeLista` y `agotadosFueraDeLista` (`lib/proveedores/servidor.ts:222-284`) no emiten `publicarStock` ni `publicarRecursoCambiado` ni auditan stock.
* **M-6. Inconsistencias en formularios, `herramientas-claras` y permisos `MANAGE_CONTENT`:**
  - `Medidas de la caja` (`Step2Prices.tsx:165-181`) solo pone `Largo/Ancho/Alto` en `placeholder` (al editar se ven 3 números anónimos).
  - `ConditionSection` omite `*` en campos obligatorios y `warrantyDaysFor` trata `0` días como vacío (asigna 30/90 días).
  - `DigitalStep1Platform` exige Enter sin botón `+` para etiquetas en móvil; `DigitalStep2Variants` usa `<input type="number">` (rompe coma decimal) y `<select defaultValue>` no controlado para proveedor masivo.
  - `PapeleraProductos` etiqueta `"Borrar para siempre"` en productos con ventas que en realidad pasan a `"Eliminados que se conservan"`, y sus botones en 360 px carecen de `flex-wrap`.
  - `SadesPanel` muestra estado `checking` en rojo `"Sin Conexión"`, usa `text-ink-soft` sobre `bg-ink` (contraste 1.8:1) y `grid-cols-3` aplastado en 360 px.
  - `POST /api/products` devuelve Prisma crudo sin DTO, sin `PRODUCT_CREATED` y sin SSE; migrar `GET /api/products` a DTO con lista blanca para `MANAGE_CONTENT`, y la UI de `/admin/products` no oculta botones de escritura para ese rol.
* **M-7. Borradores locales (`useBorradorLocal`) sin `schemaVersion` ni reconciliación:** un cambio de campos en `WizardData` puede romper borradores guardados en `localStorage` durante 7 días; al recuperar un borrador, no se marcan `pasosTocados`, no se limpia el banner y no se reconcilia si `updatedAt` cambió en el servidor; `"Descartar"` no pide confirmación y en móvil queda oculto.
* **M-8. Deuda de componentes paralelos:** `ProductWizard` mantiene `WizardProgress`, `wizard/ui.ts`, `wizard/Campo.tsx`, `wizardChoice` suelta (prohibido por `PLAN.md §1.10`) y campos muertos (`isActive`, `shippingCost`) en lugar de consumir `Pasos`, `Opcion`, `CampoUnidad`, `Ayuda` y `ModalDialog`. **Advertencia verificada en código:** `components/admin/Asistente.tsx` (`L74, L147`) bloquea avanzar y guardar si cualquier paso tiene `problema !== null`, por lo que sirve para **crear** (`/new`), pero **no debe usarse tal cual para editar** (`/[id]`) o reproducirá el Dolor #2.

---

#### 🟢 Nits (ajustes puntuales de acabado)

* `ProductWizard.tsx:593, 616` usa `router.back()` (saca del panel si se abre desde enlace directo) en lugar de `vistaRecordada()`.
* `ProductWizard.tsx:600` tiene `<h1>` en `text-base` más pequeño que los `<h2>` (`text-lg` / `text-2xl`), y `StepSEO` usa la palabra `"SEO"` en la barra/volver en lugar de `"Google y redes"` y calcula un slug ficticio en lugar del guardado.
* `ListaProductos.tsx:180, 250` anida `<Costo>` (`span.block`) tras `"Costo:"`, rompiendo la línea; `VistaRapida` omite marca, costo/margen y medidas; `Modales.tsx:67-68` y `StepPublish.tsx:84-88` omiten `tabular-nums`.
* `products/page.tsx:188` vuelve a pedir `/api/settings` duplicando `SettingsProvider`; `temporizadorRecarga` carece de cleanup al desmontar; `StockRapido.tsx:25-45` no tiene `catch` para errores de red.
* `ProductWizard.tsx:258` no limpia su `setTimeout` de redirección en error de carga; `Step1BasicInfo` y `ProveedorCampos` refetchean marcas y proveedores al cambiar de paso por desmontaje; spinners y estados vacíos escritos a mano en vez de `adminSpinner`/`adminEmpty`.

---

### 2. Contradicciones inventivas (TRIZ) y Resultado Final Ideal

1. **Velocidad de ajuste en lista vs. seguridad ante concurrencia y toques accidentales:**
   - *Resolución:* separar en el servidor **ajuste relativo atómico** (`stockDelta: +N / -N`, conmutativo con ventas online: cero 409, cero sobreventas) de **conteo exacto versionado** (`stockSet: N` con `baseUpdatedAt` / `expectedStock` + alerta si `< reservedStock`). En la UI, celda interactiva por fila (popover/inline con `−1 / +1 / +5` o número + `Guardar 4 → 9` / `Enter` / `Esc`), más suscripción SSE a `inventory:stock_changed` que actualiza solo filas limpias y avisa en filas con cambios sin guardar.
2. **Edición puntual sin bloqueos vs. calidad de fichas publicadas:**
   - *Resolución:* `PATCH` estricto por **diff** (enviar y validar únicamente los campos modificados + invariantes cruzados como `compareAtPriceUSD > priceUSD`), extrayendo Envío/Medidas de Precio/Stock, mientras una única regla en servidor controla qué se exige al **publicar** (`* → PUBLISHED`).
3. **Alta guiada paso a paso vs. edición directa por ficha:**
   - *Resolución:* compartir bloques de formulario atómicos (`Identidad`, `PrecioYCosto`, `Stock`, `EnvioYMedidas`, `Condicion`, `Especificaciones`, `Fotos`, `GoogleYRedes`) y un hook único (`useEditorProducto`) bajo **dos shells ligeros**:
     - `/admin/products/new`: asistente guiado corto (3–4 pasos con `Pasos` + `Opcion` + `CampoUnidad`, sin pantalla previa `StepTypeSelector` y con `Google y redes` colapsable).
     - `/admin/products/[id]`: **ficha directa por secciones** (vista inicial inmediata con Nombre, Estado, Precio/Costo/Margen, Stock + Apartado y Fotos; secciones directas sin orden forzado para Envío, Condición, Especificaciones, Proveedor, Google y redes e Historial; barra de guardado fija bajo el header `top-16` con resumen `Antes → Después` para publicados y opción de guardar sin salir).
4. **Seis vías de entrada vs. una herramienta predecible:**
   - *Resolución:* un solo núcleo de mutación en servidor (`lib/productos/catalogo-service.ts` o servicio de inventario + catálogo) que garantiza para toda escritura: exclusión de papelera, protección de `DIGITAL`, `montoDecimal()`, `publicarStock`, `publicarRecursoCambiado`, bitácora trazable por producto y protección de campos curados frente a sincronizaciones externas. En la UI, consolidar la cabecera en **Catálogo** · **Papelera** y agrupar las cargas externas bajo un único menú o pestaña coherente.

**Resultado Final Ideal (IFR):** Luis o Andrés ajustan el stock o el precio de cualquier producto desde la primera pantalla en menos de 3 segundos sin riesgo de pisar ventas en vivo ni al otro compañero; al entrar a editar un producto existente cambian cualquier campo puntual y guardan de inmediato sin bloqueos colaterales ni perder su lugar; y toda la sección se comporta con las mismas reglas en computadora y en teléfono a 360 px.

---

### 3. Decisiones cerradas y tensiones abiertas (antes de `/egm-draft`)

#### Decisiones ya resueltas por el autor
* **Retiro de `ElectroCaja / SADES` (R1):** se deja de usar porque la tienda migrará a **L2 Go**. Se retira por completo de la UI (`SadesPanel`, pestaña `SADES`, `SadesSearchModal`, referencias de SADES en el campo SKU) y se retiran/apagan sus endpoints legacy (`app/api/admin/sades/*`, `lib/sades.ts`) para eliminar el riesgo de escritura legacy en disco y sobrescritura destructiva. **L2 Go queda explícitamente fuera de este alcance (YAGNI)** hasta contar con su API o formato de intercambio real.
* **Rediseño integral del modo masivo / `"Edición rápida"` (R2):** el modo global actual se descarta por inútil y peligroso. Se divide en dos capacidades complementarias:
  1. **Ajuste directo por fila en `/admin/products`:** control inline en la columna Stock (`−1 / +1` atómico conmutativo con ventas o conteo exacto con versión + alerta de apartado) y edición puntual de Precio con margen en vivo.
  2. **Modo `"Edición en lote"` rediseñado:** vista de tabla enfocada con selector de grupo de campos según la tarea (`Precios y stock` con costo/margen/alerta de pérdida en vivo, `Medidas y peso` en `"Sin peso o medidas"`, o `Marca y categoría` en `"Sin marca"`), navegación rápida por teclado (`Tab`/`Enter`), barra sticky inferior con resumen `Antes → Después`, control de versión por fila (guarda las filas limpias y señala solo las que chocaron con una venta o el otro admin) y bloqueo/aviso si intenta cambiar de página con cambios sin guardar.

* **Trazabilidad de inventario con Kardex aditivo `stock_movements` (R3):** se crea una tabla aditiva `stock_movements` (`productId`, `delta`, `stockBefore`, `stockAfter`, `reason`, `actorId`, `orderId`, `note`, `createdAt`, índice `(productId, createdAt DESC)`) y un único servicio central de inventario (`lib/inventario/stock.ts`) que ejecuta en la misma transacción SQL todo cambio de stock (ventas online, cancelaciones/devoluciones, ajuste directo por fila, edición en lote, ficha de producto y Lista del proveedor). Se agrega verificación automatizada para impedir mutaciones directas de `stock` fuera de ese servicio.
* **Concurrencia editorial desacoplada del stock (síntesis técnica):** en `/admin/products/[id]`, el cliente envía solo los campos modificados (`PATCH` por diff) y el servidor aplica OCC por campo (comparando únicamente las columnas enviadas); las ventas online dejan de provocar `409` en ediciones de precio/nombre/fotos, y `DialogoConflicto` (corregido en formateo de colecciones y sin preseleccionar `'mio'`) aparece solo si Luis y Andrés cambiaron exactamente el mismo campo.

* **Compuerta estricta de publicación en servidor + mini-modal de completado (R4):** ninguna transición `* → PUBLISHED` (alta, ficha, lista o activación masiva) pasa sin precio `> 0`, foto (≥ 3 en no-nuevos) y peso + 3 medidas en físicos (o al menos 1 monto activo con precio en digitales). Si falta algún requisito al pulsar "Activar" en la lista, el servidor responde `422 { faltantes }` y la UI abre un mini-modal (`ModalDialog`) únicamente con esos 1–3 campos + `"Guardar y activar"`. En activación masiva, se activan los listos y se reportan los omitidos con enlace directo para completarlos. Los productos **ya publicados** legacy con datos faltantes siguen permitiendo editar campos puntuales (precio, stock, nombre) sin bloqueo, mientras permanecen visibles en `"Por revisar"`.

* **Rediseño de `Importar (.json)` bajo `herramientas-claras` (R5):** se conserva y rehace sobre `components/admin/Pasos` en pasos claros: (1) qué hace + descarga de plantilla, (2) enlaces/logos de IAs externas + botón copiar instrucciones, (3) subida del archivo `.json` y subida de fotos en pasos separados (usable en teléfono entre Descargas y Galería), (4) vista previa con errores en español cotidiano sin jerga JSON y especificaciones opcionales alineadas al asistente, cierre hacia `?filtro=borradores` y bloque `"¿Te trabaste?"`.

*(Sin tensiones abiertas pendientes para iniciar `/egm-draft`.)*

---

## Goals vs. Non-Goals

### In-Scope Goals
* Permitir editar **stock** y **precio** directamente por fila en `/admin/products` con seguridad ante ventas online concurrentes, visibilidad de unidades apartadas (`StockReservation`), actualización SSE en vivo y bitácora trazable.
* Rediseñar el modo de **Edición en lote** (reemplazando la `"Edición rápida"` actual) con columnas adaptadas a la tarea (precios/margen/stock, peso/medidas o marca/categoría), barra sticky inferior con `Antes → Después` y control optimista por fila.
* Separar **Alta nueva (`/admin/products/new`)** de **Edición detallada (`/admin/products/[id]`)** para que cambiar 1 campo en un producto existente envíe solo ese diff y nunca quede bloqueado por campos no tocados (peso, medidas, fotos).
* Retirar por completo **ElectroCaja / SADES** de la interfaz de Productos y desactivar/retirar sus endpoints legacy inseguros, dejando el catálogo limpio para la futura migración a L2 Go.
* Corregir los bugs críticos verificados en la auditoría (cabecera sticky tapada, `mainImage` huérfana, `digitalVariants` inactivas, crash `next/image`, cambio de plataforma digital, término `"monedero"`, filtro `"Sin stock"` desalineado, menú `"Más"` cortado a 360 px, validaciones de servidor).
* Alinear la sección al sistema de diseño y claridad vigentes (`PLAN.md` §1.0–§1.10, G-70/G-73/G-74 y `herramientas-claras`), eliminando modales fuera de Top Layer, `ARCHIVED` vibrante, URLs de fotos pegadas y sobrecarga móvil.

### Out-of-Scope Non-Goals
* Integración con **L2 Go** (no construir conectores ni adaptadores especulativos hasta tener documentación, API o formato real del sistema).
* Roles granulares nuevos, colas de aprobación de borradores o flujos de asignación para un equipo de 5 empleados (descartado por el autor: solo operan Luis y Andrés).
* Reescritura completa del flujo de `Lista del proveedor (Excel)` (`proveedor/page.tsx`, 1.252 líneas), más allá de emitir eventos SSE/bitácora en sus escrituras y bloquear carreras en `proponer-ia` en fase posterior.
* Infraestructura distribuida externa (Redis / colas externas) para el bus SSE: el sistema continúa en instancia única Next.js + PostgreSQL.

---

## Alternatives Weighed

* **Permisos granulares y flujo de revisión para 5 operadores nuevos:** *Rejected by author:* en producción trabajan únicamente Luis y Andrés con acceso completo; el escenario de 5 personas se utilizó solo como ejercicio de evaluación con ojos frescos.
* **Rehacer y conservar la integración `ElectroCaja / SADES` en `/admin/products`:** *Rejected by author:* la empresa dejó de usar ElectroCaja/SADES y migrará a L2 Go; mantener SADES solo conserva deuda y riesgos de sobrescritura destructiva/escritura legacy en disco.
* **Construir ya un conector o tabla de mapeo para L2 Go dentro de este rediseño:** *Descartado por YAGNI:* sin conocer aún la API o el formato real de L2 Go, cualquier abstracción anticipada agrega código muerto.
* **Conservar el modo global actual de `"Edición rápida"` (solo parchar validaciones):** *Rejected by author:* el flujo actual no resulta útil; se reemplaza por ajuste directo por fila + modo `"Edición en lote"` rediseñado con margen en vivo, columnas por tarea, barra sticky inferior y concurrencia por fila.
* **Migrar `/admin/products/[id]` a `components/admin/Asistente.tsx` tal cual:** *Evaluada y señalada como riesgo por `egm-zoom-out` y `egm-codebase-details`:* `Asistente.tsx` impone navegación secuencial bloqueada por `listoHasta(i)` y deshabilita el botón final si cualquier paso tiene error, perpetuando el Dolor #2. Se reserva `Pasos`/`Asistente` únicamente para creación (`/new`), usando ficha directa por secciones en edición (`/[id]`).
* **Inputs siempre abiertos con auto-guardado `onBlur` en las 50 filas de la lista:** *Cuestionada por `egm-design` y `egm-inventive-catalyst`:* dispara toques accidentales al scrollear (especialmente en móvil 360 px) y multiplica sobrescrituras de stock absoluto frente a compras online.
* **Registrar stock solo en `audit_logs` (`PRODUCT_STOCK_CHANGED`) sin tabla Kardex:** *Rejected by author:* no unifica ventas online, cancelaciones y ajustes manuales en una sola línea cronológica por producto para investigar descuadres reales de inventario. Se eligió tabla aditiva `stock_movements` + servicio central `lib/inventario/stock.ts`.
* **Permitir activar borradores desde la lista exigiendo solo `precio > 0` (sin fotos ni peso/medidas):** *Rejected by author:* deja pasar fichas incompletas a la tienda pública (sin fotos o con flete/embalaje ZOOM y MRW mal estimado). Se eligió compuerta estricta en servidor (`422 { faltantes }`) + mini-modal de completado en el sitio.
* **Retirar `Importar (.json)` del menú o dejarlo intacto fuera del rediseño:** *Rejected by author:* la carga por plantilla `.json` con IA sigue siendo útil y debe quedar usable desde teléfono con pasos claros (`herramientas-claras`).

---

## Key Decisions & Staging for Next Steps

### Propuesta de plan en 3 fases (actualizada con R1, R2, R3 y R4)

1. **Fase 1 — Núcleo diario: Kardex `stock_movements`, stock directo seguro, nueva Edición en lote, editor sin bloqueos, compuerta de publicación y retiro de SADES:**
   - Migración aditiva de tabla `stock_movements` + servicio central `lib/inventario/stock.ts` (conectado a órdenes, cancelaciones, ajustes directos, lote, ficha y Lista del proveedor) con emisión obligatoria de `publicarStock` y `publicarRecursoCambiado`.
   - Regla única de publicación en servidor (`lib/productos/reglas-publicacion.ts`, `422 { faltantes }`) + mini-modal `ModalDialog` de completado al activar borradores incompletos desde la lista + activación masiva con reporte de omitidos (manteniendo editables los productos ya publicados legacy).
   - Retirar `ElectroCaja / SADES` de la UI (`SadesPanel`, `SadesSearchModal`, pestaña SADES y menciones en SKU) y apagar/retirar `app/api/admin/sades/*` y `lib/sades.ts`.
   - Exponer `updatedAt` y `reservedStock` en `lib/admin/productos-lista.ts`; suscribir `/admin/products` a `inventory:stock_changed`.
   - Control directo de **stock** (ajuste relativo atómico `+N / -N` y fijación exacta con `baseUpdatedAt` + alerta si `< apartado`) y **precio** por fila en `/admin/products`, más el modo **Edición en lote** rediseñado (selector de columnas por tarea, margen en vivo, barra sticky inferior con `Antes → Después`, resolución por fila sin abortar todo el lote).
   - Nuevo shell de **edición directa** en `/admin/products/[id]` (barra sticky bajo `top-16`, secciones directas sin pasos bloqueantes, `PATCH` estricto por diff con OCC por campo, validación por campo, guardado sin expulsar forzosamente, `Antes → Después` al editar publicados, pestaña de historial Kardex) y corrección de bugs críticos en APIs y digitales (incluyendo quitar `"monedero"`).
2. **Fase 2 — Claridad visual, móvil 360 px y consistencia del panel:**
   - Reorganizar `/admin/products` (cromo compacto G-70, `Filtros columnas`, tabla cebra `adminTable*`, corregir filtro `"Sin stock"` y sumar `"Stock bajo"` / `"Sin ganancia"`, quitar vibración de `ARCHIVED`, arreglar menú `"Más"` a 360 px y barra masiva `top-[4.5rem]`, migrar modales a `ModalDialog`).
   - Simplificar **Alta nueva (`/admin/products/new`)** a pasos cortos sobre `Pasos` + `Opcion` + `CampoUnidad`, fotos visibles en móvil (sin `"Agregar por URL"`, con `unoptimized` + `object-contain` + targets ≥ 44 px), etiquetas persistentes de medidas/condición/digital y `schemaVersion` en borradores locales.
3. **Fase 3 — Rendimiento, lotes de papelera, proveedor e `Importar (.json)`:**
   - Rediseñar `Importar (.json)` (`importar/page.tsx` y `lib/product-import.ts`) sobre `components/admin/Pasos` y `herramientas-claras` (subida separada de `.json` y fotos en móvil, enlaces/prompt copiable para IA externa, especificaciones opcionales, errores accionables y CTA final a `Borradores`).
   - Consolidar los 14–15 `COUNT(*)` de la lista en 1 query SQL + índices compuestos + paginación de papelera + endpoint de lote para papelera/restauración.
   - Añadir lock en `proponer-ia` de `Lista del proveedor`.

### Decisiones cerradas para trasladar a `/egm-draft`
1. **R0 (Operadores):** solo Luis y Andrés con acceso completo + ventas online en vivo (sin roles granulares para 5 empleados).
2. **R1 (SADES / L2 Go):** retiro total de `ElectroCaja / SADES` (UI y endpoints legacy); **L2 Go** queda fuera de alcance hasta contar con su API/formato real.
3. **R2 (Stock directo + Edición en lote):** ajuste directo por fila (stock `+N/−N` atómico o conteo exacto con versión + precio con margen) y nuevo modo `Edición en lote` enfocado por tarea con barra sticky inferior `Antes → Después` y control optimista por fila.
4. **R3 (Kardex):** tabla aditiva `stock_movements` + servicio central `lib/inventario/stock.ts` para toda mutación de stock.
5. **R4 (Compuerta de publicación):** validación estricta en servidor (`422 { faltantes }`) al pasar a `PUBLISHED` + mini-modal de completado en la lista (manteniendo editables productos ya publicados legacy).
6. **R5 (`Importar (.json)`):** rediseñar bajo `herramientas-claras` con pasos claros y carga separada de `.json` y fotos en móvil.
