# Plan maestro — ElectroShopVe WEB

> **Al día: 2026-11-14 (C-220 y C-228).** Este archivo es el plan completo: objetivo, sistema de diseño, carriles, tablero y decisiones. Los números de sección no cambian: `CLAUDE.md` y `GEMINI.md` los citan.

| Documento | Para qué |
|---|---|
| [`SIGUIENTE.md`](./SIGUIENTE.md) | Lo de ahora: qué falta subir, las tareas de Andrés y la fila de Claude. Se lee al empezar cada sesión. |
| **`PLAN.md`** (este) | El plan: objetivo (§0), diseño (§1 a §3), carriles (§4), tablero y lista de pendientes (§5), QA (§6) y decisiones (§7). |
| [`OPERACION.md`](./OPERACION.md) | Servidor, deploy, vuelta atrás, entorno local y pruebas. |
| [`HISTORIAL.md`](./HISTORIAL.md) | Lo ya subido, con su SQL y sus pruebas. |
| [`PLAN_CLAUDE.md`](./PLAN_CLAUDE.md) | Registro de las tareas `C-*`: una fila por tarea. |
| [`PLAN_GEMINI.md`](./PLAN_GEMINI.md) | Rondas y tarjetas `G-*`. Hoy no hay ronda abierta. |
| [`estado/`](./estado/) | Un archivo por tarea (`C-01.md`, `G-05a.md`…): qué cambió, cómo se verificó y qué quedó. |
| `AUDITORIA*.md` | Los siete diagnósticos. Cada uno abre con su cierre: qué tarea resolvió cada hallazgo y qué sigue abierto. |
| [`REVISION_FINAL.md`](./REVISION_FINAL.md) | La lista de revisión en producción, con Andrés. |
| [`CONTABILIDAD.md`](./CONTABILIDAD.md) | El plan del módulo Contabilidad (C-228): cómo trabaja el contador, las normas del SENIAT, la factura de talonario y cómo ajustarse al 19/04/2027. |
| [`/CLAUDE.md`](../../CLAUDE.md) y [`/GEMINI.md`](../../GEMINI.md) | Reglas de cada agente. |
| [`archivo/`](./archivo/) | Lo terminado que ya no se usa para trabajar: lo de ChatGPT (`CHATGPT.md`, cuyo §4 sigue siendo el método de rediseño, y `PLAN_CHATGPT.md`), la propuesta de C-168 a C-172 y la revisión R1-R3 de Gemini. |
| `docs/API_SADES_EWEB.md` y `docs/INTEGRACION_PAGO_MOVIL_BDV.md` | Referencia de dos sistemas externos: la API de SADES y la de Conciliación del BDV. |

## 0. Objetivo

**El plan original (12/09), cumplido:** las fases 0 a 3 están cerradas y en producción.
1. **El home vende.** Lo primero que se ve son productos con precio y botón de compra, no un mensaje. La estructura toma a BestBuy como referencia: buscador protagonista en el header, franja de categorías, vitrinas de productos y confianza.
2. **ElectroShop sigue siendo ElectroShop.** Se conservan el wordmark Tektrron con degradado azul, el azul `#2a63cd`, la barra inferior móvil oscura y el tono cercano en español venezolano.
3. **Primero se blindan el dinero y los datos**, antes de tocar un píxel (Fase 0).
4. **Dos agentes sin choques:** carriles de archivos separados, dependencias explícitas y un archivo de estado por tarea.

**Desde el 30/09 (meta de Andrés), en curso:**
5. **La tienda es la vitrina digital de la empresa para todo el país.** Que Google, las redes y las IA encuentren el catálogo; anuncios que se puedan medir; ventas a empresas e instituciones.
6. **Una empresa formal y seria.** La web no emite facturas: prepara los datos y SADES o el talonario facturan. El IVA va a la vista y los términos solo prometen lo que la tienda cumple. Desde el 14/11 (C-228), Contabilidad registra cada factura del talonario y lleva el libro de ventas; desde el 19/04/2027 la factura sale del portal del SENIAT (`CONTABILIDAD.md`).
7. **Que comprar sea fácil y dé confianza:** pagar con los métodos reales, saber cuánto cuesta el envío y el embalaje antes de pagar, y ver la garantía junto al botón.

---

## 1. Sistema de diseño (fuente de verdad)

Claude lo implementa en C-10/C-11. Gemini **solo usa** estas clases y no inventa otras.

### 1.0 El kit de marca (C-243)
El equipo, el 14/11, viendo el sorteo y los correos: "hay demasiada discrepancia de colores… ¿por qué no tenemos todos los chats un concepto claro de cómo crear?". Eligió la paleta A viendo las maquetas: **solo los dos azules del logo y sus claros**.
- **La fuente única es `lib/marca.ts`:** la paleta, para qué es cada color y las reglas. La página del panel `/admin/marca` (Marketing → Kit de marca) la muestra con las piezas de verdad, y `npm run check:marca` rechaza lo de fuera.
- **Los colores:**
  - `brand-500` (#2a63cd), lo que se toca, lo que avanza y la placa de un aviso;
  - `brand-700` (#1a3b7e), la pieza fuerte (una por pantalla o correo) y el sello de "te toca", con texto e ícono blancos;
  - `brand-600` entre los dos; `brand-300` para los rótulos sobre el oscuro; `brand-50` y `brand-200` para fondos y bordes claros;
  - los neutros, el verde de lo hecho, el rojo de lo cancelado y del descuento, y el ámbar solo en texto suelto y estrellas.
- **Salieron del kit** el azul noche (`brand-950`, #0a1530) y el cian (`accent`, #22d3ee): no están en el logo. Lo que queda de esta sección que los nombra es historial; manda el kit.
- **Fuera del kit:** el arte de redes (ElectroStudio, Chispa), que tiene su propia paleta.

### 1.1 Paleta (tokens `@theme` → clases Tailwind)

| Token | Hex | Clase ejemplo | Uso |
|-------|-----|---------------|-----|
| `brand-50` | `#f4f7fc` | `bg-brand-50` | Fondos de chips o estados seleccionados |
| `brand-100` | `#eaeffa` | `bg-brand-100` | Hover suave |
| `brand-200` | `#d4e0f5` | `border-brand-200` | Bordes activos |
| `brand-300` | `#aac1eb` | | Texto sobre azul oscuro |
| `brand-400` | `#7599de` | | Íconos sobre oscuro |
| **`brand-500`** | **`#2a63cd`** | `bg-brand-500` | **Color de marca: botones, links, precio destacado** |
| `brand-600` | `#1e4ba3` | `hover:bg-brand-600` | Hover de botón, franja de navegación |
| `brand-700` | `#1a3b7e` | | Fondos oscuros de marca |
| `brand-800` | `#142d61` | | |
| `brand-900` | `#0e1f44` | | |
| ~~`brand-950`~~ | ~~`#0a1530`~~ | — | Salió del kit (C-243): la barra inferior móvil y el drawer van en `brand-700` |
| `ink` | `#212529` | `text-ink` | Texto principal |
| `ink-soft` | `#495057` | `text-ink-soft` | Texto secundario fuerte |
| `muted` | `#6a6c6b` | `text-muted` | Texto secundario (gris de marca) |
| `subtle` | `#adb5bd` | `text-subtle` | Solo íconos, placeholders y deshabilitados (**no** para texto que haya que leer) |
| `line` | `#e9ecef` | `border-line` | Bordes |
| `line-strong` | `#dee2e6` | `border-line-strong` | Divisores marcados |
| `surface` | `#f8f9fa` | `bg-surface` | Fondo de secciones y página |
| ~~`accent`~~ | ~~`#22d3ee`~~ | — | Salió del kit (C-243): sobre el azul oscuro, blanco o `brand-300` |
| `deal` | `#dc2626` | `text-deal` | "Ahorra $X", % de descuento |
| `deal-bg` | `#fef2f2` | `bg-deal-bg` | Fondo del badge de oferta |
| `tag` | `#f59e0b` | `bg-tag text-ink` | Etiqueta amarilla estilo BestBuy ("Oferta del día") |
| `success` | `#10b981` | `text-success` | "En stock" |
| `success-strong` | `#047857` | | Texto verde sobre blanco (5,5:1; era `#059669`, 3,8:1, cambiado en C-30) |
| `warning` | `#f59e0b` | | "Quedan 3" |
| `warning-strong` | `#b45309` | | Texto ámbar sobre blanco (5,0:1; era `#d97706`, 3,2:1, cambiado en C-30) |
| `danger` | `#ef4444` | `text-danger` | Errores |
| `info` | `#3b82f6` | | Avisos informativos |
| `whatsapp` | `#25d366` | `bg-whatsapp` | Única excepción de marca externa |
| `navidad` | `#e0263a` | `fill-navidad`, `text-navidad` | Solo el tema navideño (C-186): el rojo del gorro de Santa. Las ofertas siguen con `deal` y los errores con `danger` |

**Reglas de color**
- Neutros: solo `ink`, `ink-soft`, `muted`, `subtle`, `line`, `line-strong`, `surface` y la escala `gray-*`. **`slate-*` desaparece.**
- Degradado de marca permitido: `from-brand-500 to-brand-600` (botón CTA) y `from-brand-600 to-brand-700` (bloques oscuros). Nada de `indigo`, `purple` o `pink` en la tienda.
- Prohibido `blur-[80px]` o mayor y blobs animados de fondo en la tienda: pesan demasiado en Android de gama baja.
- Texto sobre azul: `text-white` o `text-white/80` como mínimo. Nunca `/40` ni `/60` para texto que haya que leer.

**Jerarquía del color (C-192, 06/11: "el ámbar se repite en todo el proyecto y se ve genérico")**
- **Azul de marca:** lo que se hace (botones, enlaces) y lo que la tienda destaca ("Destacado", el nivel de un curso, el monto a pagar).
- **Azul oscuro del logo (`brand-700`):** la pieza fuerte de una pantalla o de un correo, **una sola**, con texto blanco y los rótulos en `brand-300`: el certificado, la gift card, un código, el sorteo. Desde C-243 (14/11); antes, el azul noche con el cian (C-192).
- **Neutros:** la estructura: tarjetas, notas, mensajes, datos.
- **Colores de estado, solo para estados:** verde = hecho (pagado, acreditado, en stock); **lo que alguien tiene que hacer** (falta pagar, falta verificar el correo, falta firmar, poco stock, por revisar, sin guardar) va en el azul de acción de abajo; rojo = error, rechazo o descuento (`deal`).
- **Ningún contenedor ámbar, en ningún lado (C-226).** Andrés, 14/11: "ese color de contenedor ámbar lo detesto, está en todos lados". Ni cajas, ni avisos de bloque, ni fondos, ni bordes, ni píldoras ámbar: en la tienda, el panel, los correos y los documentos que se imprimen.
  - **En un bloque, lo que alguien tiene que hacer va en el azul claro de la tienda** (`brand-50`, borde `brand-200`, texto `brand-900`) **con el ícono blanco en su placa del azul de la marca** (`brand-500`; C-243, antes azul noche con cian). Andrés lo eligió viendo las tres opciones el 14/11. Es `adminNotice('warning')`; fuera del panel, `avisoAccion` e `iconoAccion` de `lib/admin-ui.ts`, y en un correo, `CORREO.cajaAviso`.
  - **En una píldora, el sello del azul oscuro del logo** (`brand-700`) con texto e ícono blancos (C-243): es `adminBadge('warning')` desde C-216 (Andrés, 13/11: "esas píldoras ámbar, las detesto, se ven demasiado genéricas"). **En un cuadro de ícono**, la placa del azul de la marca con el ícono blanco: `placaAccion` o `adminIconChip('warning')`.
  - **El ámbar queda solo en un texto suelto** ("Quedan 3", "Te faltan Bs. 120") **y en las excepciones con nombre.** Nunca destaca, celebra ni clasifica: ni un monto, ni un título, ni un nivel, ni una categoría, ni "Antes", ni una marca ajena como Binance. Tampoco una frase dentro de un texto (el equipo, 14/11, mirando los términos del checkout: "esas letras ámbar no me gustan, es dispar"): lo que se destaca ahí va en negrita, del mismo color. Lo que falta para seguir ("Debes verificar tu Pago Móvil") va en gris, como en los pasos (C-241).
  - Esperar no es un aviso: "En preparación", "Se acredita el…", "En revisión" (para quien espera) van en azul.
- **Excepciones con nombre:** las estrellas de calificación y su barra (ámbar), la etiqueta amarilla `tag` de "Oferta del día" (con texto `ink`) y el rojo `navidad` del tema. El recuadro de "Lo que no incluye" de las cotizaciones (Luis, C-182) pasó al azul de acción con la regla de Andrés del 14/11.
- **Nunca texto blanco sobre el verde claro (`success`):** no llega a 3:1. Sobre el verde fuerte (`success-strong`) sí: 5,5:1, como "Envío gratis" en la tienda y las píldoras de lo hecho en el panel (§1.8).
- **Un correo, un acento:** el azul del botón y, si hace falta, una placa en el azul oscuro del logo (`placaCorreo` de `lib/email-templates/estilo.ts`). Lo demás, neutro.

### 1.2 Tipografía

| Rol | Fuente | Clase |
|-----|--------|-------|
| UI y lectura | **Inter** variable, local (`next/font/local`) | `font-sans` (default) |
| Wordmark "ELECTRO SHOP" | Tektrron | `font-brand` (solo logo en header y footer) |
| Nakadai | — | **Se elimina** |

| Nivel | Móvil | Desktop | Peso |
|-------|-------|---------|------|
| H1 de página | `text-2xl` | `lg:text-4xl` | `font-bold` |
| H2 de sección ("Ofertas", "Lo más vendido") | `text-xl` | `lg:text-2xl` | `font-bold` |
| H3 / título de card grande | `text-lg` | | `font-semibold` |
| Precio en card | `text-xl` | | `font-bold` |
| Nombre de producto en card | `text-sm` | | `font-medium` |
| Cuerpo | `text-base` / `text-sm` | | `font-normal` |
| Label, botón, nav | `text-sm` | | `font-semibold` |
| Metadatos, precio Bs., badges | `text-xs` (12px) | | `font-medium` |
| Badge en mayúsculas de 1 palabra | `text-[11px]` + `tracking-wide` | | `font-semibold` |

- **Prohibido:** `text-[7px]`, `text-[8px]`, `text-[9px]`, `text-[9.5px]`, `text-[10px]`. El mínimo absoluto es 11px, y solo en badges.
- `font-black` y `font-extrabold` se eliminan de la tienda; se usa `font-bold`.

### 1.3 Capas (z-index)
Variables CSS definidas por Claude en C-10. Uso: `z-[var(--z-modal)]`.

| Variable | Valor | Quién |
|----------|-------|-------|
| `--z-sticky` | 30 | Barras sticky dentro de páginas |
| `--z-header` | 40 | Header |
| `--z-dropdown` | 50 | Menús del header, mega menú |
| `--z-bottomnav` | 60 | Barra inferior móvil, WhatsApp |
| `--z-aviso` | 65 | El aviso de cookies (C-265): encima de la barra y de WhatsApp, debajo de los cajones |
| `--z-drawer` | 70 | Filtros móviles, drawer "Más" |
| `--z-modal` | 80 | Modales |
| `--z-toast` | 90 | Toasts |
| `--z-popup` | 100 | Popup promocional |

Todo panel fijo en móvil que tenga botones abajo usa `pb-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom))]` o una capa `--z-drawer` o superior.

### 1.4 Formato de precios
Un único módulo, `lib/currency.ts` (C-12): `formatUSD(1099)` → `$1.099,00` y `formatVES(40113.5)` → `Bs. 40.113,50`. Nadie más usa `toFixed` ni `Intl.NumberFormat` para precios.

### 1.5 Anchos: cada contenedor, del tamaño de lo que lleva (C-205)
Lo pidió Andrés el 13/11: un campo con un "30" ocupaba 380 px, y los contenedores anchos desordenaban las rejillas. Vale para el panel y para la web.

**La página:** en el panel empieza junto al menú y ocupa el ancho del marco (hasta 1600 px), como las demás. **Mi panel, igual desde C-265** (la A que eligió el equipo): sin tarjeta blanca alrededor de la página, las tarjetas sobre el gris en un solo nivel, lo que se repite (pedidos, garantías, documentos, reseñas) en dos columnas desde 1280 px y lo que se lee en orden (movimientos, avisos) en una columna con su ayuda al lado. No se centra una página angosta dentro del marco ancho (`mx-auto max-w-…`): deja un hueco junto al menú y despega el título de la cabecera (Andrés lo marcó el 13/11). Lo que se limita es lo de adentro:
- un formulario o un ajuste, hasta 48 rem (`max-w-3xl`), a la izquierda de su tarjeta;
- un texto para leer, hasta 65 caracteres por línea (`max-w-prose`);
- una tabla o un tablero, todo el ancho.

**Los campos, según su dato:**
- un número corto con unidad (%, und., kg): `CampoUnidad`, 8 rem;
- un nombre, un proveedor, una categoría, una ciudad: hasta 24 rem (`sm:max-w-sm`);
- una búsqueda: hasta 24 rem; un texto largo, todo el ancho del formulario.

**Además:**
- Las rejillas de formulario no pasan de 2 columnas.
- Un dato corto no se estira para llenar una columna: si sobra espacio, queda a la izquierda.
- La ayuda de un campo no pasa de 65 caracteres por línea (`adminHint` ya lleva `max-w-prose`).
- No se mete una tarjeta dentro de otra: dentro de una tarjeta, los grupos se separan con espacio o con una línea.

### 1.6 Trabajos de varios pasos (C-205)
Un trabajo de más de dos pasos (cargar una lista, un asistente) lleva `components/admin/Pasos`, pegado bajo la cabecera.
- Se ve en qué paso estás, lo que ya hiciste (en verde, con un resumen de lo que elegiste) y lo que sigue. En el teléfono: "Paso N de M", lo que sigue, una barra y "Ver pasos".
- Un paso a la vez, en una tarjeta con su título, una línea de qué hacer y un pie pegado abajo:
  - a la izquierda, "Atrás";
  - a la derecha, "Siguiente: …", diciendo adónde lleva;
  - si todavía no se puede, el botón queda apagado y el pie dice por qué.
- Se puede volver a lo hecho, y saltar a un paso cuando ya tiene lo que necesita.
- **Cada paso lleva su ícono del pack** (C-220, la A que eligió el equipo el 14/11): al terminarlo, la línea hasta el siguiente se llena y aparece el check.
- Es el mismo dibujo del asistente de productos (`WizardProgress`).

### 1.7 Filtros en píldoras (C-205)
Los filtros de una lista van con `components/admin/Filtros`:
- **Cada píldora lleva** un ícono del pack, el nombre, la cuenta y un subtítulo de pocas palabras que dice qué junta ("Hay en su depósito", "Se pueden publicar").
- **La elegida**, en azul.
- **Una que junta lo que alguien tiene que revisar** va en el azul claro de la tienda, con su borde (§1.1, C-226; antes, ámbar).
- **Una con cuenta 0** se apaga, pero se puede tocar.
- **En el teléfono** se deslizan de lado.
- Son botones con `aria-pressed`, no pestañas.
- **El tamaño chico** (`tamano="chica"`, C-265, la decisión del equipo para Mi panel): una línea con el ícono, el nombre y la cuenta, y lo que junta la elegida, debajo. Para listas cortas, donde la píldora de 52 px pesaba más que la lista. Salen solo cuando separan algo (con una sola categoría, no van).
- **La fila que se desliza lleva `relative`** (C-267): adentro de cada píldora va un texto para el lector de pantalla (`sr-only`, que es `absolute`), y sin `relative` la fila no lo recorta y la página se agranda a lo ancho en el teléfono.

### 1.8 Píldoras de estado y botones del panel (C-210)
Andrés eligió la versión A ("como la tienda") el 13/11, para todo el panel.
- **El estado va lleno y con texto blanco,** como los sellos de la tienda ("DIGITAL", "Envío gratis"):
  - azul (`brand-600`) para lo que avanza;
  - verde fuerte (`success-strong`) para lo hecho;
  - rojo (`deal`) para lo cancelado o rechazado.
  - Es `adminBadge`. El estado de una orden lleva además su ícono (`components/admin/PildoraEstadoOrden`).
- **En la tienda, igual** (el equipo, 14/11: "la píldora de verificado, los colores están invertidos"): un estado en píldora va lleno, nunca el verde claro con letra verde. En el checkout, "Verificado", "Conciliación BDV" y "Puntos ES suficientes" (C-241). Los cuadros de ícono siguen claros (`adminIconChip`).
- **Lo que alguien tiene que hacer va en el sello del azul oscuro del logo, con texto e ícono blancos** (C-216, Andrés, 13/11: nada de píldoras ámbar; C-243 cambió el azul noche y el cian por el kit). Es `adminBadge('warning')`: el nombre del tono quedó, el color cambió.
- **El aviso en bloque de lo que alguien tiene que hacer** (`adminNotice('warning')`) va en el azul claro de la tienda, y el ícono que va adentro toma solo su placa del azul de la marca, en blanco (C-226, Andrés, 14/11: nada de contenedores ámbar; C-243).
- **Un nivel o una clasificación** (Urgente, el nivel de un curso) va en azul de marca, nunca en ámbar ni en el azul oscuro de los sellos (§1.1).
- **Un dato en píldora** (una guía, un código) va en gris con su ícono (`adminDato`): informa sin competir con el estado.
- **Los botones** (`adminPrimaryButton`, `adminSecondaryButton`, `adminIconButton`…) se levantan un poco al pasar el ratón y se hunden al tocarlos. Con "reducir movimiento" solo cambian de color, y apagados no se mueven.
- **Lo que se suma a un botón compartido no siempre gana** (C-245): en el CSS, `px-5`, `h-11` y `text-ink` del botón van después de `px-0`, `h-9` y `text-deal`. Un cuadrado de 44 px lleva `w-11 px-0!`, y el rojo de borrar o rechazar sobre el secundario, `text-deal!`.

### 1.9 Crear y cambiar cosas en el panel (C-220)
Lo pidió el equipo el 14/11 mirando Marketing → Sorteo ("es básico, sin comprensión, desordenado y su lógica cuesta entender"), y lo hizo regla **para todas las IA y todo lo nuevo del panel**. Lo que ya existe se pasa con C-206. Las maquetas están en la hoja de C-220.
- **Crear algo nuevo va por pasos** (`Pasos`, §1.6): un sorteo, una campaña, un cupón, un proveedor. Para dos o tres campos basta un formulario corto.
- **Un paso, una idea:** de 2 a 4 campos, con un título que dice qué se decide ("El premio", "Cómo se gana", "Fechas").
- **Poco texto:**
  - el título del paso y una línea de qué hacer;
  - como mucho una línea de ayuda por campo (hasta 65 caracteres);
  - lo demás, detrás de un botón (i) que se abre al tocarlo, no solo al pasar el ratón;
  - una regla se explica con un ejemplo ("Compra de $25 → 1 boleto"), no con un párrafo.
- **Íconos que se mueven una vez:** cada paso, sección y estado lleva su ícono del pack.
  - Al terminar un paso, la línea se llena y aparece el check; el paso actual hace un pulso corto.
  - Nada se repite sin fin. Con "reducir movimiento", nada se mueve.
- **Revisar antes de publicar:** el último paso es "Revisar y publicar".
  - Trae el resumen de cada paso, con "Cambiar", y la vista previa de lo que verá el cliente: la tienda, Mi panel o el correo.
  - Ahí se elige publicar o guardar sin publicar. Un interruptor "En la tienda" no va en el formulario de algo que todavía no existe.
- **Un cambio a algo publicado se revisa antes de guardar:** antes → después de cada campo y, si toca lo que el cliente ya tiene (boletos, precios, Puntos ES, envío), a cuántos afecta.
- **Fotos:** se suben o se eligen de la tienda, y se ven antes de guardar. Nunca se pega una dirección.
- **Campos del tamaño de su dato** (§1.5).
- **Lo creado tiene su tablero:** el estado en su sello (§1.8), los números que importan con su ícono y las acciones a la vista (Editar, Apagar, Ver en la tienda, Copiar enlace).
- El primero hecho así es el sorteo (C-221).
- **El marco es `components/admin/Asistente`** (C-249b): la página propia (`/admin/…/nuevo` y `/admin/…/<id>`), los pasos, el pie, la vista previa al lado (en el teléfono, "Ver cómo queda") y las piezas de "Revisar y publicar" (`FilaResumen`, `ListaCambios`, `Afecta`, `ElegirPublicar`). Un formulario nuevo lo usa en lugar de copiar el del sorteo.

### 1.10 Elegir entre opciones (C-242)
El equipo, el 14/11, mirando el asistente de factura: "los grids se ven perdidos, íconos amontonados".
- **Para elegir una cosa entre varias, `components/admin/Opcion`:** el ícono en su placa, el título, una línea y el círculo de elegida, con su relleno adentro.
  - `tamano="chica"` para una o dos palabras centradas (Contado / Crédito).
  - `OpcionRadio` para una lista con radio de verdad (la compra que se factura).
- **`adminChoice` sola es solo la piel** (borde y color). Sin la pieza, el ícono queda encima y el texto pegado al borde. Las pantallas que ya la usan con su propia disposición se quedan así hasta que se toquen.

### 1.11 El kit de onboarding: Chispa te guía (C-257)
El equipo, el 15/11: los onboarding eran "genéricos, sin animaciones, sin íconos nuestros, sin sabor; parecen publicidad". Eligió la A viendo las maquetas: "muy minucioso con las animaciones… amigable e iconizado, que invite a aprender".
- **Dos piezas, en `components/onboarding`; una guía nueva usa una de las dos:**
  - **el recorrido** (`GuidedTour`), una vez por cuenta, con el foco sobre cada cosa;
  - **la hoja "Así funciona"** (`AsiFunciona`), una vez por página con un camino nuevo: tres íconos y un solo botón.
- **Poco texto:** dos o tres palabras grandes y una frase corta. El ícono del pack va en su placa azul, se dibuja y hace su gesto (`IconoDibujado` con `accion`).
- **Chispa se asoma por detrás de la pieza** (`ChispaGuia`):
  - el corte nunca se ve;
  - el 86 % por encima del borde, para que se le vean las manos;
  - nunca tapa lo que se explica.
- **El oscurecido** es el azul oscuro del logo. **El anillo** es blanco, por fuera del hueco, y se dibuja una vez.
- **Todo pasa una sola vez.** Con "reducir movimiento", todo quieto y completo. El confeti, en los azules de la marca.
- **Una guía:**
  - espera a que no haya otro diálogo abierto;
  - se recuerda en el navegador (`compartido.ts`);
  - la marca `electroweb_guias = 'todo'` las apaga todas (la usan las pruebas).

### 1.12 Herramientas que se entienden solas (C-289)
El equipo, el 18/11: la contadora no entendió "qué app es doble factor" ni qué hacer después. De ahí la regla para todo lo que se construya: mensajes claros, íconos, poco texto, muy gráfico, con ejemplos de las herramientas de afuera y dónde se bajan.
- **La skill `herramientas-claras`** (`.claude/skills/herramientas-claras/SKILL.md`) tiene las diez reglas, las piezas que ya existen y la lista de antes de terminar. Va en el repositorio: la lee cada sesión de Claude, en cada PC.
- **La prueba de la contadora:** alguien que nunca lo vio lo hace sola, en el teléfono, sin escribirle a nadie.
- **Lo más olvidado:**
  - la primera frase dice qué es y para qué;
  - lo de afuera lleva su nombre, su logo y dónde se baja (Google Authenticator, Microsoft Authenticator, Authy; Play Store y App Store);
  - cada paso dice qué viene después;
  - cada error dice qué hacer, y siempre hay alguien a quien escribir.
- El plan que la aplica primero es `AJUSTES.md` (C-290 a C-294).

---

## 2. Rediseño del header

> **Hecho** (C-20, C-21, C-32, C-54). Queda como referencia del diseño. Cambios posteriores: "Ofertas" en la franja y en "Más" del teléfono (C-102), y el menú de la cuenta muestra el rol del equipo (C-143).

### Desktop (≥1024px)
```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ [logo] ELECTRO SHOP │ [🔍 Buscar laptops, gift cards, consolas…          ][Buscar] │ 🔔 🛒² (A) │  fila 1 · h-16 · blanco
├──────────────────────────────────────────────────────────────────────────────────────┤
│ ☰ Categorías ▾ │ Ofertas │ Gift Cards │ {cat 1} │ {cat 2} │ Servicios │ Cursos │  Bs 36,50 · Envíos a toda VE │  fila 2 · h-10 · brand-600
└──────────────────────────────────────────────────────────────────────────────────────┘
```
- Se mantiene la identidad: fondo blanco translúcido, wordmark con degradado y los mismos íconos de notificaciones, carrito y cuenta.
- **El buscador pasa al header**, centrado y ancho (máx. 720px). Envía a `/productos?search=`.
- La fila 2 es la franja estilo BestBuy. "☰ Categorías" abre un mega menú con las categorías de la base de datos y sus íconos (`Category.icon`). `{cat 1}` y `{cat 2}` son las 2 categorías con más productos, no texto fijo.
- A la derecha de la franja va la tasa BCV (`exchangeRateVES`) como señal de confianza.
- **Se elimina** el cambio de color por scroll (B14) y las animaciones perpetuas de los íconos.

### Móvil (<1024px)
```
┌─────────────────────────────────┐
│ [logo] ELECTRO SHOP    🔔 🛒² (A) │  h-14
│ [🔍 ¿Qué estás buscando?       ] │  h-12 · se oculta al bajar, reaparece al subir
└─────────────────────────────────┘
          … contenido …
┌─────────────────────────────────┐
│ Inicio  Productos  Categorías  Carrito  Más │  barra flotante brand-950 (se mantiene)
└─────────────────────────────────┘
```
- Un solo breakpoint: **todo lo "móvil" cambia en `lg`** (arregla B13).

---

## 3. Rediseño del home

> **Hecho** (C-22, C-26, C-95). Queda como referencia del diseño. Cambios posteriores: el popup promocional sale solo en el home y como mucho una vez al día (C-23, C-25), la barra de confianza muestra solo los métodos de pago activos y las tarjetas llevan oferta, "Usado" y la cinta ES (C-102, C-119, C-133).

Todo se renderiza en el servidor (`revalidate = 60`). Solo son componentes cliente: `AddToCartButton`, `ShareButton` y el buscador. Una sección con menos de 4 productos no se muestra.

### Orden de secciones

| # | Sección | Datos | Reemplaza |
|---|---------|-------|-----------|
| 1 | **Vitrina** (ocupa el lugar del hero) | destacados (`isFeatured`, límite `maxFeaturedProducts`) | Hero con título y buscador |
| 2 | Rail de categorías con íconos | `showCategories`, `maxCategoriesDisplay` | — |
| 3 | **Ofertas** | `compareAtPriceUSD > priceUSD`, orden por % de ahorro | — (el dato existía y nunca se mostraba) |
| 4 | **Lo más vendido** | `OrderItem` agrupado por producto, últimos 90 días, órdenes no canceladas | — |
| 5 | Franja digital: PlayStation, Xbox, Steam, Roblox, Google Play, Apple | fijo + link a `/gift-cards` | "Catálogo Digital" (más compacto) |
| 6 | **Recién llegados** | `createdAt desc` | — |
| 7 | 1 shelf por cada una de las 3 categorías principales | categorías con más productos publicados | — |
| 8 | Barra de confianza: Pago Móvil · Binance · Zelle · PayPal · efectivo · envíos nacionales · garantía · soporte WhatsApp | settings | "¿Cómo funciona?" |
| 9 | "Más de ElectroShop": 3 banners compactos (Servicio técnico, Academia, Creadores) | fijo | Servicios + promo cursos/creadores |
| 10 | Video reviews | `heroVideoEnabled` | igual |

**Sale del home:** el hero de mensaje, "¿Cómo funciona?" (ya existe en `/productos`), el CTA de registro para usuarios logueados, los blobs animados y el efecto de escritura en el placeholder.

### Vitrina — desktop
```
┌──────────────────────────────────── max-w-7xl ────────────────────────────────────┐
│ Destacados de la semana                                                  Ver todo →│
│ ┌──────────── Producto estrella (7/12) ────────────┐ ┌────── 2×2 (5/12) ─────────┐ │
│ │ [-15%] [OFERTA]                        [↗]       │ │ ┌─────────┐ ┌─────────┐   │ │
│ │           ┌──────────────┐                        │ │ │  img    │ │  img    │   │ │
│ │           │  imagen 1:1  │   MARCA · Categoría    │ │ │ nombre  │ │ nombre  │   │ │
│ │           │   grande     │   Nombre del producto  │ │ │ $199    │ │ $49     │   │ │
│ │           └──────────────┘   ★★★★☆ (12)           │ │ │[Agregar]│ │[Agregar]│   │ │
│ │                              $1.099,00 $̶1̶.̶2̶9̶9̶     │ │ └─────────┘ └─────────┘   │ │
│ │                              Ahorra $200          │ │ ┌─────────┐ ┌─────────┐   │ │
│ │                              Bs. 40.113,50        │ │ │  …      │ │  …      │   │ │
│ │                              ● En stock           │ │ └─────────┘ └─────────┘   │ │
│ │                              [Agregar al carrito] │ │                           │ │
│ └───────────────────────────────────────────────────┘ └───────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────┘
```

### Vitrina — móvil
```
┌─────────────────────────────────┐
│ (Laptops)(Consolas)(Gift)(Audio)→│  chips de categorías, scroll horizontal
│ Destacados              Ver todo │
│ ┌──────────────────────┐ ┌──────│  cards a 78vw con scroll-snap (se asoma la siguiente)
│ │ [-15%]            [↗]│ │      │
│ │     imagen 1:1       │ │      │
│ │ Nombre producto      │ │      │
│ │ $1.099,00 $̶1̶.̶2̶9̶9̶     │ │      │
│ │ Bs. 40.113,50        │ │      │
│ │ [ Agregar al carrito ]│ │      │
│ └──────────────────────┘ └──────│
│ Ofertas                 Ver todo │
│ ┌─────────┐ ┌─────────┐ ┌───    │  shelves a 44vw (2 visibles + asomo)
└─────────────────────────────────┘
```

### ProductCard v2 (anatomía)
```
┌──────────────────────────┐
│ [-15%] [Nuevo]      [↗]  │  badges: Oferta (deal), Nuevo (≤14 días), ⚡ Digital, Agotado
│                          │
│       imagen 1:1         │  fondo blanco, object-contain, p-3, next/image con sizes correctos
│                          │
├──────────────────────────┤
│ MARCA · Categoría        │  text-xs text-muted
│ Nombre del producto en   │  text-sm font-medium text-ink line-clamp-2 min-h-10
│ dos líneas máximo        │
│ ★★★★☆ 4.5 (12)           │  text-xs, solo si hay reseñas aprobadas
│ $1.099,00                │  text-xl font-bold text-ink
│ $̶1̶.̶2̶9̶9̶,̶0̶0̶  Ahorra $200    │  text-xs line-through text-muted + text-deal font-semibold
│ Bs. 40.113,50            │  text-xs text-muted
│ ● En stock · Quedan 3    │  text-xs success / warning (usa lowStockThreshold)
│ [  Agregar al carrito  ] │  bg-brand-500 h-10 (h-11 en móvil), siempre visible, sin hover
└──────────────────────────┘
```
- Patrón *stretched link*: `<article class="relative">`, el nombre es un `<Link>` con `after:absolute after:inset-0` y los botones van `relative z-10`. Así no hay botones dentro de links (arregla B10).
- Nada importante depende del hover.

---

## 4. Carriles (quién puede tocar qué)

**El equipo (desde el 18/11):**
| Quién | Qué hace |
|---|---|
| **Gemini 4 Neon** | **Líder principal** (decisión de Andrés del 18/11): todo el repositorio — arquitectura, seguridad, dinero, datos, componentes compartidos, panel admin, Mi panel, rediseño de pantallas, revisiones, merges a `main`, versiones y deploys autorizados. Sus reglas viven en `GEMINI.md`. |
| **Claude** | Apoyo opcional cuando Andrés lo invoque: trabaja en rama/worktree aislado (`claude/<ID>`) coordinándose con Gemini 4 Neon para no pisar archivos compartidos, versiones ni merges. Sus reglas viven en `CLAUDE.md`. |
| **Andrés** | Decide el negocio (§7), aprueba deploys, hace las pruebas en producción y trae los datos reales. |

> **Historial previo al 18/11:** Entre el 21/09 y el 17/11 el liderazgo estuvo en Claude y Gemini ejecutaba tarjetas `G-*` cerradas (`archivo/GEMINI_HISTORICO_R1_R23.md`). ChatGPT salió el 21/09 (`archivo/CHATGPT.md` §4 sigue vigente como método de rediseño). La división histórica de carriles abajo queda como referencia de esa etapa.

### Carril CLAUDE (referencia histórica previa al 18/11)
Todo el repositorio, salvo el carril Gemini de abajo. Lo que más pesa:
```
app/api/**            prisma/**             lib/**               contexts/**          scripts/**
proxy.ts              next.config.js        package.json         *.config.*
app/layout.tsx        app/providers.tsx     app/globals.css      app/page.tsx         app/robots.ts   app/sitemap.ts
app/productos/**      app/categorias/**     app/carrito/**       app/checkout/**      app/p/**
app/cotizacion/**     app/feed/**           app/llms.txt/**      app/sesion/**        app/certificado/**
app/login/**          app/registro/**       app/recuperar-contrasena/**   app/verificar-email/**   components/auth/**
app/admin/**          components/admin/**   app/creator/**
components/public/**  components/home/**    components/ui/**     components/catalog/**   components/product/**
components/checkout/**   components/cart/**   components/cotizaciones/**   components/envios/**   components/warranty/**
components/notifications/**   components/legal/**   components/seo/**   components/forms/**   components/gift-card/**
components/Footer.tsx   components/CartIcon.tsx   components/UserAccountButton.tsx   components/WhatsAppButton.tsx
components/HotAdOverlay.tsx   components/AnalyticsTracker.tsx
CLAUDE.md  GEMINI.md  AGENTS.md  README.md  docs/plan/*.md  docs/plan/archivo/*.md  docs/plan/estado/C-*.md
```

### Carril GEMINI (solo con una tarjeta `G-*` abierta)
```
app/customer/**          components/customer/**
app/cursos/**            components/cursos/**
app/servicios/**         components/servicios/**
app/contacto/**          components/contact/**
app/gift-cards/**        app/canjear-gift-card/**
app/solicitar-producto/**  app/privacidad/**  app/terminos/**
components/modals/**  components/reviews/**  components/orders/**  components/social/**
components/pago-movil/**  components/onboarding/**
docs/plan/estado/G-*.md
```
- La lista exacta y sus excepciones por ronda están en `GEMINI.md` §2, que es la que manda.
- **En el carril de Claude, Gemini solo hace arreglos mecánicos y solo cuando una tarjeta nombra el archivo** (clases, textos, tipos): nada de lógica, permisos, cálculos ni peticiones.
- **Claude entra al carril Gemini cuando Andrés pide un rediseño o hay dinero de por medio** (panel del cliente en C-128, C-137, C-138 y C-139; términos en C-144). Lo anota en el estado y en `GEMINI.md`.
- Si una ronda de Gemini necesita un archivo de Claude, Claude lo autoriza en la tarjeta antes de empezar.

### Protocolo anti-choque
1. **Carpetas separadas.** Claude trabaja en la carpeta principal, en ramas `claude/<ID>`. Gemini trabaja en su carpeta (`../ElectroShopVe-gemini`), en una rama por ronda (`gemini/RN`) creada desde `main` actualizado, con un commit por tarea.
2. **Claude integra a `main` y sube** (regla de Andrés del 30/09): `git merge --no-ff --no-edit`, comprobar que entra exactamente lo revisado y que no hay credenciales, y `git push`. Gemini nunca hace merge ni push. Nadie hace push `--force`, `rebase` de ramas ajenas ni `reset --hard` sobre `main`.
3. **Una tarea = una rama = uno o varios commits con prefijo** `[C-155]` o `[G-70]`.
4. **Dependencias duras:** una tarea no empieza si su dependencia no figura como `HECHO` en `main`.
5. **Estado:** al terminar (o bloquearse) una tarea, el agente crea `docs/plan/estado/<ID>.md` con `Estado: HECHO` o `Estado: BLOQUEADO — motivo`, dentro del mismo commit. Nunca edita archivos de estado del otro prefijo.
6. **Si Gemini necesita algo del carril Claude** (un token, un componente, una ruta de API), lo escribe como `PEDIDO:` en el estado de su tarea y sigue con otra.
7. **El deploy lo hace Andrés, en un solo bloque:** Claude deja en `SIGUIENTE.md` una sola sección con el SQL total, las pruebas y la vuelta atrás (`OPERACION.md` §2).
8. **Migraciones:** solo aditivas y con respaldo (autorizadas el 29/09). Borrar datos pide el OK de Andrés.

---

## 5. Tablero

Una fila por tarea en `PLAN_CLAUDE.md` y `PLAN_GEMINI.md`; el detalle, en `estado/<ID>.md`. Aquí va el mapa.

### 5.1 Lo hecho (132 tareas de Claude, 82 de Gemini y 6 de ChatGPT, al 02/10)

**Plan original (12/09):**
| Fase | Tareas | Qué dejó |
|---|---|---|
| 0 · Blindaje | C-01 a C-08, C-50a, C-70, C-72 | Órdenes y totales calculados en el servidor, DTO públicos, settings con lista blanca, carrito sin duplicados, rutas limpias, captcha real y los huecos de seguridad del panel cerrados. |
| 1 · Fundaciones | C-10 a C-13 | Tokens de color y capas, Inter, primitivas (`ProductCard`, `Price`, `useBodyScrollLock`, `lib/currency.ts`) y las queries del home. |
| 2 · Header y home | C-20 a C-27 | Header con buscador y franja de categorías, barra móvil, home vitrina, popup y enlaces cortos. |
| 3 · Catálogo y cierre | C-30 a C-33, C-40 | `/productos` con la URL como fuente de verdad, ficha sin self-fetch, categorías, imágenes optimizadas, README y `.env.example`. |
| Gemini | G-01 a G-69, en 23 rondas | Tipografía, colores a tokens, capas, toasts, `dvh`, contraste y limpieza mecánica. Su carril no tiene deudas de reglas (comprobado el 28/09). |

**Después del plan, por tema:**
| Tema | Tareas | Qué dejó |
|---|---|---|
| Panel del admin | C-168, C-50b, C-51 a C-54, C-60, C-60b, C-71, C-73 a C-75, C-82, C-95, C-97, C-104, C-109, C-110, C-150 | Marco del panel, Configuración, Productos, pedidos digitales, gift cards, notificaciones y Telegram, flujo de órdenes, Marketing, Reportes, el resto de las pantallas, y el menú por secciones con el Dashboard de trabajo. |
| Acceso y cuentas | C-80, C-83 a C-85, C-88, C-89, C-105, C-140, C-141, C-143 | Login con límites en el servidor, registro corto y con Google, una sola regla de contraseñas, IP real, sesiones con nombre, roles, equipo por invitación y verificación en dos pasos. |
| Dinero: pagos y Puntos ES | C-87, C-96, C-101, C-114, C-115, C-123, C-125, C-129 a C-132, C-135, C-139, C-142 | Montos exactos, métodos de pago bien hechos, Pago Móvil que verifica al primer intento, pagos sin orden, mínimo de compra, checkout con todos los métodos y pago mixto, y "Puntos ES" con sus términos. |
| Envíos y entrega | C-100, C-106, C-126, C-127, C-153 | ZOOM y MRW con oficinas reales y cobro a destino, rastreo, detalle de la orden, tiempo real y embalaje según el paquete. |
| Catálogo que vende | C-78, C-102, C-117 a C-119, C-121, C-122, C-124, C-133, C-134, C-136, C-154, C-155, C-157, C-158, C-161, C-162, C-163 | Ofertas y cupones, cinta ES, carga masiva, usados y reacondicionados, garantías, reseñas, el asistente de productos, la confianza junto al botón de compra y el correo que pide la reseña. |
| Panel del cliente | C-55, C-128, C-137, C-138 | Marco, inicio con resumen, Mis pedidos, Favoritos, Direcciones y Mi perfil en pestañas. |
| Legal y facturación | C-103, C-120, C-144, C-146, C-146b, C-147, C-147b, C-148, C-148b, C-151, C-159, C-181 | Firma de documentos, IVA incluido a la vista, precio sugerido desde el costo, datos para la factura, relación de ventas, cotizaciones y términos sin promesas falsas. |
| Crecimiento | C-112, C-113, C-116, C-145, C-149, C-167, C-178 | ElectroStudio, medición del embudo de compra y el catálogo legible para Google, las redes y las IA. |
| Equipo y documentos | C-53, C-77, C-86, C-90, C-91, C-93, C-94, C-98, C-99, C-108, C-111, C-152, C-156, C-160, C-164 | Revisiones de Gemini y de ChatGPT, deuda técnica (ESLint en 0), el bloque único de subida y este orden de documentos. |
| Operación y respaldos | C-165, C-166, C-176 | Respaldos automáticos cifrados a Google Drive desde Configuración → Respaldos, restauración con clave privada fuera del servidor, `CHANGELOG.md` y versiones con etiqueta de git (primera: `v1.0.0-rc.1`), y la Content-Security-Policy en modo "solo avisa" con sus avisos en Reportes → Seguridad. |

### 5.2 Lista única de pendientes
Lo que está **en `main` sin subir** y las **tareas de Andrés** (datos, configuración, abogado y contador) van en `SIGUIENTE.md`, que cambia cada día. Aquí va el trabajo de código.

**Claude en el panel (C-288, hecho en rc.103; `estado/C-288.md`):** la sección IA · Claude de Configuración (motor, clave, instrucciones por uso, reglas, consumo, fallas y guía) y las reglas que la tienda comprueba en cada respuesta. **C-288b pasó a C-292** (el plan `AJUSTES.md`). Si `ia_pedidos` o `ia_atajadas` llegan a pesar, borrar lo de más de un año.

**Ajustes, acceso y herramientas claras (el plan de C-289, 18/11; `AJUSTES.md`):** el pedido del equipo después de que la contadora se trabó en los dos pasos. La regla ya está hecha: la skill `herramientas-claras` (§1.12). Las decisiones D1 a D6 se tomaron el mismo 18/11 (`AJUSTES.md` §6.2; lo recomendado en las seis).
- **C-290 · Los dos pasos que se entienden** (hecha en rc.104, `estado/C-290.md`):
  - la hoja "Así funciona" y cuatro pasos dibujados;
  - las tres apps con su logo y su tienda (Play Store y App Store);
  - el número de la app dibujado al entrar, y el correo de invitación que avisa lo que hará falta.
- **C-291 · El dispositivo de confianza, 30 días** (hecha en rc.105, `estado/C-291.md`; tabla y columnas aditivas):
  - para todo el panel, con el código otra vez en lo delicado (la clave de la IA y la del correo, Equipo, Métodos de pago y Respaldos);
  - se ve y se quita en Mi seguridad y en Equipo, llega un correo al marcarlo y se borra al cambiar la contraseña.
- **C-292 · La IA de la tienda, no de un proveedor** (hecha en rc.108, `estado/C-292.md`; absorbe C-288b):
  - conectores para Anthropic y para los que hablan como OpenAI (Groq, Grok y Gemini);
  - el principal, el de respaldo y uno por uso;
  - "IA" en los botones y "Lo redactó …" en el resultado, y "No sirvió".
  - **Sigue C-292b** (pendiente): "Buscar en la web" con otro motor (hoy busca por su cuenta con la herramienta de Anthropic; con otro, la tienda le pasaría las páginas que encontró) y "No sirvió" en Buscar en la web, el catálogo del proveedor y la urgencia.
- **C-293 · Ajustes: el mapa nuevo, Tu negocio y Vender** (hecha en rc.109, `estado/C-293.md`; absorbe la parte de Configuración de C-206):
  - los grupos de `AJUSTES.md` §3;
  - los campos del tamaño de su dato y una línea de ayuda;
  - cada sección guarda sola, con antes → después en lo de dinero.
- **C-294 · Ajustes: Avisos, Conexiones y La tienda en línea** (hecha en rc.110, `estado/C-294.md`; con ella termina el plan de `AJUSTES.md`):
  - "Qué avisar", Telegram y los correos de alerta, juntos;
  - fuera los colores de los correos (sin efecto), las palabras clave, la tarjeta Equipo repetida y los interruptores de stock repetidos, si se aprueba D3.
- **C-298 · Ajustes → IA por prioridad, con plegables** (hecha en rc.113, 18/11, `estado/C-298.md`): el motor y lo que gasta arriba; lo demás plegado con lo esencial en la cabecera, con la pieza compartida `components/admin/Plegable`.
- **C-299 · El aviso del dispositivo de confianza, solo a un correo comprobado** (hecha en rc.112, 18/11, `estado/C-299.md`): a una dirección sin comprobar rebotaba en cada dispositivo marcado.

**Del Dashboard nuevo (C-279, rc.98), lo que sigue:**
- **C-279b:** las novedades de versión con antes y después o un mini video en una esquina, "Probarlo" que marca lo nuevo y el estreno a pantalla completa para las versiones grandes, como en la maqueta (`~/.cache/electroshop-trabajo/c279/`). Pide sumarle los medios a `lib/modulos.ts`.
- **Confirmar un pago y responder ahí mismo:** hoy "Por atender" abre la orden o Consultas. Hacerlo desde el tablero pide mostrar el comprobante en el Dashboard (es dinero); si el equipo lo quiere, va aparte.
- **Ctrl K en todo el panel** (hoy, en el Dashboard), y Claude en el buscador cuando el equipo lo pida (el 17/11 dijo "no por ahora").

**De la auditoría del 17/11, lo de la tienda, el panel y la plataforma que queda** (C-281 hizo la Fase 4 y C-282 la 7 y los sueltos; sin tomar):
- **Las fases con maquetas antes:** la 5 (los tokens del movimiento, la ventana base común con Escape, el botón Atrás y el foco en todas las ventanas, y el retorno sin migas) y la 6 (las animaciones y los íconos animados).
- **La Fase 3, con fecha:** el candado del mes declarado y el orden número-fecha de las facturas (con el criterio de la contadora, antes del 15/12) y "Antes de sortear" (antes del 20/12).

**De la auditoría del 17/11, lo que dejaron C-280, C-284 y C-285** (dinero y seguridad; sin tomar):
- **Con fecha: quitar el respaldo de los enlaces viejos** (`valoresDeToken`, en `lib/token-huella.ts`), desde el 18/11 a las 2:35 p. m. (24 horas después de subir rc.101). Mientras tanto, un enlace enviado antes del cambio sigue sirviendo; después, la base solo se busca por la huella.
- `app/creator/dashboard/perfil/page.tsx` no dice nada si el perfil no se guarda, y desde C-285 la API puede rechazarlo por un largo o por la foto. Es del carril de Gemini: va en una tarjeta o con la próxima tarea que toque esa pantalla.
- Una compra que sale en dos paquetes cuenta dos usos del tope total de un cupón. La llave de compra ya existe (`compraId` en las órdenes, C-284): falta contar los usos por compra.
- Contabilidad y el sorteo todavía deducen por la hora cuáles órdenes salieron del mismo pago. Las órdenes nuevas ya traen `compraId`; las de antes quedan sin él.
- `components/pago-movil/VerificarPagoMovilForm.tsx` conserva `contexto = 'GENERAL'` por defecto, que la API ya rechaza (C-284). Ninguna pantalla lo usa así: se quita con la próxima tarea que toque ese archivo.
- Los archivos de `public/uploads` que Next sirve él mismo ya no llevan caché de un año (el navegador pregunta y recibe un 304). Si se quiere de vuelta, va en nginx y solo para las respuestas 200.
- Lo demás de la auditoría está en su informe, fuera del repositorio.

**En curso (aprobado por Andrés el 02/10, `archivo/PROPUESTA_C168-C172.md`), en este orden:** C-168 versiones por módulo (**hecha**); C-169 productos sin pérdidas (borrador, papelera, conflicto, presencia) (**hecha**); C-174 marquesina del equipo (quién está conectado y en qué sector) (**hecha**); C-170 lo mismo en el resto del panel (**hecha**); C-173 Reportes en vivo con visitantes conectados, con y sin cuenta (**hecha**); C-172 Destacados que rotan (**hecha**); C-171 Dashboard a tu gusto (**hecha**, adelantada el 03/10 a pedido de Andrés). Lotes de deploy: rc.4 (C-168 y C-169, **etiquetada**), rc.5 (C-174, **etiquetada**), rc.6 (C-173, **etiquetada**), rc.7 (C-171, **etiquetada**); rc.8 (C-170, **etiquetada**); rc.9 (C-175, rediseño de todos los correos con el logo largo, pedido el 03/10; **hecha y etiquetada**; rc.10 corrige el logo para que sea el del encabezado); rc.11 (C-172, **hecha y etiquetada**). **El ciclo de `PROPUESTA_C168-C172.md` está completo.** Ideas opcionales que quedaron sin pedir: orden y fechas de los destacados desde el panel, estrella fija y cuenta regresiva de oferta en la estrella.

**En curso (pedido del 16/10: salud del servidor e imágenes para compartir; primero el plan y después el código), en este orden:**
- **C-176** mantenimiento del servidor (**hecha**).
- **C-177** dependencias seguras: Next, sharp y nodemailer sin las fallas conocidas, y la tienda escuchando solo en `127.0.0.1` (**hecha y en producción** el 16/10, versión `rc.12`).
- **C-178** imágenes para compartir los enlaces (Open Graph) (**hecha**, versión `rc.13`). Las decisiones de Andrés están en §7.2. Ideas que no se pidieron: la imagen generada en el paso SEO del editor de productos (la de cada curso la hizo C-281).

Quedan para después de C-177 (`estado/C-177.md`):
- **Prisma 7.** La falla que le queda a Prisma 6 está en su configuración de línea de comandos y no en la tienda, y pasar a Prisma 7 es un cambio grande.
- **Next 16.4**, revisando las rutas por la coincidencia estricta.
- **Antes de npm 12:** aprobar los scripts de instalación (`npm install-scripts approve <paquete>`) de Prisma, esbuild y unrs-resolver.
- **SSH solo con llave**, que espera las llaves de Andrés (`SIGUIENTE.md` §3).

**C-180 · El catálogo de la web en el perfil de WhatsApp** (investigado el 16/10, sin código todavía):
- **Cómo funciona:**
  - El catálogo de Commerce Manager se llena solo con `/feed/productos.xml` (URL programada, cada hora).
  - Se conecta desde la app: Herramientas → Catálogo → "Conectar un catálogo de Meta Business Suite".
  - Hay un catálogo por número.
- **Hecho el 16/10 (Luis):** se creó el catálogo y se cargó el feed. Todavía no está conectado a la app.
- **Espera la captura de Commerce Manager:** cuántos productos entraron y la pestaña de problemas.
- **La tarea de código:** que el feed entregue fotos en JPEG de 1200 × 1200, sobre blanco y **sin la cinta ES**. Meta pide JPEG o PNG y rechaza logos o marcas de agua, y 13 de las 19 fotos del feed son WebP con la cinta.
  - Se arman desde el `.orig.png` que la tienda guarda al subir cada foto (7 de los 9 productos lo tienen).
  - La dirección lleva versión, porque Meta guarda las imágenes por dirección.
- **Fotos para volver a subir:** el SSD Hiksemi y el teclado AOAS tienen la cinta dibujada a mano y no tienen original. Hay que subirlas de nuevo desde el panel.
- **Lo que ya está bien:** el feed trae solo productos físicos, que es lo que permite la política de comercio de WhatsApp (sin moneda virtual ni digitales).

**Cotizaciones desde Numen** (pedido de Luis del 16 y 17/10; Andrés puede cambiarlo). Numen es la app de precios y proveedores del equipo, en un repositorio privado aparte. Las cotizaciones las arma Numen y las emite la web; el costo, el proveedor y el margen se quedan en Numen.
- **C-181** la entrada de servidor a servidor y la "vista" del cliente (**hecha y en producción** el 17/10, versión `rc.15`). El código se sube sin la variable nueva (responde 503); `NUMEN_API_KEY` va en el `.env` cuando Numen esté instalado, con la confirmación de Andrés.
- **C-182** el documento de la cotización y su PDF con el estilo del presupuesto técnico que mandó Luis. **Luis eligió el 17/10 la maqueta A (la fiel), con la opción de imprimir en blanco y negro** (para impresoras sin color). **Hecha y en producción el 18/10 (versión `rc.16`).** Trae:
  - El membrete y el recuadro del documento, y las partidas con el encabezado azul noche.
  - El anticipo en verde y el saldo en rojo.
  - Lo que no incluye y el anexo técnico (campos nuevos y opcionales).
  - El botón "En blanco y negro".
  - El PDF armado en el servidor: "Descargar PDF" en el enlace del cliente, y la ruta para Numen.
- **C-183** (18/10, pedido de Luis, que eligió la variante A): las condiciones y las formas de pago van a lo ancho, debajo de los totales, que quedan pegados a las partidas. Con pocos datos no queda hueco, y con muchos las listas siguen en la otra hoja. **En producción el 18/10** (versión `rc.17`).
- **Del lado de Numen (su repositorio):**
  - Los campos "Lo que no incluye" y "Anexo técnico" en su cotización.
  - Pedir el PDF y mandarlo por watencion (el WhatsApp de la tienda) con el enlace, con vista previa y confirmación antes de enviar.

**En fila (Claude), aparte de lo anterior:** nada con código pendiente que no espere un dato de Andrés (tabla de abajo). Los menores se cerraron en C-164 (`balance/add` borrado, `seed.ts` sin contraseña por defecto, valoraciones con coma, `RechargeModalV2` sin `fetch`). Lo que queda en código es **C-166b**: pasar la Content-Security-Policy de "solo avisa" a "bloquea" (`CSP_ENFORCE="true"` y un deploy) cuando Reportes → Seguridad lleve una semana de visitas reales sin avisos legítimos. El resto no es código:
- Un monitor externo de que la tienda está arriba (UptimeRobot o similar a `/robots.txt`) y guardar la clave privada del respaldo y una copia del `.env` fuera del servidor (Andrés, `SIGUIENTE.md` §3).
- El abogado revisa `/terminos` y `/privacidad` desde Legal → Documentos (`estado/C-160.md`).

**Esperan un dato o una decisión de Andrés:**
| ID | Tarea | Qué falta |
|---|---|---|
| **C-92** | Clientes: desactivar en vez de borrar | La salida del diagnóstico (`docs/plan/scripts/diagnostico-c92.sql`, solo lee). Lleva una migración de `onDelete`. Suma: dejar un movimiento cuando se pierden Puntos ES al cerrar la cuenta. |
| **C-107** | Seguro del envío a elección del cliente | Cuánto cobran ZOOM y MRW en Guanare y si aplica con cobro a destino. Una columna nueva en `orders`. |
| **C-154b** | Plazo de entrega de los digitales en la ficha | Andrés dijo el 01/10: unas 2 horas, con la meta de 30 minutos. Falta el horario en que se atiende. |
| **C-153b** | Productos "frágiles" con más relleno | Decidir si se quiere. Una columna en productos. |
| **C-179** | Chispa (la mascota) se asoma en la esquina de la tienda, saluda y ofrece "Buscar" o "WhatsApp" | Andrés lo aprobó el 09/10 como plan, sin código (`chispa/conocimiento/02-chispa-el-personaje.md`). Se programa cuando Andrés lo pida. Figuraba como C-176 en los documentos de Chispa; ese número se usó el 16/10 para el mantenimiento del servidor. |
| — | Taller (equipos en reparación) | SADES arriba: los datos están ahí. |

**Sin fecha (dependen de terceros o no se pidieron):**
- **La miniatura de la portada en Google** (16/10): hoy Google elige sola una foto de producto de la portada (salió GTA V). Para influir, un `primaryImageOfPage` en los datos estructurados con una imagen cuadrada y sin texto (el mosaico de destacados sin título). Es la señal que Google mira primero, aunque no promete usarla. La tarjeta de compartir no sirve para esto: tiene texto y es ancha.
- Binance Pay y PayPal automáticos: piden cuenta de comercio (KYB) y cuenta Business. Hoy son manuales con reserva de 2 horas.
- Crear la guía de ZOOM desde el panel: pide cuenta corporativa de ZOOM. MRW no tiene API pública.
- Importador de las historias del artefacto viejo a ElectroStudio, si Andrés las quiere.
- Vista previa en Marketing → Plantillas de los correos que aún no la tienen (orden cancelada, recarga aprobada, promotor aprobado, empresa verificada, invitación al panel, inicio de sesión nuevo, favoritos, presupuesto, garantía y avisos al equipo), si Andrés la quiere (`estado/C-175.md`).
- Firma dibujada con el dedo al aprobar una cotización (hoy la aprobación es digital, con nombre y cédula).
- Entrar con Facebook o Apple: no va por ahora (24/09).
- Búsqueda de productos en la web (C-155): un buscador con API gratuita (Brave o Google) como tercera fuente, si en producción los buscadores no le responden al servidor; buscar por código de barras desde el teléfono; proponer también la categoría y las etiquetas.

**De C-187 (06/11):**
- Decidir si `/categorias` esconde las categorías sin productos (hoy 8 de 15 dicen "0 productos"). Es un dato visible: lo decide Andrés.
- Cuando vuelva SADES: una lista de SKU borrados de verdad, para que la sincronización no los recree como borrador.
- Propuestas menores de `estado/C-187.md`: orden de la lista, lista liviana, tarjetas en el teléfono, aviso de destacado en el asistente, `categoryId` en la edición masiva y 404 real en la ficha.

**De C-186 (06/11):** de las 5 recomendaciones de Navidad, Andrés eligió y C-190 hizo la 1 (Ideas para regalar), la 3 (la fecha límite antes del 24) y la 4 (los borradores de campaña). Quedan sin pedir la 2 (gift card con mensaje) y la 5 (combos y envoltorio).
- Tarea chica: `motion-safe:animate-fadeIn` no genera nada con Tailwind 4, así que el popup, `MobileNavBar` y `GuidedTour` no hacen su entrada. Hay que definir la animación en `@theme`.

**De C-188 (06/11), lo decide Andrés** (`estado/C-188.md`, "Propuesto"):
- Hecho en C-189 (06/11): el selector de categorías ofrece solo los íconos del pack, y se quitaron `lucide-react` y `@fortawesome`.
- "Accesorios Gaming": Andrés elige el ícono él mismo en Admin → Categorías (06/11).
- Dependencias (de `npm audit`, 06/11): pasar a Next 16.4.x en cuanto tenga dos semanas publicada, como dice la regla de dependencias; `zod` se arregla con `npm audit fix` sin cambio de versión mayor. Es una tarea corta aparte.
- Tarea aparte: los 10 métodos de pago de la recarga de Puntos ES, una etiqueta sin % y los íconos de los flyers de ElectroStudio, redibujados con el pack.
- Los dos tonos también en la lista de entrega de la ficha y en "Más de ElectroShop", si a Andrés le gustan en el inicio.

**Pedido del 06/11 (tres correcciones, desde la cuenta de Andrés; decididas viendo la página de maquetas):**
- **C-191** (**hecha**): Marketing decía "1 cliente" porque nada le preguntaba al cliente si quería promociones. Ahora se pregunta al registrarse y una vez en Mi panel, y el panel dice "N de M clientes" con el desglose. No se eligieron el toque después de comprar ni el correo de invitación (este lo autoriza Andrés si lo quiere).
- **C-192** (**hecha**): el ámbar solo para avisos, con la regla de §1.1 (variante B, placa azul noche). Queda como lo eligió Luis el recuadro de "Lo que no incluye" de las cotizaciones.
- **C-193** (**hecha**): ElectroStudio con Chispa, el toque navideño, los íconos del pack, el texto con las reglas de Chispa y dos plantillas (Regalos por presupuesto y Felicitación). Sin elegir, por si se quieren: "Arma la semana" con el calendario de Navidad y las plantillas "Fecha límite y gift card", "Antes y después" y "¿Cuál prefieres?".
- **C-194** (**hecha**): el popup navideño del inicio con el diseño de la felicitación (Andrés lo pidió al ver la maqueta).
- **C-195** (**hecha**, rc.23): Chispa 3.0 en `chispa/mascota/chispa.js`: manos y dedos (pulgares cortos, una silueta por mano, el OK chico), movimiento natural, cara y expresiones. Las imágenes de ElectroStudio y del popup salen de nuevo, en `chispa-3/`.
  - Queda para después, como dijo Andrés: el giro de tres cuartos de Chispa.
- **C-296** (**hecha**, rc.107; `estado/C-296.md`): Chispa 3.1, elegida en la página de variantes.
  - Los ojos de asombro y los tristes, la mirada que se nota, la cabeza y los hombros de cada emoción, «piensa» en la barbilla y «serio».
  - El logo oficial en la camisa (vector).
  - El OK y los brazos cruzados rehechos con la skill `manos-de-caricatura`, que junta lo que enseñan los animadores.
  - Las imágenes de la web en `chispa-31`.
- **C-300** (**hecha**, 18/11; `estado/C-300.md`): el reel "Más boletos para la PS4", sobre los amigos que activan su cuenta y las compras que dan más boletos (`chispa/guiones/sorteo-amigos-y-compras.md`).
  - Capturas profesionales v2 (`capturar-tienda.mjs`, `sembrar-sorteo.mjs`, `evaluar.mjs` y skill `.claude/skills/videos-con-capturas`), voz Diego de ElevenLabs + Scribe (`chispa-sorteo-amigos-compras.mp3` + `.scribe.json`), efectos (`sonido-sorteo-amigos-compras.py`), portada épica (`portada-sorteo-amigos.html`) y descripciones para Instagram y TikTok listos para publicar (tras elegir el producto estrella de la semana en Marketing → Sorteo).
- **Sigue: las manos animadas de Chispa** (pendiente; el equipo lo pidió el 18/11, con la skill):
  - la mano intermedia de cada cambio de forma ("ve a otro lado en el medio");
  - los dedos con su propio tiempo;
  - una hoja de expresiones de manos, con variantes para elegir.
  - Sin pedir: volver a grabar los stickers y los reels para que tomen las manos nuevas (salen solos con `herramientas/sticker.mjs` y los `videos/*.src.html`).

**Pedido del 10/11 (Andrés): vender de todo, con la ferretería aliada.** Se mostró en una página de maquetas con datos de producción; las decisiones se preguntaron en el chat. Los productos de la ferretería están en La Victoria (Aragua) y se venden solo con envío.
- **C-196** (**hecha**, rc.24): Admin → Productos para miles de productos. La lista por páginas, el proveedor y el costo en cada producto, y la lista del proveedor en lote (Excel, fotos por código). `estado/C-196.md`.
- **C-196b** (**hecha**, rc.25): la casilla "Su lista trae el IVA incluido" en la carga en lote (el costo queda sin el IVA). `estado/C-196b.md`.
- **C-197** (**hecha**, rc.25): la ficha en una sola tarjeta (la maqueta A que eligió Andrés). `estado/C-197.md`.
- **C-205 · La Lista del proveedor por pasos y las reglas de ancho** (**hecha**, rc.33, 13/11; pedido de Andrés mirando la pantalla, la maqueta A): un paso a la vez con los pasos arriba, campos del ancho de su dato y filtros con ícono y subtítulo. Las reglas quedaron en §1.5 a §1.7. `estado/C-205.md`.
- **C-207 · El inicio que vende** (**hecha**, rc.34, 13/11; Andrés eligió después de ver el plan de los 5 cambios, §7.2): el saludo navideño en una franja dentro del inicio (ya no tapa la tienda), cada producto una sola vez, "Recién llegados" de toda la tienda y variado, las gift cards en una sola sección y "Compra por categoría" con fotos, sin "1 producto" y con las chicas juntas. `estado/C-207.md`.
- **C-209 · La portada y las pruebas de confianza** (pendiente, 2 y 5 del plan del inicio): primero maquetas con datos reales. La frase de arriba y los cuatro accesos los decide Andrés; las pruebas de confianza van con los videos de creadores (C-208).
- **C-210 · Correcciones del 13/11** (**hecha**, rc.35, pedido de Andrés mirando producción; eligió lo recomendado en las cuatro preguntas): las píldoras del panel llenas como las de la tienda y los botones animados (§1.8); "Destacados" solo con lo que tiene estrella, de toda la tienda; "Recién llegados" por la fecha de publicación (columna `products.publishedAt`, nueva), con hasta 4 por departamento. `estado/C-210.md`.
- **C-211 · Claude Haiku 5.5 en "Buscar en la web"** (**hecha**, rc.36, pedido de Andrés del 13/11 con su clave): lee las páginas, redacta la ficha y busca por su cuenta; Groq de respaldo; la ficha dice qué IA la redactó. En esfuerzo alto (el máximo pasa de los 60 s de nginx). `estado/C-211.md`.
  - **Pendiente:** quitar Groq cuando Claude lleve unos días sin fallar.
- **G-75 · "Recién llegados" real en portada, `publishedAt` en Edición rápida y orden de `/productos` (Opción A)** (**hecha** en rc.122, 23/11; `estado/G-75.md`):
  - **Portada (`app/page.tsx`, `lib/queries/home.ts`, `lib/inicio/reparto.ts`, `lib/portada.ts`):** `getRecienLlegados(120)` y selección directa de los **12 últimos publicados** en toda la tienda por `publishedAt DESC`, sin tope de 4 por departamento ni exclusión por haber salido en Destacados; luego marca sus IDs en `reparto` para no repetirlos abajo.
  - **Catálogo (`lib/queries/catalog.ts`) y Edición rápida (`app/api/products/bulk/update/route.ts`):** orden `publishedAt DESC, createdAt DESC, id ASC` en `relevancia`/`recientes`/`destacados` y llamada a `marcarPublicados()` al publicar en lote.
- **G-74 · Contraste en Contabilidad (`1A`), pestañas en riel segmentado blanco (`2A`) y Studio de Portada + Video Kit 2.0 (`3A`)** (**hecha** en rc.121, 21/11; `estado/G-74.md`):
  - **Contabilidad (`1A`):** píldora translúcida blanca (`border-white/20 bg-white/10 text-white`) con ícono en `text-brand-300` sobre el banner `bg-brand-700` en `MesaContadora.tsx` (antes heredaba texto blanco sobre `bg-brand-50`).
  - **Pestañas del panel (`2A`):** riel segmentado blanco (`adminTabScroll` + `adminTabList` + `adminTab` con hover claro) desplegado en las 12 pantallas del panel admin y 2 vistas de Mi panel.
  - **Studio de Portada (`3A`):** `PortadaStudio.tsx` con steppers de `8 rem`, cinta superior opcional, curaduría en vivo de destacados (`/api/admin/marketing/portada`), orden/visibilidad de bloques del inicio, ubicación `<Opcion>` del video con `VideoPlayer` Kit 2.0, vista previa pegajosa `PC | 360 px` y modal `Antes → Después`. Cambio aditivo de 7 columnas `home*` en `company_settings`.
- **G-73 · Kit de marca 2.0, fusiones del Admin Panel, pausa de Promotores y novedades en la Campana** (**hecha** en rc.120, 21/11; `estado/G-73.md`):
  - **Kit 2.0 y Top Layer (`K1`):** escala tipográfica, grillas y flujos unificados en `lib/marca.ts` / `lib/admin-ui.ts` / `/admin/marca`, contraste corregido (`success-strong`), eliminación de los 6 componentes heredados de `components/ui/`, 4 reglas nuevas en `check:marca`, Snackbars en `popover="manual"` (`ElectroToaster`) y modales nativos `<dialog>.showModal()` (`ModalDialog`, `ConfirmDialog`), además de `Intl.DurationFormat`, `.toSorted()`/`.toReversed()` y guardas IME en `Enter`.
  - **Fusiones del Admin Panel y pausa de Promotores (`F1 + P1`):** menú en 6 grupos sin recorte (`lg:w-68`), Verificaciones dentro de Clientes, Creadores dentro de Cursos y Creadores, división de Marketing (`Vitrina y Portada`, `Correos`, `Promociones y Sorteo` con `Afiliados (en pausa)`), `Documentos legales` y `Sistema y versiones` en Ajustes, homologación de Categorías/Mensajes/Servicios/Reseñas/Equipo/Notificaciones/Entrega digital y ocultación de Promotores en Mi panel sin historial.
  - **Novedades en la Campana (`V1`):** resumen humano en `NotificationCenter` con descarte `/api/admin/version` y pill discreta de recarga en `AvisosDeVersion`, retirando la píldora fija del header y el hash del menú.
- **G-72 · Tema de lanzamiento GTA VI (Opción A) y Descripción inteligente en ficha de producto** (**hecha** en rc.117, 20/11; `estado/G-72.md`):
  - **Tema en el inicio (`Marketing → Lanzamiento`):** píldora en navegación (`PublicHeader` + `CategoryChips`), bloque Vice City o Azul Electro Shop arriba de `Destacados de la semana` (clases aisladas `.tema-*` en `globals.css`), logo oficial GTA VI sin cuadrícula falsa, `"Ya llegó a [Electro Shop]"` en una sola línea con `wordmark-blanco.png`, caja centrada con precio arriba, cambio PS5 ↔ Xbox con logos oficiales (`logo-ps5.png`, `logo-xbox.svg`), botones simétricos, modal de tráiler `youtube-nocookie.com` y fila de 4 productos + plantilla `Cargar plantilla GTA VI`. Cambio aditivo de 13 columnas `launchTheme*` en `company_settings`.
  - **Ficha de producto (`/productos/[id]`):** `lib/productos/descripcion.ts` + `ProductDescriptionCard` organizan secciones, viñetas resaltadas, `De un vistazo` (2×2) y `¿Cómo se canjea?` en una grilla `7/5` sin espacios vacíos.
- **G-71 · ElectroStudio 2.6.0 (Fases 1 y 2): correcciones críticas, pasos honestos, Paso 4 en 4 pestañas, móvil A y nuevo Home con Radar** (**hecha** en rc.116, 20/11; `estado/G-71.md`):
  - **Fase 1:** notificaciones sobre `Pasos` (`z-[var(--z-header)]`), popover móvil en `components/admin/Pasos` sin empujar contenido ni cortar el nombre del paso, pasos honestos (`tasa`/`felicitacion` omiten `Fotos`, nunca salta a `Publicar` ni avanza con Paso 1 incompleto), huella visual para cambios post-descarga, filtro digital + aviso en `Gift card`, rutas de Telegram actualizadas (`Ajustes → Avisos → Telegram`), selector de plantilla colapsado con `Opcion`, Paso 4 en 4 pestañas (`Texto`, `Fuente y estilo` en 2 columnas, `Color y fondo`, `Posición` con cruceta 1 px) + soltar y devolver textos fijos de la plantilla (C-271), y móvil Variante A (`Editar | Vista previa`, `Mover en lienzo` a pantalla completa con barra externa, doble toque en texto y cierre con Atrás).
  - **Fase 2:** nuevo `StudioHome` con Radar en vivo "Qué publicamos hoy (desde tu tienda)" (`/api/admin/studio/radar`), `BrandSettingsDrawer` en el Home, buscador/filtros con atajos directos, calendario `Semana` accionable (`+ Crear aquí` con `?fecha=`) y `Resultados` con KPIs + `Repetir fórmula`. **Siguen Fases 3 y 4:** C-274 (6 plantillas nuevas, 2.7.0) y C-275 (IA, 2.8.0).
- **G-70 · Reportes por prioridad y Ventas ordenadas con tablas cebra en gris neutro y píldoras vibrantes** (**hecha** en rc.115, 18/11; `estado/G-70.md`): Reportes con cabecera compacta, En vivo plegable, secciones en 5 botones `Filtros` alineados, cifras uniformes con `(i)` y dos gráficos arriba; las 5 pantallas de Ventas (Órdenes, Cotizaciones a lo ancho, Transacciones, Garantías y Gift Cards) con cabecera compacta, botones `Filtros` simétricos y tablas cebra en gris neutro puro (`#d4d4d4`/`#bdbdbd`, sin tinte azulado ni rayas verticales) en escritorio (`lg:`), caja con borde visible en "Notas internas" del detalle de orden y vibración suave cada 3,6 s únicamente en píldoras de estado pendiente (`warning`) dentro del panel admin.
- **C-302 · Mi panel anima a ganar boletos** (**hecha** en rc.114, 18/11; `estado/C-302.md`): sin boletos, "Aún tienes N días para ganar boletos" con las vías y el boleto de muestra; con boletos, las vías en píldoras. Puntos ES va en blanco mientras dura el sorteo.
- **C-297 · El sorteo que vende** (**hecha** en rc.111, 18/11; `estado/C-297.md`; los números en §7.2): comprar vale más ($5 → 2, cada $50 → 5), el producto estrella de la semana (cualquier producto, +10 por unidad, se elige en el tablero) y las reseñas (1 cada una). /sorteo más corto, el sello en la tarjeta, la ficha y el carrito dicen cuántos boletos da la compra. **Queda:**
  - en el teléfono, los tres caminos en pestañas (unos 500 px menos; ofrecido, sin decidir);
  - el correo "tus boletos se multiplicaron" a quienes ya participaban (se puede con Marketing → Campañas);
  - el flyer del producto estrella en ElectroStudio y los boletos en el checkout.
- **C-212 · El sorteo de la PlayStation 4** (**hecha**, rc.37, pedido de Andrés del 13/11; los números en §7.2): `/sorteo`, la tarjeta en Mi panel y Marketing → Sorteo. Boletos por compra de USD 10 o más y por invitar a 2 amigos; el sorteo, una sola vez, después del cierre. Dos tablas nuevas. `estado/C-212.md`.
  - **Después del deploy:** armarlo en el panel con la foto de la consola y encenderlo; el 20/12, "Sortear ahora".
  - **Sin pedir:** un correo automático al ganador, una franja del sorteo en el inicio y su flyer en ElectroStudio.
- **C-216 · Sin píldoras ámbar** (**hecha**, rc.41, Andrés, 13/11: "las detesto, se ven demasiado genéricas"; eligió la A): lo que alguien tiene que hacer va en un sello azul noche con el ícono en cian, en todo el panel y en Mi panel (§1.1 y §1.8). `estado/C-216.md`.
  - **Los avisos en bloque también molestaban:** pasaron al azul claro con C-226.
- **C-226 · Ningún contenedor ámbar** (**hecha**, Andrés, 14/11: "ese color de contenedor ámbar lo detesto, está en todos lados"; eligió el azul claro de la tienda). La regla quedó en §1.1, §1.7, §1.8, `CLAUDE.md` y `GEMINI.md`, y se pasaron 24 archivos, el aviso compartido del panel (42 usos) y la caja de aviso de los correos. `estado/C-226.md`.
  - **Quedan, porque la regla los permite:** los textos sueltos en ámbar ("Te faltan Bs. 120", "Verifica tu pago"), las estrellas y su barra, y la etiqueta "Oferta del día".
- **El reset de `app/globals.css` (hallado en C-226):** `* { box-sizing: border-box }` está fuera de `@layer`, así que le gana a las utilidades y `box-content` de Tailwind no funciona en ninguna parte. Tailwind ya trae ese reset: moverlo a `@layer base` lo arregla. Toca toda la tienda, así que va con una revisión visual completa. Prioridad baja.
- **C-219 · Los correos de la tienda** (**hecha**, rc.47, 14/11; decisiones en §7.2): el marco nuevo (la maqueta C), los 26 correos que ya salían y los 19 que faltaban; la vista previa con los 54 (`estado/C-219.md`, `AUDITORIA_CORREOS.md`).
  - **Sigue** ("Sale el lunes 16" en el correo de la compra ya está, con C-234):
    - responder un mensaje sin el borrador de Claude también con la plantilla (hoy abre el correo personal);
    - el carrito abandonado, que necesita guardar el carrito;
    - "Tu factura", desde el 19/04/2027 con Contabilidad;
    - el resumen de Puntos ES.
- **C-227 · Los correos al aliado comercial** (**hecha**, rc.55, 14/11; decisiones en §7.2 y el flujo en `PROPUESTA_C227.md`): el contacto del proveedor en el panel; la bienvenida, el aviso de venta, la página firmada para "Lo estoy preparando" y la guía, el recordatorio (cron diario) y la cancelación. `estado/C-227.md`.
  - **Falta:** probarlo con la ferretería de verdad (cargar su correo y enviarle la bienvenida) y seguir su primera venta.
- **C-234 · Cuándo sale cada pedido** (**hecha**, rc.52, 14/11; decisiones en §7.2 y las reglas en `PROPUESTA_C234.md`): el calendario en `lib/horarios` (corte, sábado, feriados y días del panel) y la fecha de salida en la ficha, el carrito, el checkout, el correo de la compra y Mi pedido. `estado/C-234.md`.
  - **Si el equipo quiere otro plazo por proveedor** (hoy, un día hábil para todos): `fechaDeSalida` ya lo recibe; faltaría guardarlo en `suppliers`.
- **Haiku en el panel** (Andrés eligió 5 de las 7 ideas el 13/11). Esfuerzo alto para lo que se espera en pantalla; el máximo, solo para trabajos de fondo. La base común está en `lib/ia/claude.ts` y las reglas del texto en `lib/ia/texto.ts` (C-213).
  - **A · El resumen del cliente en su ficha** (**hecha**, C-213, rc.38): la pestaña Resumen con lo que hay que atender y cómo compra, y a pedido el resumen de Claude con qué ofrecerle. De paso, "Total gastado" ya no suma lo pendiente ni lo cancelado. `estado/C-213.md`.
    - **Probada con un Claude simulado:** la clave del 13/11 da 401. Falta una clave nueva (en el servidor y aquí) y probarla con el modelo de verdad.
  - **B · Las consultas y los "Solicitar producto"** (**hecha** la parte de la tienda, C-215, rc.40): Claude pone la urgencia, de qué trata y por qué, y en las solicitudes si ya está en la tienda. Se guarda en la base y lo nuevo se revisa solo al llegar. `estado/C-215.md`.
    - **La lista de la ferretería** (**hecha**, C-218, rc.43): "Lo tiene <proveedor>", con su código y existencia.
  - **C · Campañas de correo** (**hecha**, C-217, rc.42): "Armar con Claude" en el editor. Del objetivo al asunto y el texto, con hasta 4 productos reales; la foto, el precio y el enlace los pone la tienda. `estado/C-217.md`.
  - **D · Respuestas a clientes** (**hecha**, C-214, rc.39): "Redactar con Claude" en cada mensaje, con su orden, los productos que nombra y el flete de ZOOM a su ciudad. Una orden ajena no se usa, y sin el teléfono de su cuenta no se ofrece WhatsApp. `estado/C-214.md`.
  - **F · El catálogo de la ferretería** (**hecha**, C-218, rc.43; Andrés eligió guardar su lista en la base): la lista completa de cada proveedor queda guardada al subirla, y "Proponer con Claude" propone la categoría y el nombre de todo lo nuevo, guardado y sin repetir. `estado/C-218.md`.
    - **Pendiente:** probarla con la clave nueva en unos 40 códigos antes de correr los 3.114, y volver a subir la lista de la ferretería después del deploy.
- **C-208 · Videos de creadores, fase 1** (pendiente; plan maestro de Andrés del 13/11): el equipo carga videos de TikTok y YouTube (Instagram como enlace) y salen en la ficha y en el inicio, con el código del promotor. Una tabla nueva (aditiva), una pantalla en Marketing y la revisión semanal de los enlaces. Las fases 2 y 3 esperan sus decisiones.
- **C-206 · La regla de anchos en todo el panel y en la web** (pendiente, sigue a C-205): las páginas que se centran angostas dentro del marco y dejan un hueco junto al menú (Configuración, Equipo, Seguridad, Notificaciones, Cotizaciones y Marketing), los campos cortos estirados y las píldoras de filtro sin ícono. Una por una, con capturas a 360, 768, 1024 y 1440 px. El asistente de productos puede pasar a `Pasos`. Desde el 14/11 también pasa cada pantalla a las reglas de §1.9 (C-220). **Configuración, Equipo y Seguridad pasaron al plan de `AJUSTES.md`** (18/11: C-290, C-291, C-293 y C-294) y Cotizaciones ya va a lo ancho (G-70); aquí quedan Notificaciones (la bandeja), Marketing y la web.
- **El plan de crecimiento del 14/11** (C-220, `estado/C-220.md`; el equipo eligió lo recomendado viendo las maquetas, §7.2). En este orden:
  - **C-221 · El sorteo por pasos** (**hecha**, rc.45, 14/11; `estado/C-221.md`). Sin cambio de base. Los textos para Google, el lema y el sorteo de Navidad van en el SQL de datos de su bloque.
    - Crearlo en 4 pasos: el premio, cómo se gana, las fechas y "Revisar y publicar", con la vista previa de /sorteo y de Mi panel.
    - La foto se sube o se elige de la tienda.
    - Después, su tablero: el estado, la línea de tiempo con "hoy", los números con su ícono y las acciones a la vista.
    - Un cambio muestra antes → después y cuántos boletos cambian. Sortear, en 3 pasos.
    - `Pasos` recibe un ícono por paso (opcional: lo de hoy sigue igual).
  - **C-222 · "Desde Aragua" y el filtro de ubicación** (**hecha**, rc.46, 14/11; `estado/C-222.md`). Dos columnas nuevas, aditivas. Queda el correo de confirmación, que hace C-219 con `paqueteDesde` de `lib/origen.ts`.
    - "Desde Aragua" o "Desde Portuguesa", con el ícono de ubicación, en la tarjeta de todo lo físico. La ciudad va en la ficha.
    - El filtro "Desde dónde sale" en el catálogo (`?desde=`), con su cuenta.
    - La misma frase en "Calcula tu envío", el carrito, el pago, el detalle del pedido y el correo de confirmación (este, con C-219).
    - El estado del proveedor, en una columna nueva (aditiva), con el estado de su ciudad de ZOOM.
  - **C-225 · Los textos para buscadores** (**hecha**, rc.48, 14/11; `estado/C-225.md`).
    - El lema "Todo lo encuentras con nosotros.".
    - La ficha para Google como tienda ("Store"), no "ElectronicsStore".
    - llms.txt, el título oculto del inicio y la descripción de /productos, armados con los departamentos que tienen productos.
    - Los textos de reserva, sin "tecnología" donde no corresponde.
    - El título y la descripción los cambia el equipo en Configuración → SEO (`SIGUIENTE.md` §3).
  - **C-241 · El checkout por pasos** (**hecha**, rc.53, 14/11; `estado/C-241.md`; el equipo eligió la A, un paso a la vez, y pagar al final; lo pidió el equipo el 14/11: "justo en el checkout necesitamos, como te comenté, las reglas: crear un breadcrumb").
    - Hoy es una sola página larga (Entrega, Método de pago, Notas, Información de contacto y Resumen) con tres píldoras generales arriba (`CheckoutSteps`: Carrito · Pago · Listo).
    - Pasa a §1.9: los pasos de `Pasos` con su ícono (Entrega, Tus datos, Pago, Revisar y pagar), "Siguiente: …" con el motivo si falta algo, el resumen del pedido al lado como vista previa y, en el teléfono, "Paso N de M" con la barra.
    - **Primero las maquetas,** con datos reales y en las variantes posibles (pasos de a uno, o la misma página con los pasos marcándose al avanzar), para que el equipo elija.
    - **Es dinero:** no cambia ningún cálculo del servidor. Se prueban el caso normal y el manipulado, y nada que hoy se ve o se puede hacer desaparece (el inventario del método de `archivo/CHATGPT.md` §4).
  - **Volver atrás con `deploy.sh` cuando la base creció** (pendiente; salió de la subida de rc.53 del 14/11):
    - `git reset --hard <versión anterior>` y `deploy.sh --sin-pull` se paran en el paso 2: ven `DROP` de las tablas y columnas que agregó la versión nueva, y la tienda sigue como está.
    - Falta una opción (`--volver`) que compile igual cuando lo único distinto sea lo que agregó la versión nueva, sin aplicarlo nunca a la base. Hasta entonces, cada bloque dice "avisa a Claude".
  - **C-246 · El destino claro para la guía y los datos fiscales del proveedor** (**hecha**, rc.60, 15/11; `estado/C-246.md`): "Envíelo a" en el correo y la página del proveedor, sus datos fiscales (razón social, RIF y domicilio) y hasta 3 correos de despacho.
    - **Falta:** cargar los datos de Ferrecla en el panel después del deploy (`SIGUIENTE.md` §2, prueba 8) y decidir cuándo se le envía la bienvenida.
    - **Para C-237 (compras):** el proveedor y su RIF pueden leerse de `suppliers` (`legalName`, `taxId`).
  - **C-251 · Mi panel revisado a fondo** (**hecha** la primera parte, rc.69, 15/11; `estado/C-251.md`; lo hizo un agente aparte): las fallas, la seguridad de la API del cliente y lo nuevo que no le había llegado ("Sale el… desde Aragua", "Dejar mi reseña", cómo canjear cada código, el certificado del curso). Queda:
    - **Hecha C-251b** (rc.71; `estado/C-251b.md`): los arreglos del kit que no eran fallas (los sellos llenos, sin ámbar, el aviso con su placa, los filtros en píldoras, `Opcion` en Direcciones y el perfil hasta `max-w-3xl`).
    - ~~**Tres decisiones del equipo**~~: **decididas y hechas en C-265** (rc.83): Mis pedidos en dos columnas, la garantía solo de lo físico (los códigos van por WhatsApp; el servidor lo exige) y "Solo tú los ves" y "Si no funciona, te ayudamos" en Mis códigos.
    - Pagar un pedido "Por pagar" desde Mi panel no existe; solo nace así lo que arma el equipo. Si se quiere, es una tarea aparte.
    - La dirección muy corta: la pantalla pide 10 letras y el servidor acepta menos.
    - **Mis pedidos sin páginas** (visto en C-267): trae todos los pedidos de una vez. Para un cliente normal no pesa; con cientos de pedidos convendría paginar.
  - **C-253 · El sorteo, más atractivo** (**hecha**, rc.72, 15/11; `estado/C-253.md`; el equipo eligió viendo las maquetas):
    - el banner de `/sorteo` (la C2: la foto limpia y "Lo que trae" en una franja abajo);
    - la bandera del inicio (la A1, con el logo de PS4);
    - el paso "Lo que trae" del panel y el aviso de marcas.
    - **Falta:** después del deploy, cargar en el panel el premio con el paréntesis, lo que trae, el sello y "PS4" (`SIGUIENTE.md` §2). El aviso de marcas conviene que lo mire el abogado, con lo de A4.
  - **C-255 · "Cómo participar" en /sorteo, con íconos** (**hecha**, rc.73, 15/11; `estado/C-255.md`; el equipo eligió la B de las maquetas):
    - los tres pasos por un camino: la cuenta gratis, los dos caminos para ganar boletos (comprando primero, e invitando) y el resultado, con tus boletos al lado;
    - "Lo que más nos preguntan" (7) y los íconos que entran una vez;
    - en el banner, el logo corto de PS4 donde dice "Sony" y el de ZOOM;
    - el camino de registro: el correo vuelve a `/sorteo` y la sesión se entera de la activación.
    - **Falta:** las pruebas en producción (`SIGUIENTE.md` §2).
    - **Decidido y hecho en C-256** (rc.74, `estado/C-256.md`): el recorrido de bienvenida ya no sale en `/sorteo`, y se usa una sola palabra, "activar la cuenta".
  - **C-257 · El kit de onboarding de toda la tienda** (hecho; el equipo eligió la A, "Chispa te guía", y aprobó el video; `estado/C-257.md`, reglas en §1.11):
    - **Hecho:**
      - el recorrido de bienvenida rehecho;
      - la hoja "Así funciona" en `/sorteo`, `/checkout` y Puntos ES;
      - la bienvenida de una cuenta sin activar dice primero que la active desde el correo.
    - **La medición la hizo C-258** (`estado/C-258.md`).
    - **Hecho en C-260** (rc.78, `estado/C-260.md`), de los lugares que midió C-258:
      - "Ver carrito" en el aviso de "Agregar", con el carrito que salta;
      - "Baja hasta el final para firmar" en los términos, y la firma de muestra;
      - "Voltear tarjeta" como el botón principal en Mis códigos;
      - las misiones de Mi panel, con "¿Cómo funciona la tienda?" como la hoja.
    - **La garantía** la resolvió C-261.
    - **Quedan ideas chicas** que no traban ningún camino (`estado/C-260.md`): se hacen cuando se toque cada pantalla.
  - **C-258 · El estrés de cada camino del cliente** (**hecha**, rc.75, 15/11; `estado/C-258.md`): la medida (`scripts/e2e/estres-caminos.ts`, 13 caminos en el teléfono y la computadora) y los arreglos. Estrés 1945 → 1697 y errores 30 → 0. Queda:
    - **Para decidir:**
      - **Decididas y hechas en C-261** (rc.77, `estado/C-261.md`):
        - solicitar producto pide la cuenta antes del formulario;
        - la garantía abre en "Nueva" o en tus solicitudes;
        - la recarga ya no pregunta "¿Estás seguro?".
      - Después de cambiar la contraseña hay que entrar otra vez: ¿entrar solo?
      - `/api/customer/discount-requests` (los descuentos de antes de C-102) se pide en cada checkout: quitarlo cuando no quede ninguno vigente en producción (una consulta lo dice).
      - `/favicon.ico` da 404 en producción para quien lo pide directo: un `favicon.ico` con el ícono de la tienda.
      - La sesión se pide en el navegador antes que todo lo demás (3 o 4 niveles en cada carga con sesión). Pasarla desde el servidor haría dinámicas todas las páginas: decisión técnica para más adelante.
    - **Del carril de Gemini** (con el sí del equipo):
      - `/canjear-gift-card` no tiene título propio: la pestaña dice el de la portada (Mi panel ya lo tiene desde C-265).
      - `/cursos`, `/cursos/[slug]` y `/servicios` no tienen `<main>`.
      - La recarga (`RechargeModalV2`) y la firma (`SignDocumentModal`) piden dos veces los términos de los Puntos ES.
    - **Menor:**
      - al registrarse, la página alcanza a pedir la sesión, el carrito y los avisos antes de recargar (3 pedidos que se pierden);
      - si se toca "Firmar" en el instante en que termina el trazo, la firma dice "un trazo completo".
  - **C-262 · Los amigos invitados y los boletos, más claros** (**hecha**, rc.80, 15/11; `estado/C-262.md`; las preguntas del equipo: "¿cómo sabe el cliente cuántos boletos tiene?, ¿cómo sabe si los amigos le aceptaron o le hace falta un amigo de su link?"): "Invitando amigos" en `/sorteo` con el par, cada amigo y su sello y el recordatorio por WhatsApp; la línea de los amigos en Mi panel; los avisos en la campana; el amigo que entró con Google avisa al agregar su teléfono.
    - **Decidido y hecho en C-264** (rc.81, `estado/C-264.md`): el amigo repetido (la misma persona con dos cuentas) cuenta para quien lo invitó primero, y cada pantalla lo dice desde ya. Un solo reparto para la pantalla, la lista y los avisos. Falta que el abogado vea la línea nueva de la base 4, junto con la base 6 de C-254 (A4).
  - **C-263 · El boleto épico animado y el flyer para compartir** (**hecha**, rc.82, 15/11; `estado/C-263.md`; el equipo eligió el boleto A, "el talón", y el flyer F1, "Mis boletos", viendo las maquetas): un boleto por cada boleto, con el correo tapado y su código estable, en Mi panel, `/sorteo` y el correo; el flyer de 1080 × 1920 con el QR y el enlace corto `/s/<código>`; "Ganó el boleto F3E-XEP de an***" al sortear.
    - **Falta, en un teléfono de verdad** (las pruebas del deploy): "Compartir" hacia WhatsApp Estado, Instagram Historia (el sticker «Enlace» con el enlace copiado) y TikTok.
    - **Falta, el 20/12:** ver en el panel del sorteo el código del ganador.
    - ~~**C-265** acomoda en Mi panel los boletos y la tarjeta de Puntos ES~~: hecha (rc.83). Mientras se ven los boletos, Puntos ES va en blanco.
  - **C-265 · Mi panel rediseñado** (**hecha**, rc.83, 15/11; `estado/C-265.md`; el equipo eligió lo recomendado en las 6 preguntas, viendo las maquetas en `~/.cache/electroshop-trabajo/c265/index.html`): la A (tarjetas en rejilla), sin el marco blanco, el menú de arriba abajo, una pieza fuerte en el inicio, WhatsApp en la cabecera, lo compacto y lo agrupado, la garantía solo de lo físico y los sellos de Mis códigos. Queda:
    - **En un teléfono de verdad** (las pruebas del deploy): el menú, la cabecera con WhatsApp y las ventanas de la recarga y la firma.
    - **El aviso de cookies sobre Mi panel** se probó con su capa, no visto: la tienda de prueba no tiene Google ni Meta configurados y el aviso no sale. Verlo en producción con el cajón del teléfono abierto.
    - **Promotores** conserva su presentación centrada (no estaba en las maquetas): si el equipo la quiere como las demás, es otra pasada.
    - **"Para ti"** (C-201) sigue esperando sus maquetas; con el sistema de C-265 iría después de "Pedidos en curso", en dos columnas.
  - **C-254 · La semana del ganador** (**hecha**, rc.79, 15/11; `estado/C-254.md`; el equipo eligió lo recomendado en las 7 preguntas, viendo las maquetas; el equipo, 15/11: "al terminar el sorteo, que la bandera permanezca una semana más mostrando quién ganó y un video de testimonio o una imagen de la persona"). Lo que se pidió y quedó hecho:
    - **La bandera, por etapas:**
      - abierto: "¡Gánate una PS4!", lo de C-253;
      - cerrado, esperando el resultado: "Resultado el 20 de diciembre";
      - sorteado, durante 7 días: "¡Ya hay ganador!", con la foto de la persona y su premio;
      - pasada la semana, desaparece.
      - Si la entrega se publica días después del sorteo, los 7 días cuentan desde que se publica.
    - **En `/sorteo`, "La entrega":** la foto, el video y el nombre como la persona quiera salir ("María G., de Barquisimeto").
    - **En el panel, en el tablero del sorteo ya hecho, "Publicar la entrega":**
      - la foto se sube;
      - el video va a YouTube (oculto o Short), y aquí se pone su enlace, como los demás videos de la tienda;
      - una casilla obligatoria: "La persona aceptó salir en la tienda". Sin ella, solo el correo tapado, como hoy.
    - **La base:** columnas aditivas en `sorteos` (el nombre que se muestra, la foto, el video, el permiso y cuándo se publicó).
    - **Queda:**
      - la base 6 nueva de `/sorteo` (la publicación con el permiso de la persona), para el abogado junto con A4;
      - los otros videos de la tienda (el inicio, los cursos y Servicios) leen YouTube cada uno a su manera: pasarlos a `lib/youtube.ts` cuando se toquen. Cursos y Servicios son del carril de Gemini.
  - **C-252 · El curso nuevo y las fotos de Servicios, validados** (**hecha**, rc.70, 15/11; `estado/C-252.md`): las dos fallas del servidor que anotó C-249e.
  - **C-250 · Las categorías y la gift card impresa, con el kit** (**hecha**, rc.66, 15/11; `estado/C-250.md`; el equipo eligió lo recomendado en las dos preguntas de C-249b).
  - **C-247 · La foto del premio del sorteo** (**hecha**, rc.59, 15/11; `estado/C-247.md`; el equipo eligió la A, sobre el azul y más grande). La foto se sube desde el panel.
  - **C-243 · El kit de marca** (**hecha**, rc.57, 15/11; `estado/C-243.md`; el equipo eligió la paleta A viendo las maquetas: solo los dos azules del logo, §1.0).
    - **C-245 · El panel entero con el kit** (**hecha** la parte mecánica, rc.61, 15/11; `estado/C-245.md`; lo hizo un agente aparte). El inventario de las 43 pantallas y los arreglos de 14 módulos, incluida Marketing a lo ancho (lo marcó C-244). Queda:
      - **Las dos decisiones, tomadas** (el equipo, 15/11: la A y la A, §7.2): las hace **C-249** (`estado/C-249.md`).
        - **Hecha la parte a** (rc.63): los filtros en píldoras de Órdenes, Transacciones, Mensajes, Cursos, Trabajos realizados, Creadores y ElectroStudio.
        - **Hecha C-249b** (rc.64; `estado/C-249b.md`): la oferta o el cupón y las gift cards impresas, por pasos en su propia página, con el marco `components/admin/Asistente`.
        - **Hecha C-249c** (rc.65; `estado/C-249c.md`): el método de pago y la categoría. De paso, Zinli ya se puede guardar (pedía el teléfono y no el titular que exige el servidor).
        - **Para decidir:** el color de una categoría solo se ve en el panel y sus colores están fuera del kit (`estado/C-249c.md`).
        - **Hecha C-249d** (rc.67; `estado/C-249d.md`): la campaña de correo (con "Armar con Claude" al principio y el correo de `renderCampana` en un iframe sin scripts) y el promotor (el servidor revisa el código y cuenta las comisiones por acreditar, `POST /api/influencers/vista-previa`).
          - **Queda de C-249d:** "Revisar" una solicitud para ser promotor sigue en su ventana (aprobar o rechazar, con el código y los %). Si el equipo la quiere por pasos, se lleva al mismo asistente.
        - **Hecha C-249e** (rc.68; `estado/C-249e.md`): el curso y el trabajo de Servicios, con las fotos que se suben en lugar de pegar la dirección. Los 8 formularios van por pasos.
          - **Queda de C-249e:** `POST /api/admin/courses` (el alta de un curso) no valida lo que recibe: un precio negativo entra (201). El cambio (`PATCH`) sí valida. El panel ya no deja escribirlo; falta que el servidor valide el alta con `adminCoursePatchSchema` (no se hizo: la tarea no cambiaba las APIs que guardan).
          - **Queda de C-249e:** `/api/admin/service-videos` guarda las direcciones de las fotos sin validarlas (solo el video). El panel ya solo sube fotos; falta que el servidor acepte solo las de `/api/uploads/` o https.
        - **La hoja impresa de las gift cards** dice "Se activa al pagar en caja" en ámbar, como texto suelto sobre la tarjeta física: si el equipo lo quiere en azul, es una línea de `gift-cards/_components/hoja.ts`.
      - **Los botones compartidos con tamaño cambiado** (`h-9 px-3 text-xs`) se quedan de 44 px, que es el toque del teléfono (`estado/C-249.md`).
  - **C-248 · Dos botones de Contabilidad con la regla del "!"** (**hecha**, rc.62, 15/11; `estado/C-248.md`): el tacho de "Quitar el renglón" y el verde de "¡Copiado!" en la orden. Lo demás de Contabilidad ya cumplía.
  - **C-244 · La vista previa de los correos, fija mientras se recorre la lista** (**hecha**, rc.58, 15/11; `estado/C-244.md`; el equipo lo vio en producción: el marco salía bajo, con su propio scroll, y quedaba un espacio en blanco).
  - **C-242 · Facturas, ordenada, y la tarjeta de opción** (**hecha**, rc.56, 14/11; `estado/C-242.md`; el equipo eligió la A y la tarjeta con el círculo para todo el panel, §1.10).
    - **Pendiente:** las pantallas que usan `adminChoice` con su propia disposición se ven bien y pasan a `Opcion` cuando se toquen. C-245 pasó Descuentos y la tasa de Configuración, los filtros de Productos y Legal pasaron a `Filtros`, Reportes pasó a píldoras en G-70 y ElectroStudio pasó a `Opcion` en G-71. Quedan Equipo y la Lista del proveedor (casillas de varias) (las direcciones de Mi panel, hechas en C-251b).
  - **Lo que queda de ámbar y de píldoras claras en la tienda** (pendiente; salió del checkout el 14/11, con la regla de §1.1 y §1.8):
    - letras ámbar en una veintena de archivos (35 usos): cursos, gift cards, servicios, recargas, firma de documentos, inicio de sesión. Las estrellas y un "Quedan 3" se quedan;
    - píldoras en verde claro con letra verde: la gift card válida, el certificado, el panel del creador y el sello de la cotización (Mis cursos y Mis códigos, hechas en C-251 y C-251b).
  - **C-223 · El aviso de cookies** (**hecha**, rc.49, 14/11; `estado/C-223.md`). Sale cuando se pongan las claves de Google y del píxel. El texto de la política espera al abogado (A4).
    - "Solo las necesarias" y "Aceptar", del mismo tamaño, abajo; "Preferencias de cookies" en el pie.
    - Google en modo sin cookies hasta el sí (Consent Mode); el píxel, solo con el sí.
    - La medición propia, sin la IP completa.
    - La política nombra todo lo que se guarda (para el abogado, A4).
  - **C-224 · Lo que nos hace únicos** (**hecha**, rc.51, 14/11; `estado/C-224.md`).
    - "Por qué comprar en Electro Shop" en lugar de "Compra con confianza": precio y envío claros, Pago Móvil confirmado por el banco y la tienda con taller propio (14 años en Portuguesa).
    - Cada uno se repite donde se decide la compra: la ficha, el carrito, el pago y el pie.
    - Servicios pasa de "más de 10 años" a 14.
- **C-198 · Variantes de color, talla y versión** (aprobada el 10/11, la propuesta recomendada; después de C-199 y C-200): familias de productos. Cada variante es un producto (su código, existencia, precio, fotos y enlace); la familia los une para el selector de la ficha y una sola tarjeta en el catálogo ("Elegir color"). El carrito, las órdenes y la existencia no cambian. El panel agrupa con "Agrupar como variantes" desde la lista.
- **C-199 · El envío desde el proveedor** (**hecha**, rc.32, 12/11, junto con "Calcula tu envío" en la ficha y el carrito; `estado/C-199.md`). Decidida el 10/11; el plan de abajo es el que se siguió. Antes, la tienda calculaba todo como si saliera de Guanare (ZOOM 43) y ofrecía retiro y delivery en Guanare para todo. La ferretería despacha y envía sus pedidos desde La Victoria (ZOOM 244).
  - **El proveedor:** "Despacha él mismo desde [ciudad de ZOOM]", con la lista de ciudades de `ciudadesZoom()`. Sus productos son solo envío.
  - **La ficha:**
    - "Se envía desde La Victoria, Aragua", con el flete de referencia desde su ciudad al centro y al más lejos. `tarifaZoom` hoy fija `ciudad_remitente` a Guanare: recibe el origen. La tarifa se guarda en memoria.
    - Sin "Retiro en tienda" ni "Delivery en Guanare".
  - **El checkout:**
    - Si el carrito lleva algo del proveedor, solo ZOOM o MRW. El servidor rechaza retiro y delivery (caso manipulado).
    - Un carrito mixto dice "Tu pedido llega en 2 paquetes", con el flete de referencia de cada uno y su origen.
  - **El dinero** (`calculateOrder` en `lib/pricing.ts`, una sola fuente para el servidor y el checkout):
    - **El embalaje se cobra en cada paquete** (Andrés, 10/11: "igual para los dos"). Con empaques configurados (C-153), cada paquete arma el suyo, y el embalaje gratis desde un monto vale igual para los dos.
    - **El envío gratis** (por producto o por monto) **vale solo para el paquete de Guanare.** El de la ferretería va siempre con cobro a destino: lo paga el cliente al retirar (Andrés, 10/11).
  - **La orden** guarda sus paquetes: el origen, los productos y la guía de cada uno. Hoy hay un solo `trackingNumber`.
    - **Panel:** cada paquete con su "Copiar datos para la guía" y su número de guía. En el de la ferretería, el aviso para pasarle el pedido.
    - **Cliente:** las dos guías con su rastreo; el cron de seguimiento mira las dos.
    - **Correos:** "llega en 2 paquetes".
  - **Base (aditiva):** la ciudad de despacho en `suppliers` y los paquetes de la orden (una tabla `order_packages` o un JSON en `orders`; elegir al empezar).
  - **Pruebas:**
    - Casos normales: solo de Guanare, solo de la ferretería y mixto, cada uno con y sin embalaje gratis y envío gratis.
    - Casos manipulados: retiro y delivery con un producto de la ferretería, y el embalaje y el total que manda el navegador.
    - El checkout a 360 y 1440.
    - La prueba de humo.
- **C-200 · El departamento Ferretería** (decidido el 10/11): una categoría madre "Ferretería" con las suyas adentro; el inicio sigue siendo de tecnología, con una sola vitrina de ferretería y un acceso en la franja. Hoy la tienda no usa las subcategorías (`parentId` existe pero nada lo lee). Va antes de publicar los productos de la ferretería.
- **La carga de los 60 productos de la ferretería** (12/11: pasó a los 70, sin pinturas; ver el pedido del 12/11): el archivo (80 códigos, con categoría, marca, peso y medidas estimados) está en la carpeta de proveedores de Andrés, fuera del repositorio. Se sube con Productos → Más → Lista del proveedor, con "Su lista trae el IVA incluido" marcada y sin descuento, junto con su listado de existencia. **Fotos (decidido el 10/11): solo las del fabricante**, buscadas en los sitios oficiales de cada marca y nombradas por código para "Fotos por código". **Esperan el modelo exacto de cada producto:** su lista no lo trae, y la búsqueda del 10/11 encontró al menos cuatro desmalezadoras Daewoo de 52 cc distintas. El archivo de los 60 trae la columna para llenarlo. Falta confirmar con ZOOM y MRW si llevan pintura con solvente. **Los 80 nombres se corrigieron el 10/11:** llevan todo lo de su lista y nada más (antes faltaban modelos y había tres datos cambiados), y la columna "Revisar antes de publicar" trae 22 preguntas para la ferretería.
- **De paso (C-196):** la búsqueda de la tienda (`buscarEnCatalogo`) lee todos los productos publicados para comparar en memoria. Con unos miles anda bien; si lo publicado pasa de 10.000, llevarla a la base como la del panel.

**Pedido del 10/11 (Andrés), mientras se espera lo de la ferretería:**
- **C-201** (**hecha**, rc.26): el inicio de Mi panel sin errores y más claro. `estado/C-201.md`. Quedan:
  - ~~En el teléfono, el botón de WhatsApp tapa el final de las tarjetas del panel~~: hecha en C-265 (va en la cabecera).
  - "1 a 2 días hábiles" en Garantía, a confirmar con los términos (A3).
  - "Para ti" en el inicio del panel: maquetas con datos de producción para que Andrés elija.
- **C-202** (**hecha**, rc.27): los nombres de producto bien escritos (la regla de §7.2), la columna "Nombre en la tienda" en la Lista del proveedor, el aviso del asistente, y renombrar ya no rompe el enlace (la dirección vieja responde 308). `estado/C-202.md`. Quedan:
  - **Los 14 productos publicados:** la propuesta está en `estado/C-202.md` y espera el OK de Andrés. Se renombran después de subir rc.27.
  - **Los de la ferretería:** las 28 preguntas y los modelos a confirmar van a la ferretería. Con el modelo exacto, el nombre se completa con el del fabricante.
- **C-200** (**hecha**, rc.28): el departamento Ferretería, con las maquetas que eligió Andrés. `estado/C-200.md`. Quedan:
  - ~~La línea "Sale desde La Victoria" en cada tarjeta~~: hecha en C-199.
  - Antes de crear los productos de la ferretería, correr en producción `scripts/ferreteria-departamento.ts --aplicar`, que crea las categorías.
- **Pack de íconos v1.2** (10/11, en C-200): los 10 de ferretería, redibujados de la tanda que generó Andrés. La página para Luis está en `ElectroShop Brand/Pack de íconos/iconos-electro-shop-v1.2.html`.
- **"Para ti" en Mi panel** (Andrés eligió la V1 el 10/11): cuatro tarjetas por motivo, después de "Pedidos en curso" (volvió a haber, bajó de precio, va con lo que compraste, lo viste hace poco). Maqueta privada "Para ti en Mi panel". Lo que pide para funcionar está en su página: el precio y la existencia del favorito al marcarlo, una regla de complementos por categoría y los vistos en el navegador del cliente.
- **Plan "Electro Shop lo tiene todo" con ElectroStudio** (10/11): documento privado, más sus maquetas de flyers.
  - Cuatro plantillas nuevas, cada una con su animación de 7 s: Lo tiene todo, Departamento, Arma tu proyecto y ¿Sabías que también…?
  - Calendario del 11/11 al 31/12, con el lanzamiento de Ferretería tentativo la semana del 23/11.
  - Las plantillas esperan que Andrés elija sus maquetas.

**Pedido del 11/11 (dos errores de la consola, desde la cuenta de Andrés):**
- **C-203** (**hecha y en producción**, rc.29): una pestaña abierta antes de un deploy se recarga entera al navegar, en vez de mezclar las dos versiones (el `TypeError` de Categorías del panel y los 404 de `/categorias`); el deploy sigue sirviendo 7 días los archivos de las versiones anteriores. De paso, las miniaturas de YouTube de `/servicios`. `estado/C-203.md`. Queda:
  - ~~Comprobar en producción que un pedido del router sin versión responde 204~~: comprobado el 12/11 (`HISTORIAL.md`). La prueba con una pestaña abierta durante un deploy va en el bloque de rc.30.
  - Si se actualiza Next: la prueba de humo comprueba que navegar por dentro no recarga la página. Si falla, el guion de `lib/version-build.ts` ya no llega a los pedidos del router.

**Pedido del 12/11 (Andrés): la carga masiva, completa, y los 70 de la ferretería sin pinturas.** La ferretería respondió las preguntas de los modelos (el .docx de Andrés, fuera del repositorio). Las pinturas quedan fuera porque ZOOM y MRW no las llevan (§7.2).
- **C-204** (**hecha**, rc.30): la carga masiva con las cinco respuestas de Andrés. `estado/C-204.md`.
  - El Excel y las fotos juntos.
  - Lo que no se envía, marcado y sin crear.
  - "Sugeridos".
  - La columna "Modelo".
  - El paso 5: la lista de control, "Completar con la web" en lote y "Publicar los listos".
  - **C-204b** (**hecha**, rc.31, 12/11): "Motobomba a gasolina" se marcaba como gasolina. Después de "a", "para" o "P/" la palabra no cuenta, y "Sí se envía" deja pasar un producto. De una carpeta solo se toman las fotos (los `.csv` de trabajo se leían como su lista). `estado/C-204b.md`.
  - Quedan:
    - **Publicar los de la ferretería:** ya se puede con C-199 (rc.32), después de elegir en la Lista del proveedor "Él mismo, desde La Victoria".
    - Probar a mano la primera vez elegir o soltar la carpeta "Fotos del fabricante": Firefox no deja hacerlo desde una prueba.
- **Los 70 de la ferretería** (archivo fuera del repositorio, en la carpeta de proveedores de Andrés):
  - Salen los 15 códigos de pinturas.
  - Entran 14 productos (20 códigos) con la regla de "Sugeridos": hidrolavadoras, bomba centrífuga, aspiradoras, herramientas Emtop con su batería y su cargador, esmeril de 2350 W, press control, breakers, cable #14 y disco para desmalezadora.
  - Los modelos que confirmó la ferretería mandan sobre los que se habían elegido el 10/11 por las fotos: el esmeril de 850 W, el panel de empotrar, la pistola DAPG500HM, la soldadora FW131M, el rotomartillo, el kit de alicates, la lijadora y la motosierra.
  - **Las fotos (12/11):** las rehizo un agente aparte, con las mismas reglas del 10/11. 50 de los 85 códigos tienen foto; lo que falta se le pidió a la ferretería (`SIGUIENTE.md`).
  - **El proponedor de nombres** (`lib/nombres/marcas.ts`) tiene que conocer Belt-G (su lista dice "BG"), Protektor y V-Teg para la próxima lista.

- **Contabilidad** (pedido del 14/11, ampliado esa noche; el plan en `CONTABILIDAD.md`, C-228 y C-228b; las decisiones, en §7.2). **Consolidado en Contabilidad 2.0 (`G-76`, rc.123, 24/11/2026; `estado/G-76.md`):**
  - **C-229 · Las facturas de talonario** (**hecha**, rc.50, 14/11; `estado/C-229.md`).
  - **C-235 · La contadora en el equipo** (**hecha**, rc.54, 14/11; `estado/C-235.md`). Pendiente operativo: invitar a la contadora después del deploy y entregarle [`docs/guias/GUIA_CONTADORA.md`](../guias/GUIA_CONTADORA.md).
  - **C-230 · El libro de ventas, con las respuestas de la contadora** (**hecha**, rc.90, 16/11; `estado/C-230.md`).
  - **G-76 · Contabilidad 2.0 (Hub Unificado · Opción A · SNAT/2026/00093 · Forma 99030)** (**hecha**, rc.123, 24/11; consolida `C-231, C-232, C-233, C-236, C-237, C-238, C-239, C-240`; `estado/G-76.md`):
    - **C-236 · Calendario de obligaciones y avisos:** Alcaldía día 10, IVA día 15, Alquiler día 5, Pensiones 9 % día 18 y nómina + cron diario (`POST /api/cron/contabilidad`).
    - **C-237 · Gastos y compras:** carga con foto/PDF privado y revisión (`Aprobada` / `Observada`).
    - **C-232 · El IVA del mes y cierre firmado:** Hoja de IVA con casillas exactas de la Forma 99030 (`40, 42, 43/49, 30, 33, 34/36, 20, 39, 66/55, 60, 90`), `Declarada` / `Pagada`, candado mensual firmado con C.P.C. y Paquete Excel de 5 hojas (`lib/contabilidad/paquete-excel.ts`).
    - **C-238 · Alquiler del local** y **C-239 · Nómina y aportes (9 % pensiones)** integrados en obligaciones y `Ajustes de contabilidad` (solo dueño).
    - **C-240 · Alcaldía de Guanare:** alícuota, mínimo tributable, fecha límite y obligación mensual.
    - **C-231 · Movimientos de la web:** cobros por método, comisiones, Puntos ES y Gift Cards (costos y margen bloqueados fuera de dueño).
    - **C-233 · Listos para SNAT/2026/00093:** adaptador Imprenta Digital (`TALONARIO` / `SANDBOX` / `PRODUCCION`), Notas de Crédito/Débito, idempotencia, contingencia con causal, fecha/hora, QR y rutas privadas PDF/XML.
  - **Siguiente bloque opcional (`G-77`, pendiente de aprobación):** lectura de facturas de compra con IA (foto/PDF → campos) y generador `.XML` de Retenciones ISLR para el portal SENIAT.

- **ElectroStudio 2.0** (pedido del 16/11: arreglar el video y mejorar mucho la herramienta; el plan en `ELECTROSTUDIO.md`, C-269). En este orden:
  - **C-268 · El video** (**hecha**, rc.85, 16/11; `estado/C-268.md`): "(0 , p.recordCanvas) is not a function" no se reprodujo con rc.84 en pestaña nueva; el editor importa la grabación directo, una descarga que falla así dice "El panel se actualizó…" con "Guardar y recargar", y la grabación se detiene con su aviso si la pestaña se oculta.
    - **Si el error vuelve después de recargar,** investigar con la hora y la página. La alternativa de fondo es el `deploymentId` de Next, que C-203 descartó porque después de cada deploy se vuelve a bajar todo, también las fotos.
  - **C-269 · El plan y las maquetas** (**hecha**, 16/11; `estado/C-269.md`): el equipo eligió lo recomendado en las seis decisiones (`ELECTROSTUDIO.md` §6).
  - **C-270 · Las capas, el editor A y la ruta de seis pasos** (**hecha**, ElectroStudio 2.0.0, rc.86, 16/11; `estado/C-270.md`): títulos, subtítulos y textos sueltos que se mueven, se agrandan en px y se giran sobre la vista previa.
  - **C-271 · Títulos, subtítulos y las 8 fuentes** (**hecha**, 2.1.0, rc.87, 16/11; `estado/C-271.md`): las 8 fuentes, los estilos listos, resaltar con asteriscos y el ancho máximo. **Soltar un texto de la plantilla** quedó **hecho en G-71 (rc.116, ElectroStudio 2.6.0)** junto con devolverlo a la plantilla.
  - **C-272 · Los stickers, en 6 grupos** (**hecha**, 2.2.0, rc.88, 16/11; `estado/C-272.md`).
  - **C-273 · Entradas, énfasis y salidas, la línea de tiempo y la duración del video** (**hecha**, 2.3.0, rc.89, 16/11; `estado/C-273.md`). Con el arreglo de los números del editor, que no se podían escribir tecla por tecla (C-270).
  - **C-274 · Las 6 plantillas nuevas** (2.7.0, Fase 3): Lista de precios, Combo, Cuenta regresiva, ¿Cuál prefieres?, Lienzo libre y Antes y después.
  - **C-275 · La IA: las 5 mejoras** (2.8.0, Fase 4): Armar con Claude, Ideas de título, el texto de Instagram, la Revisión de Claude y Acortar. Para después: "Tres versiones".
  - **C-295 · En el teléfono** (**hecha**, ElectroStudio 2.5.0, rc.106, 18/11; `estado/C-295.md`): el editor a pantalla completa con su hoja, los gestos para el dedo (44 px, pellizcar en el fondo, tocar afuera suelta), la vista previa del tamaño en que se ve (60 cuadros) y el final con la animación y qué hacer con la historia. **Decisión del equipo (18/11):** sigue dentro del panel, sin app aparte por ahora. Las versiones siguientes de Fases 3 y 4 serán C-274 (`2.7.0`) y C-275 (`2.8.0`).
    - **Hecho en G-71 (rc.116):** dos toques sobre un texto para escribirlo ahí mismo, selector de pieza que está debajo de otra, cruceta de microajuste de 1 px, y cierre de pantalla completa con "Atrás" del navegador. **Queda pendiente si hace falta:** borrar arrastrando a una papelera y mover la foto del fondo con los dedos (hoy con deslizadores).
    - **Más velocidad, si un Android de gama baja lo pide:** "la capa en vuelo" (la historia sin la pieza que se mueve, guardada) y el motor en un hilo aparte (OffscreenCanvas).
    - **Lo que el equipo aprobó del orden de ideas del 18/11** (sin número todavía): "Para hoy" en el inicio (lo publicado esta semana sin historia, lo que queda poco, las ofertas que empiezan) con "Armar historia" de Claude, la "Campaña inmediata" y el fondo de Claude (una receta que el motor dibuja, guardada en la historia y no en la galería; "Sorpréndeme" sin IA), que amplían C-275; "Programar" en el final (que llegue por Telegram a una hora); y las seis opciones: guardar como plantilla, Reel y carrusel de varios productos, tu video de fondo, fotos de estudio en el teléfono, impresos para el local (etiquetas con QR) y las ganadoras de Resultados. Lo que se arme solo, sin pedirlo, toca la decisión del 28/09 (§7: el plan semanal automático quedó fuera).

**Pedido del 16/11 (el equipo): Clientes, de una lista pobre a saber quién es cada cliente** (**hecha y en producción** el 16/11, C-276, Clientes 1.7.0, rc.92; `estado/C-276.md`). El equipo eligió la ficha A en dos columnas, escribirle por campana, correo y WhatsApp, y las notas del equipo con quién y cuándo. Del inventario salió C-277 (la lista de Verificaciones sin permiso), en producción con rc.91. Queda:
- **Ver los clientes reales** en las pruebas del equipo (la base de producción no se leyó): por ejemplo, teléfonos escritos de otra forma para el enlace de WhatsApp.
- **El `PATCH` de Verificaciones devuelve el perfil entero** al administrador que aprueba (es del panel, no público): pasarlo a lista blanca, como el `GET` de C-277.
- **`/favicon.ico` responde 404** en el panel (Chrome lo pide en cada sesión nueva). Es de antes de C-276.
- **C-278 (17/11, rc.93):** la lista sin las cuatro cifras de arriba, que repetían los filtros (**hecha y en producción** el 17/11). En la copia principal de la PC de Andrés, `.next/dev/types` (del 06/11) rompe el chequeo de tipos: se borra `.next/dev` cuando nadie use `next dev` ahí.
- **G-81 · Registro sin errores de correo y corrección de correo sin verificar (hecha, rc.130, 18/12/2026; `estado/G-81.md`):** agrega **"Repite tu correo"** con validación en vivo y pantalla inmediata de confirmación en `/registro` (Propuesta A aprobada sobre maquetas), nuevo endpoint seguro `POST /api/auth/correct-email` (solo clientes sin verificar, chequeo `Origin`, actualización atómica, tope `3/hora`, invalidación de enlaces viejos y sincronización de sesión en `lib/auth.ts`) y edición en línea en `/registro`, Mi perfil, `/checkout` y `/sorteo` (abierto y pre-Live). Sin cambios de BD ni env.
- **G-80 · Escenario En Vivo en `/sorteo`, Semáforo Pre-Sorteo, Acta verificable SHA-256 y Reel cuenta regresiva (hecha, rc.128, 17/12/2026; `estado/G-80.md`):** traslada la transmisión del sorteo directo a `/sorteo` (Propuesta A · Estudio Broadcast Double-Bezel blanca con reloj protagonista, 3 pasos claros, logos oficiales a color de TikTok e Instagram y sin píldoras rojas) con Modo Pantalla Completa y Modo Ensayo para el equipo, tómbola física con sonido Web Audio, revelación del Boleto Épico ganador, pausa de 12 s en correos, Semáforo Pre-Sorteo, selector de hora del Live, boletos visibles tras el cierre, plazo de 72 h en bases y descarga del acta congelada (CSV público y JSON verificable SHA-256), más el reel Propuesta A `"Faltan 3 días"` y reglas de diseño actualizadas.
- **G-79 y G-79b · Categorías 2.0 y Departamento adaptable (hechas, rc.126 + rc.127, 01/12/2026; `estado/G-79.md`):** renovación integral de `Admin → Catálogo → Categorías` y vitrina pública bajo decisiones A1–A5: ocultación automática de vacías en `/categorias` y estado real `Visible`/`Oculta` en el panel, solo íconos de marca (sin imagen propia ni 4 azules), creación en 2 pasos, edición directa en 1 pantalla con `Antes → Después` y OCC, fusión atómica con redirección `308`, orden manual, jerarquía estricta de 2 niveles con subcategorías también en Tecnología, expansión automática padre → subcategorías en promociones/búsqueda/Open Graph y bloque adaptable a todo el ancho con cuadrícula uniforme de subcategorías en `/categorias` (`G-79b`, Opción A).
- **G-78 · Productos 2.0 (hecha, rc.125, 01/12/2026; `estado/G-78.md`):** auditoría completa de `Admin → Catálogo → Productos` con stock y precio directo en lista, Kardex (`stock_movements`), ficha por pestañas, alta en 4 pasos, edición en lote por vistas con `Antes → Después`, importación `.json` en 4 pasos, filtros compactos y retiro de SADES / ElectroCaja (la futura integración con **L2 Go** queda como tarea aparte).

**Limpieza (sin urgencia):**
- Al cerrar el ciclo de pruebas: borrar el esquema `rev10_demo` y los archivos de prueba de `private-uploads/signatures/` (local).
- Hecho en C-185 (06/11): las ramas, el stash y los worktrees viejos de la máquina de Andrés, y los 40 uploads versionados (en el servidor se respaldan antes del próximo `git pull`, `SIGUIENTE.md` §2).

### 5.3 Crecimiento: qué frena y qué sigue
La base técnica está: el embudo se mide (C-145), el catálogo es legible para buscadores e IA (C-149), el precio dice su IVA, hay cotizaciones para empresas y la ficha da confianza antes de pagar.

**Lo que frena hoy no es código:**
1. **El catálogo es corto** (9 productos publicados el 01/10, ninguno con marca). Sin catálogo no hay qué posicionar ni qué anunciar. Herramientas, ya hechas: la carga masiva con plantilla (C-118) y la búsqueda del producto en la web (C-155).
2. **La medición no está encendida:** faltan las claves de Google Analytics y del píxel de Meta en el servidor, y dar de alta el dominio en Google Search Console.
3. **Los precios:** dependen de los proveedores (fuera del código).

**Orden recomendado:**
1. Catálogo: cargar productos con marca, medidas y fotos (C-155 ayuda con cada uno).
2. Encender la medición y Search Console; esperar una semana de datos.
3. Anuncios: búsqueda de Google (texto) y catálogo de Meta con `/feed/productos.xml`. Google Merchant Center no admite a Venezuela (lista oficial leída el 01/10).
4. Reseñas por correo (C-157, hecha: falta subirla): la prueba social que hoy falta.
5. Instituciones: la retención del IVA en las cotizaciones (C-159, hecha: falta subirla; la practican los sujetos pasivos especiales, no los órganos del Estado) y, del lado de Andrés, el Registro Nacional de Contratistas.

**Qué mirar cada semana** (Dashboard y Reportes del panel): productos publicados, visitas, agregados al carrito, compras y ventas cobradas. Los números de la empresa no se escriben en este repositorio, que es público.

---

## 6. QA manual

Anchos a probar: **360 · 390 · 768 · 1024 · 1440 px** (DevTools → modo responsive). Incluir un Android real de gama media si es posible.

- [ ] Home a 360px: el primer pantallazo muestra al menos 1 producto con precio y botón "Agregar".
- [ ] Buscar desde el header, estando en el home y estando en `/productos`.
- [ ] Agregar al carrito desde una card del home, recargar 3 veces logueado: la cantidad no cambia.
- [ ] A 768px se ve **una** sola navegación.
- [ ] Panel de filtros móvil: el botón "Ver N productos" es visible y se puede tocar.
- [ ] Se puede seleccionar y copiar el nombre y el precio de un producto.
- [ ] El popup promocional se cierra al primer toque.
- [ ] Checkout completo con Pago Móvil y con Puntos ES, y uno con pago mixto.
- [ ] Ver el código fuente del home y de `/productos`: buscar `costPerItem` y `adminAlertEmails` → 0 resultados.
- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores nuevos.

La lista completa para revisar en producción con Andrés, pantalla por pantalla, está en [`REVISION_FINAL.md`](./REVISION_FINAL.md). La prueba automática de todo junto es `scripts/e2e/humo.ts` (`OPERACION.md` §3).

## 7. Decisiones de negocio (Andrés)

Nada de esta sección se cambia sin Andrés. Tampoco se hace sin su confirmación: borrar datos, force push y cambiar variables de entorno de producción.

### 7.1 Abiertas
| # | Decisión o dato | Para qué |
|---|---|---|
| A1 | Entrega de un código y de una recarga: unas 2 horas, meta de 30 minutos (01/10). ¿En qué horario se atiende? | La ficha de los digitales (C-154b). Hoy dice "cuando confirmamos tu pago". |
| A2 | Costos del seguro de ZOOM y MRW en Guanare, y si aplica con cobro a destino | C-107. |
| A3 | Términos, 3 afirmaciones escritas a mano (`estado/C-144.md`): "comprobante vencido o ilegible" como motivo de rechazo, los plazos (24-48 h, 2 a 7 días, 5 a 10 días de garantía) y el contacto (correo, WhatsApp y horario) | Que los términos solo prometan lo que se cumple. |
| A4 | Términos y privacidad revisados por el abogado (`estado/C-120.md` §7) | Publicarlos como documento con versión. |
| A5 | Preguntas para el contador: IVA de los digitales (`estado/C-151.md`), embalaje (`estado/C-147b.md`) y las de `estado/C-120.md` §6 | Confirmar la lectura de la norma. |
| A6 | ¿Marcar productos "frágiles"? | C-153b. |
| A7 | Medidas y precios reales de los empaques, precio del "bulto aparte" y monto del embalaje gratis | Encender el embalaje según el paquete (C-153). |
| A8 | ¿Firma dibujada al aprobar una cotización? | Hoy no hace falta. |
| A9 | ¿Teléfono opcional en el registro? ¿Captcha? (`AUDITORIA_REGISTRO.md` §2) | Registro todavía más corto. |
| A10 | ¿Poner el repositorio en privado? (recomendado) | Hoy es público. |
| A12 | En las tarjetas chicas, ¿la etiqueta de un usado dice solo la condición ("CAJA ABIERTA") y el grado se lee en la ficha? | Hoy "CAJA ABIERTA · EXCELENTE" ocupa dos líneas y tapa parte de la foto (`estado/C-162.md`). |
| A13 | Promotores: ¿los productos digitales (códigos y recargas) pagan comisión? Hoy sí, pero no se acredita sola si supera la ganancia de la venta | `estado/C-167.md`. Opciones: no pagar en digitales, un % menor, o dejarlo. |
| A14 | Promotores: % por defecto de la comisión y del descuento del código (quedó 5 % y 5 %), y los términos del programa para el abogado | `estado/C-167.md`. |
| A11 | ¿La cinta ES también en los productos que no son nuevos (al menos en "Caja abierta")? | Hoy llevan su etiqueta de condición y no la cinta (decisión del 28/09). Andrés la echó de menos el 01/10 (`estado/C-161.md`). |
| A17 | **La política de navegadores** (propuesta de C-282, de la guía web de Chrome que pidió la auditoría del 17/11): la tienda funciona completa en las dos últimas versiones de Chrome de Android, Safari de iPhone, Chrome y Edge de computadora, Firefox y Samsung Internet. Lo de "uso amplio" entra sin alternativa; lo "nuevo" o "limitado" (transiciones entre pantallas, `@starting-style`), solo si sin soporte no rompe nada. Sin polyfills. | Una regla fija para decidir qué se puede usar; con el sí del equipo pasa a `CLAUDE.md`. |
| ~~A16~~ | ~~¿Se factura en el talonario cada venta de la web desde ya?~~ | **Cerrada el 16/11:** la contadora dijo que se factura cada venta, y el equipo lo aprobó con el plan de C-230 (§7.2). |

### 7.2 Tomadas (no volver a preguntar)
**Del plan original (D1 a D5):** `/comparar` se eliminó y redirige a `/productos` (C-06). El popup se cierra al instante y sale como mucho una vez cada 24 h (C-23). El modo mantenimiento se implementó (C-04). El precio se escribe `$1.099,00` (C-12). Las categorías de la franja son las dos con más productos (C-20).

- **Equipo y forma de trabajo:**
  - ChatGPT fuera del equipo (21/09).
  - **Gemini 4 Neon es el líder principal de ElectroShopVe WEB** (18/11); **Claude** queda como apoyo opcional cuando Andrés lo invoque. Las reglas del líder viven en `GEMINI.md`.
  - El líder (Gemini 4 Neon, antes Claude hasta el 17/11) hace el merge a `main` y el push; el deploy lo hace Andrés en un solo bloque (o el líder por SSH con aprobación explícita de esa sesión).
  - Migraciones autorizadas siempre que sean aditivas y con respaldo (29/09).
  - Sin emojis en la web ni en el código (14/09).
  - Cuidado con los términos: ninguna promesa escrita a mano que la tienda no cumpla; ante la duda, preguntar (30/09).
- **El panel con el kit (el equipo, 15/11, viendo las maquetas de C-245; las hace C-249):**
  - **Crear algo nuevo va por pasos en su propia página, como el sorteo** (la A): los pasos arriba, lo que verá el cliente al lado y "Revisar y publicar" al final. Vale para los ocho formularios que se llenaban de una vez (oferta o cupón, método de pago, campaña, promotor, curso, trabajo de Servicios, gift cards impresas y categoría) y para todo lo nuevo.
  - **Los filtros de una lista van en las píldoras de estado, en todos los tamaños** (la A): Órdenes con sus 7 estados, y con la misma forma Transacciones y Mensajes. Se van el selector de la computadora y las pestañas del teléfono.
- **Servidor e imágenes para compartir (16/10, C-176 a C-178; las decidió Luis, del equipo, con Claude):**
  - El mantenimiento del servidor se hace en vivo, con Claude conectado: Claude corre lo que no pide `sudo`, y lo que sí lo pide lo corre el equipo con los bloques que prepara Claude.
  - SSH solo con llave y con fail2ban.
  - De los volcados hechos a mano en el servidor se guarda solo el último.
  - Node 24 LTS.
  - En la imagen que se comparte de un producto, el precio va **solo en dólares**, tachado si está en oferta. En bolívares no, porque la vista previa de WhatsApp queda guardada para siempre.
  - El estilo de las imágenes se eligió viendo dos maquetas reales. Es **mixto**: los productos en claro, y la portada, las categorías y las páginas en oscuro.
  - Los nombres de los productos van tal cual están cargados, en mayúsculas. "(SALDO)" se quita solo en la imagen.
  - La imagen de la portada dice "Todo lo encuentras con nosotros." (elegida el 16/10 entre cuatro frases verdaderas; sin promesas de precio ni de plazo).
  - Si hay una imagen subida a mano en SEO (la del producto o la de Configuración), esa manda sobre la generada.
  - Para el diseño se usan las skills ya instaladas, sin agregar otra.
- **Registro y acceso:**
  - Google: se vincula por correo; teléfono y cédula en la primera compra; los admin nunca entran con Google.
  - Cédula fuera del registro. Onboarding con física.
  - Facebook y Apple: no por ahora (24/09).
- **Panel (30/09, C-140 y C-141):**
  - Dos pasos con app de códigos, obligatorios para todo el panel y sin opción de desactivarlos.
  - Roles: Super admin (el dueño) y Administrador (sin Configuración, Métodos de pago, canales de aviso, publicar documentos legales ni Equipo). Soporte, ventas o contenido: no por ahora. **Contadora (14/11, C-228b):** solo Contabilidad; entra por invitación y el dueño la quita o la cambia.
  - Admins nuevos solo por invitación al correo. Una cuenta de cliente no se convierte en admin.
  - Una sola sesión de admin, 12 horas y cierre tras 1 hora sin uso.
  - **Dispositivo de confianza (18/11, C-289 → C-291):** para todo el panel (la contadora, los administradores y el dueño), 30 días sin pedir el código en ese dispositivo; la contraseña se sigue pidiendo. Lo delicado pide el código otra vez. Se ve y se quita en Mi seguridad y en Equipo, llega un correo al marcarlo y se borran todos al cambiar la contraseña o reiniciar los dos pasos. Los dos pasos siguen siendo obligatorios.
  - **Ajustes (18/11, C-289; `AJUSTES.md` §6.2):** Métodos de pago entra a Ajustes → Vender; "Qué avisar" y Telegram, a Ajustes → Avisos (Notificaciones queda con la bandeja); Portada y Google y redes pasan a Marketing (también los cambian los administradores con permiso de contenido); se quitan los colores de los correos, las palabras clave, la tarjeta Equipo repetida y los interruptores de stock repetidos (los datos quedan en la base); el menú de Ajustes, agrupado; la casilla de confianza, apagada al abrir.
  - **La IA en los textos (18/11, C-289 → C-292):** "IA" en los botones ("Armar con IA") y el motor en letra chica en el resultado ("Lo redactó Claude Haiku 5.5"). La sección se llama "IA". Cambiar de motor no toca ningún texto.
  - Menú por secciones; "Dashboard" se llama Dashboard; "Cursos" se queda en el menú (01/10).
- **Clientes:** se borran solo si no tienen órdenes, Puntos ES, transacciones ni gift cards; si tienen algo, se desactivan (17/09).
- **Dinero:**
  - Nunca sale de la empresa.
  - Comisiones de promotores solo por compras pagadas (16/09).
  - **Promotores (02/10, C-167):** la comisión es sobre los **productos, sin IVA ni envío**; se paga en **Puntos ES, nunca en efectivo** (en efectivo se presta para lavar dinero; en Puntos ES compran en la tienda); cada promotor tiene un **código con descuento para el cliente** que cuenta la compra aunque el cliente ya tuviera cuenta; se entra con una **solicitud** que aprueba el equipo; la comisión se **acredita sola 7 días después de la entrega**, salvo las que parecen autocompra, pasan de $50 o superan la ganancia de la venta (esas las revisa el equipo).
  - Pago Móvil sin orden: pasa a los Puntos ES del cliente (28/09). Lo pagado de más se acredita completo (29/09).
  - Mínimo de compra solo sobre los productos, sin embalaje ni envío. Máximo sobre todo lo que paga el cliente (28/09).
  - Sin subir capturas: se usa la verificación con el BDV (29/09).
  - Binance Pay y PayPal manuales, con reserva de 2 horas (29/09).
  - Redondeo de los montos viejos de C-96: autorizado (24/09); lo corre Andrés en el servidor.
- **Puntos ES (reglas legales, 29 y 30/09):**
  - Se llaman "Puntos ES" en todo texto. Nunca "saldo", "billetera", "wallet" ni "monedero".
  - Solo compran en la tienda: nunca se transfieren a otro cliente, nunca se retiran, nunca pagan a terceros. Así quedan como "esquema de prepago", fuera de la regulación del BCV (Resolución 18-12-01, art. 19).
  - Quien cierra su cuenta los pierde: no son reembolsables. Se le sugiere gastarlos antes.
  - La comisión del Pago Móvil P2C (hasta 1,5 %, mínimo Bs. 14) la paga la tienda. No se cobra recargo al cliente: está prohibido.
  - Gift card: solo con Puntos ES.
- **Envíos:**
  - ZOOM y MRW con cobro a destino; delivery en Guanare con tarifa fija; envío gratis por producto o por monto (22/09).
  - Sin cuenta corporativa de MRW por ahora (24/09).
  - El seguro se le pregunta al cliente (24/09; espera los costos, C-107).
  - Embalaje según el paquete, apagado hasta que Andrés lo encienda (01/10).
- **Productos:**
  - El fondo de las fotos se quita desde el teléfono; los usados llevan etiqueta "Usado" y no el sello "ES" (28/09).
  - Cuatro condiciones: Nuevo, Caja abierta, Reacondicionado y Usado. Cupones no, ofertas sí. La garantía la da la tienda (30, 30, 90 y 30 días por defecto).
  - Sin devoluciones por cambio de opinión: falla, daño o producto distinto se atienden como garantía. Si no se puede reparar ni cambiar, se devuelve en Puntos ES, como dicen los términos (01/10).
  - Duplicar: el servidor copia todo; la copia nace en borrador y sin stock.
  - Especificaciones sin mínimo y sugeridas por categoría (30/09).
  - Buscar el producto en la web (C-155, 01/10): un botón por producto en el primer paso del asistente; sin API de pago; trae descripción, peso y medidas de la caja, especificaciones, marca y código de barras; busca por modelo y nombre; si no encuentra las medidas, propone un estimado marcado como tal. El mismo día Andrés dio una clave de Groq (capa gratuita) para ordenar los datos y redactar la descripción: va solo en el `.env`.
- **Descuentos (25/09):** si hay varios, gana el mayor. Los digitales, fuera. Precio tachado. "Pedir descuento" reemplazado por ofertas y cupones. El cupón de monto fijo va primero a los productos sin oferta.
- **Reseñas:** solo con una orden entregada del producto.
- **Facturación e IVA (30/09 y 01/10):**
  - La web no emite facturas: prepara los datos, y SADES o el talonario facturan. No se construye un facturador ni se integra una imprenta digital.
  - El precio publicado ya lleva el IVA y se dice cuánto es. El precio sugerido es costo + 30 % + IVA.
  - Los productos digitales no llevan IVA (interruptor en Configuración, apagado).
  - **Lo que respondió el equipo el 14/11 (C-228, en el chat desde la PC de Andrés):**
    - Electro Shop Morandin C.A. es **contribuyente ordinaria**: declara el IVA cada mes y no cobra IGTF ni retiene IVA.
    - **SADES no imprime factura fiscal** (el comprobante del paquete es un recibo): las facturas salen del talonario. Contabilidad las registra todas y lleva el libro de ventas de la empresa. La web no emite el documento: guía el llenado y lo anota.
    - **Contabilidad:** los administradores facturan; los libros, el IVA y los márgenes, solo el dueño.
    - **Desde el 19/04/2027 se factura con el portal o la app del SENIAT** (Providencia SNAT/2026/00093). Sigue sin integrarse una imprenta digital.
  - **La contabilidad completa (14/11 en la noche, C-228b; eligió lo recomendado en las ocho preguntas):**
    - La factura de talonario es la **maqueta B** ("muy brutal"), con la alineación pareja de `CONTABILIDAD.md` §10.
    - **La contadora entra al equipo** por invitación. Revisa, declara y firma, y descarga en Excel. No factura ni toca órdenes ni la tienda. El dueño la quita y pone otra cuando quiera.
    - **Su firma:** dibujada en el panel, con su nombre y su C.P.C., como sello en cada cierre y en cada Excel o PDF.
    - **Los pagos:** ella calcula y declara, el dueño aprueba y paga, y quien paga sube el comprobante. El panel no guarda claves del SENIAT ni del banco.
    - **Gastos:** la foto de la factura y sus datos, para armar el libro de compras y el crédito fiscal.
    - **Alquiler:** el del local de la tienda, que la empresa paga.
    - **Nómina:** los totales del mes y sus aportes (pensiones, IVSS, FAOV e INCES), sin datos de cada trabajador.
    - **Alcaldía de Guanare:** actividades económicas, la licencia anual, la publicidad y el aseo.
    - **Avisos:** por la campana del panel y por Telegram; 3 días antes, el día y si se pasa.
  - **Lo que respondió la contadora (16/11, por notas de voz; el equipo aprobó el plan de C-230 con "Play"):**
    - **Se factura cada venta,** desde ya (cierra A16).
    - **La tasa es la del BCV del día en que se escribe la factura,** no la de la orden. Si se factura el mismo día del cobro, coinciden.
    - **El libro de ventas lleva** la fecha, el número de factura y el de control, el RIF, el nombre, la base imponible, el total, el IVA y el comprobante de retención. El de compras, igual, con el proveedor.
    - **El IVA se declara en los primeros 15 días del mes** (contribuyente ordinario).
    - **La alcaldía, en los primeros 10 días del mes,** para que no multen. La alícuota es el 1 o el 1,5 % de los ingresos (a confirmar con el último recibo) o el mínimo, que es lo que se suele pagar.
    - **Lo que le retienen a la empresa** es poco y es el 75 % del IVA.
    - **La máquina fiscal no es obligatoria hoy.** Hay que tener un talonario de contingencia para eventualidades. Las apps del SENIAT todavía no las conoce.
    - **Las pensiones:** el 9 % del salario integral. Falta confirmar si los $240 que nombró son el mínimo por trabajador, y el día que toca.
    - **Quedaron abiertas** (se le preguntan en el WhatsApp del 16/11):
      - si los digitales llevan IVA (siguen sin IVA, C-151);
      - con un ejemplo, si la factura de Puntos ES va al recargar (ella lo dijo con duda) o al comprar (como hoy);
      - qué hacer con lo vendido antes sin factura;
      - las retenciones de ISLR;
      - qué tasa va si la factura se escribe otro día que el del cobro (la Ley del IVA, art. 13 y 25, apunta a la del cobro).
- **ElectroStudio:** historias en la base, dos pantallas (inicio y editor), trabajo por fases. El plan semanal automático quedó fuera (28/09).
- **La ferretería aliada (10/11, Andrés, en el chat):**
  - Su lista trabaja a BCV, igual que la tienda, y su "Precio Máximo" trae el IVA y es lo que la tienda le paga, sin descuento. El costo es su precio sin el IVA (C-196b).
  - Sus productos se venden solo con envío desde La Victoria (Aragua), en dos paquetes si el carrito mezcla (C-199). **La ferretería despacha y envía** los pedidos de la web (acordado con ella el 10/11).
  - **El embalaje se cobra igual en los dos paquetes;** el envío gratis vale solo para el de Guanare: el de la ferretería siempre con cobro a destino (C-199).
  - Un departamento Ferretería, y el inicio sigue siendo de tecnología (C-200).
  - Las fotos, del fabricante.
    - **Ampliado el 10/11:** lo decidió el dueño de la cuenta en otra sesión de Claude, la de las fotos, que lo avisó por mensaje.
    - Sin foto oficial, se usa una foto real del mismo producto, de un distribuidor o una tienda venezolana. Solo si coinciden la marca y el modelo y no tiene marca de agua.
    - Lo que no tiene marca ni modelo queda en borrador.
    - En las pinturas, solo la lata: el color lo resuelve el selector de colores de C-198.
  - Las variantes, como familias de productos (C-198).
- **El departamento Ferretería (Andrés, 10/11, C-200):** enlace en la franja al lado de Ofertas (en el teléfono, primer chip del inicio y entrada en "Más"); su vitrina, un estante con sus categorías después de "Recién llegados"; su página, el catálogo de siempre con el aviso del envío y sus categorías arriba.
- **"Calcula tu envío" (Andrés, 12/11, C-199):** en la ficha y en el carrito; el cliente elige estado y ciudad de ZOOM (se recuerda, y sale de "Mis direcciones" si inició sesión); ve lo que le cobra ZOOM retirando en su oficina, en $ y Bs, "lo pagas al retirar" y "MRW cobra parecido"; si ZOOM no responde, un estimado propio marcado como aproximado. Se hizo junto con C-199: cada paquete desde su origen.
- **El envío gratis cuando la compra llega en dos paquetes (Andrés, 13/11; cerró A15):** cada paquete calcula lo suyo.
  - **El de Guanare** es gratis si lo que sale de Guanare llega al monto de Configuración ($600 al 13/11). Lo de la ferretería no suma para ese monto.
  - **El de La Victoria** va siempre con cobro a destino.
  - **El embalaje gratis desde un monto** sigue contando toda la compra física, igual para los dos (10/11).
- **Las pinturas, fuera por ahora (Andrés, 12/11):** ZOOM y MRW no las transportan. Lo mismo vale para los solventes, los aerosoles, las pegas con solvente y el gas: la carga no los crea (C-204).
- **La carga masiva (Andrés, 12/11, C-204):**
  - el Excel y las fotos van juntos;
  - el modelo entra con el Excel, y la descripción la propone la web con IA, **pero el equipo la revisa antes de publicar**;
  - lo que no se envía no se crea;
  - "Publicar los listos" publica solo los completos;
  - "Sugeridos" es lo afín a la tienda (electricidad, iluminación, protectores de voltaje, herramientas eléctricas, bombas y cerrajería), con existencia y que aguanta solo su envío (de unos $25 o más). Lo más barato va como complemento.
- **Nombres de producto (Andrés, 10/11, C-202):** escritos normal, como una oración, en toda la tienda. Siglas, unidades y marcas como se escriben ("120 V", "LED", "Daewoo"). Primero lo que es, después lo que lo distingue, la marca y el modelo; el color o la talla al final. Nada inventado: lo que no se entiende se le pregunta al proveedor.
  - La ficha, en una sola tarjeta (C-197).
- **El inicio (Andrés, 13/11, después de ver el plan de los 5 cambios):**
  - La tarjeta navideña ya no sale en pantalla completa: va como franja dentro del inicio. Andrés va a mejorar su diseño.
  - "Recién llegados" muestra todo lo nuevo de la tienda, la ferretería incluida: "capaz mañana venda teléfonos o productos afines; se tiene que ver de todo". El resto del inicio sigue como decidió C-200.
  - Las pruebas de confianza van, con los videos de creadores (C-208).
  - **Cómo quedó (C-207):** un producto sale una sola vez, en la primera sección que le toca; las gift cards van solo en su sección. En "Compra por categoría", la cuenta sale desde 10 y las categorías con menos de 3 van juntas en "Más categorías".
  - **Destacados y "Recién llegados" (Andrés, 13/11, C-210; cambia lo de C-200 y C-207):**
    - "Destacados de la semana" muestra solo lo que tiene la estrella, de toda la tienda (la ferretería también) y sin relleno: "los he desactivado todos y siguen apareciendo los mismos". Sin ninguno, la sección no sale.
    - "Recién llegados" ordena por la fecha en que cada producto se publicó por primera vez, no por la de creación (la carga del proveedor crea en borrador). El mismo día, los destacados primero, y como mucho 4 de cada departamento o categoría.
  - **"Recién llegados" en portada (Andrés, 23/11, G-75; ajusta C-210 con Opción A):** muestra los 12 últimos productos publicados de toda la tienda ordenados por `publishedAt DESC`, `createdAt DESC`, `id ASC`, sin el tope de 4 por categoría ni exclusión por haber salido en Destacados (luego marca sus 12 IDs para que los estantes inferiores no los repitan).
- **Sin píldoras ámbar (Andrés, 13/11, C-216):** "Esas píldoras ámbar, las detesto, se ven demasiado genéricas; por ahí tenemos una regla clara para no usarlas". Viendo las tres opciones, eligió la A: lo que alguien tiene que hacer va en un sello azul noche con texto blanco y el ícono en cian, en todo el panel y en Mi panel. Un nivel (Urgente) va en azul de marca.
- **Ningún contenedor ámbar (Andrés, 14/11, C-226):** "En una regla clara escribir que ese color de contenedor ámbar lo detesto, está en todos lados". Viendo las tres opciones (azul noche, azul claro, blanco con raya azul), eligió el azul claro de la tienda con el ícono cian en su placa azul noche, para la tienda, el panel, los correos y los documentos (§1.1). El recuadro de "Lo que no incluye" de las cotizaciones, que Luis había dejado en ámbar (C-182), pasó también.
- **Los correos de la tienda (equipo, 14/11, C-219):** "los diseños actuales de correos son muy pobres y no tienen nuestra esencia". Viendo las maquetas con datos reales:
  - **El estilo:** la C, clara con la cinta, en todos los correos.
  - **Arriba te recibe ELECTRO SHOP**, el logo grande. **Chispa va abajo**, con un globo que cambia según el correo y con gorro mientras esté encendido el de Navidad.
  - **Los textos, "más dinámicos y mucho más épicos".**
  - **Los 19 correos que faltan,** en sus tres prioridades: dinero, confianza y ventas.
  - **Nada de factura en un correo** hasta que Contabilidad diga el campo (C-228 en adelante).
- **Los correos a los proveedores (equipo, 14/11, C-227):** lo recomendado en las ocho preguntas.
  - **El aviso "¡Se vendió tu producto!"** sale al confirmarse el pago y le llega al proveedor con copia al equipo.
  - **La guía de ZOOM o MRW la hace el proveedor,** con lo que pide la guía: nombre, cédula y teléfono del cliente, y la oficina. Nunca el correo, la casa ni lo que pagó.
    - **Puerta a puerta** (el equipo, 15/11, C-246: "tienes que insertar claramente dónde el cliente necesita el envío, eso va a la guía de ZOOM"): va la dirección de la casa del cliente, clara, con su referencia. En una oficina, la oficina con su código; nunca la casa.
  - **El proveedor ve su costo,** nunca el precio de venta.
  - **Confirma con un botón:** un enlace firmado y sin cuenta para "Lo estoy preparando" y la guía. Con la guía, la orden se actualiza y al cliente le llega "Tu pedido va en camino".
  - **Tiene 1 día hábil para despachar.** Si no, le llega un recordatorio y al equipo un aviso.
  - **La bienvenida de "aliado comercial"** sale con un botón del panel cuando su catálogo ya está publicado. Lleva el flujo y su credencial, sin hablar de pagos.
    - **El nombre (el equipo, 14/11):** el proveedor es **aliado comercial** de Electro Shop. El primero que se usó era jerga: no va en ningún correo, pantalla ni documento.
  - Siempre va el aviso "Se canceló: no lo despaches". Se le habla de usted.
- **Cuándo sale cada pedido (equipo, 14/11, C-234):** "un cliente que compra un sábado al mediodía, su producto sí o sí sale el lunes; ser lo más transparente". Lo recomendado en las seis preguntas:
  - **El corte de lunes a viernes, a las 2:00 p. m.:** lo pagado antes sale ese día. La hora se cambia en Configuración.
  - **El sábado no se despacha:** lo pagado el sábado o el domingo sale el lunes.
  - **Feriados:** los nacionales de Venezuela, más los días que el equipo marque en el panel.
  - **Lo digital llega en horario de atención** (lunes a sábado de 9:00 a 19:00). Fuera de ese horario, al abrir.
  - **Lo de La Victoria sale un día hábil después** que lo de Guanare, con el mismo calendario.
  - **Dónde y cómo:**
    - en la ficha y el carrito, la fecha exacta con cuenta regresiva ("Compra en las próximas 2 h 15 min y sale hoy");
    - en el checkout, el correo de confirmación y Mi pedido, la fecha ("Sale el lunes 16 de noviembre").
    - Con C-222, en una sola línea: "Sale el lunes 16 desde Aragua".
- **El sorteo de la PlayStation 4 (Andrés, 13/11, C-212):** que la empresa no pierda.
  - **Boletos:** 1 por cada compra pagada de USD 10 o más; sin comprar, el enlace propio y 2 amigos que se registran y verifican el correo (1 boleto por cada 2, hasta 3). Las capturas del estado de WhatsApp no cuentan: no se pueden comprobar.
  - **Cambio de Andrés, 18/11 (C-297):** "no importa tanto recuperar la inversión del PlayStation: nos quedan correos para la publicidad, clientes nuevos que conocen la web, y ahora con el plan, hacer que la web venda mucho más". La compra mínima ya era $5 (cambiada en el panel).
    - **Por compra:** $5 o más da 2 boletos; desde $50, 5 por cada $50 ($100 = 10). Vale lo que dé más.
    - **El producto estrella:** uno por semana, cualquier producto que elija el equipo; cada unidad comprada en su semana da 10 boletos de más, sumados a los del monto.
    - **Las reseñas:** cada una aprobada, de algo comprado y recibido, da 1 boleto, sin tope, con cualquier calificación.
    - **Invitar queda igual** (2 amigos = 1, hasta 3): trae los correos y es la forma de participar sin comprar.
    - **Hacia atrás:** la regla nueva cuenta también las compras desde el 14/11. Nadie pierde un boleto.
  - **El resultado, el 20/12,** para que el premio llegue a otro estado antes de Navidad. **El premio cuesta de USD 150 a 250.**
  - **Sin permiso de Conalot:** "El sorteo lo podemos hacer tranquilamente, no es necesario el Conalot; es simple, elegiremos un correo al azar". Es decisión de Andrés: Claude le avisó que las rifas, también las de redes, piden autorización previa (Providencia CONALOT/P/2025-001). Por eso no se vende ningún boleto, hay una forma sin comprar y las bases son públicas.
  - **El ganador:** al azar entre todos los boletos, publicado con el correo tapado. El equipo no participa.
- **El plan de crecimiento (el equipo, 14/11, C-220; eligió lo recomendado en las ocho preguntas, viendo las maquetas):**
  - Crear y cambiar cosas en el panel sigue §1.9, para todas las IA. Los pasos van en fila, con un ícono cada uno (la A).
  - El origen de lo físico: "Desde Aragua" o "Desde Portuguesa", con el ícono de ubicación; la ciudad, en la ficha. El catálogo filtra por "Desde dónde sale".
  - El aviso de cookies va ahora, antes de encender Google Analytics y el píxel de Meta.
  - **Lo que nos hace únicos:** precio y envío claros antes de pagar, el Pago Móvil confirmado por el banco y la tienda con taller propio.
    - Toda garantía la atiende el taller de Guanare, también la de lo que vende la ferretería.
    - "Tenemos 14 años en el mercado de Portuguesa; ahora vamos a toda Venezuela."
  - **El lema:** "Todo lo encuentras con nosotros." (la frase de la portada, del 16/10).
  - **El orden:** el sorteo (C-221), la ubicación (C-222), los textos (C-225), las cookies (C-223) y los tres únicos (C-224).
- **Los colores de las categorías (el equipo, 15/11, C-250):** solo los azules del kit; los de antes pasan al azul más parecido. La gift card impresa, también en azul.
- **El kit de marca (el equipo, 14/11, C-243):** la paleta A, solo los dos azules del logo (`brand-500` y `brand-700`) y sus claros. Salen el azul noche y el cian. La fuente única es `lib/marca.ts`, con la página `/admin/marca` y `npm run check:marca`. El arte de redes (ElectroStudio, Chispa) queda fuera.
- **El checkout por pasos (el equipo, 14/11, C-241):** la A de las maquetas, un paso a la vez (Entrega, Revisar y Pagar), y **pagar al final**, cuando ya se revisó todo. Con un Pago Móvil ya verificado no se vuelve atrás.
- **Claude sube desde la PC de Andrés (el equipo, 14/11):** con su propia llave (`~/.ssh/electroshop_claude`, alias `electroshop`), y con la aprobación de cada deploy (regla 2 de `CLAUDE.md`). El equipo la autorizó el 16/11 con `ssh-copy-id` desde esa PC, para subir rc.87.
- **Videos de creadores (Andrés, 13/11):** videos de quienes compraron el producto (TikTok, Instagram o YouTube), en la ficha y en el inicio, enganchados con el programa de promotores. El plan maestro está en un documento de Claude Docs de Andrés ("Plan maestro de videos de creadores"). Faltan sus decisiones de la fase 2: el premio, quién manda videos, Instagram, los en vivo y el abogado.
- **Taller:** espera a SADES (30/09).
- **Credenciales del historial (C-40):** revisado el 26/09, no había nada que cambiar. Si algún día se configura el webhook de SADES, usar un secreto nuevo.
