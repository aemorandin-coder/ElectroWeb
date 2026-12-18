# Historial de subidas y detalle por tarea

> **Registro, no lista de pendientes.** Todo lo de este archivo está en producción desde la fecha de su título (producción: versión `v1.0.0-rc.130`, comprobada el 18/12/2026).
> Lo que falta por subir y por hacer está en [`SIGUIENTE.md`](./SIGUIENTE.md). Cómo se sube y cómo se prueba, en [`OPERACION.md`](./OPERACION.md). El plan completo, en [`PLAN.md`](./PLAN.md).
> Cada bloque conserva el SQL que se aplicó y las pruebas que se dieron entonces: sirven para repetir una comprobación o para saber qué cambió en la base. Lo más nuevo va arriba.
> De antes del 29/09 no hay bloque aquí: el detalle está en el `estado/C-XX.md` de cada tarea.


## 18/12 · G-81 (y G-80b): Registro sin errores de correo y corrección de correo sin verificar (de rc.128/rc.129 a `v1.0.0-rc.130`)
Subida a producción por SSH (`ssh electroshop`, `git pull --ff-only` y `bash scripts/deploy.sh --sin-pull` en `3 m 44 s`, sin cambios de base de datos, variables de entorno ni crons). Comprobada en el servidor y desde fuera el 18/12/2026 (`99340e4c`, `git describe --tags` `v1.0.0-rc.130`, PM2 `electroshop` `online` en `.next-b` sobre `127.0.0.1:3000` sin errores nuevos de aplicación, `https://electroshopve.com/` `200`, `/registro` `200` sirviendo `Repite tu correo`, `/sorteo` `200`, `/api/sorteo/en-vivo` `200` con `totalParticipantes <= totalBoletos`, `POST /api/auth/correct-email` sin sesión `401` y con `Origin` ajeno `403`, y guarda de versión C-203 `204`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.130"): revisar `/registro` (campo **Repite tu correo** y pantalla inmediata **Activa tu correo**) y el botón **Corregir correo** en línea desde Mi perfil, `/sorteo` y `/checkout` en escritorio y teléfono (`360 px`), y opcionalmente cargar `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en `.env` para prender **Continuar con Google**.

### El bloque que se subió: `v1.0.0-rc.130` (G-81) + `v1.0.0-rc.129` (G-80b)
- **Commits:** `2b67edd3` (`G-80b`, `v1.0.0-rc.129`) y `99340e4c` (merge de `gemini/G-81` `[24502258, 6ded8a48]`, etiqueta `v1.0.0-rc.130`).
- **G-80b · Conteo exacto de participantes con boleto (`Marketing 1.32.1`):** `contarParticipantesConBoleto()` en `lib/sorteo/servidor.ts` y `app/api/admin/sorteo/route.ts` para contar solo personas únicas con al menos 1 boleto en la tómbola.
- **G-81 · Registro sin errores y corrección de correo sin verificar (`Carrito, checkout y cuenta del cliente 1.16.0`, `Marketing 1.32.2`, `Marco del panel 1.24.5`):**
  - `/registro` (`RegistroCliente.tsx`, `lib/validations/registro.ts`, `BotonGoogle.tsx`): campo **"Repite tu correo"** con validación en vivo, lista ampliada de typos de dominio, nota breve bajo Google y pantalla inmediata **"Activa tu correo"** con edición en línea antes de navegar.
  - `POST /api/auth/correct-email` (`app/api/auth/correct-email/route.ts`, `lib/auth.ts`, `resend-verification/route.ts`): corrección atómica exclusiva para clientes con correo sin verificar, validación de `Origin`, tope `3/hora` (+ respaldo en BD), invalidación de enlaces anteriores, reenvío automático con `destino` e `invitadoAlSorteo`, y sincronización inmediata de `session.user.email`.
  - `CorregirCorreoSinVerificar.tsx` integrado en `/registro`, Mi perfil (`DatosPersonales.tsx`, con píldora `Sin verificar` arriba junto a la etiqueta), `/checkout` y `/sorteo` (abierto y entre el cierre y el Live).
- **SQL aplicado:** ninguno.
- **Vuelta atrás** (si hiciera falta, en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.128 && npm install && bash scripts/deploy.sh --sin-pull`.


## 17/12 · G-80: Escenario En Vivo en `/sorteo`, Semáforo Pre-Sorteo, Acta verificable SHA-256 y Reel "Faltan 3 días" (de rc.127 a `v1.0.0-rc.128`)
Subida a producción por SSH (`ssh electroshop`, respaldo previo `~/respaldo-antes-deploy-2026-12-17.dump` de `1,6M`, `npx prisma db push` tras verificar SQL 100 % aditivo y `bash scripts/deploy.sh --sin-pull` en `3 m 01 s`). Comprobada en el servidor y desde fuera el 17/12/2026 (`1577b8da`, PM2 `electroshop` `online` en `.next-b` sobre `127.0.0.1:3000` sin errores nuevos de aplicación, `https://electroshopve.com/` `200`, `/sorteo` `200`, `/api/settings/public` `200`, `/api/sorteo/en-vivo` `200` sin PII ni costos internos, `/api/admin/sorteo/previo` y `/api/admin/sorteo/acta` sin sesión `401`, y Open Graph `facebookexternalhit/1.1` + `WhatsApp/2.24` sobre `/og/pagina/sorteo?v=dddcaf00b8` respondiendo `200 image/jpeg` de `42 KB`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.128"): abrir `/sorteo` con sesión de administrador, fijar la hora del Live (`19:30` · 7:30 p. m.), revisar el Semáforo Pre-Sorteo y probar **Ensayar Escenario En Vivo** en pantalla completa.

### El bloque que se subió: `v1.0.0-rc.128` (G-80)
- **Commit:** `1577b8da` (merge de `gemini/G-80` `[f8f45dc0]`, etiqueta `v1.0.0-rc.128`).
- **G-80 · Escenario En Vivo y blindaje pre-sorteo (`Marketing 1.32.0`, `Marco del panel 1.24.4`):**
  - Banner **Propuesta A** en `/sorteo` (Double-Bezel blanco + reloj en azul de marca + logos oficiales a color de TikTok Live e Instagram Live + 3 pasos claros sin píldoras rojas ni jerga), actualización automática cada 5 s (`/api/sorteo/en-vivo`, lista blanca en `proxy.ts`), boletos del cliente visibles tras el cierre y plazo de 72 horas en la Base #8.
  - **Modo Pantalla Completa + Modo Ensayo** exclusivos para administradores en `/sorteo` (4 actos, tómbola física, Web Audio API, `BoletoEpico` + confeti en azules de marca + huella SHA-256, respetando `prefers-reduced-motion`).
  - Demora de 12 s (tope 15 s) en correos del resultado para evitar spoilers, **Semáforo Pre-Sorteo** (`/api/admin/sorteo/previo`), selector rápido de `horaLive` y descarga del acta congelada (`/api/admin/sorteo/acta`: CSV público con BOM UTF-8 y JSON verificable bit a bit contra `huellaLista`).
  - Reel Propuesta A `"Faltan 3 días — ¡Aún tienes chance!"` (`chispa/salida/`) y guía operativa en el Escritorio.
- **SQL aditivo aplicado** (cero `DROP` y cero `ALTER ... TYPE`, sin variables de entorno nuevas ni cron):
```sql
ALTER TABLE "sorteos" ADD COLUMN IF NOT EXISTS "horaLive" TEXT;
ALTER TABLE "sorteos" ADD COLUMN IF NOT EXISTS "actaLista" JSONB;
```
- **Vuelta atrás** (si hiciera falta, en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.127 && npm install && bash scripts/deploy.sh --sin-pull` (las 2 columnas opcionales en `sorteos` no afectan a `rc.127`).


## 01/12 · G-79b: Departamento adaptable a todo el ancho y cuadrícula uniforme en `/categorias` (de rc.126 a `v1.0.0-rc.127`)
Subida a producción por SSH (`ssh electroshop`, `git pull --ff-only` y `bash scripts/deploy.sh --sin-pull`, sin cambios de base de datos, variables ni cron). Comprobada en el servidor y desde fuera el 01/12/2026 (`git describe --tags` `v1.0.0-rc.127`, PM2 `electroshop` `online` en `.next-a` sobre `127.0.0.1:3000`, `https://electroshopve.com/categorias` `200` sirviendo `Ver todo Ferretería` y `xl:grid-cols-4`, y guarda de versión C-203 `204`).

### El bloque que se subió: `v1.0.0-rc.127` (G-79b)
- **Commit:** `7c99a38b` (merge de `gemini/G-79b` `[6dc3197b]`, etiqueta `v1.0.0-rc.127`).
- **G-79b · Departamento adaptable (`Tienda 1.28.1`, `app/categorias/CategoriasClient.tsx`):** con 1 solo departamento (*Ferretería*), cambia el título a *Departamento* y ocupa el 100 % del ancho alineado con *Tecnología y digital* (presentación a la izquierda + cuadrícula pareja `2×4` en `1440 px` a la derecha, `4×2` en `768–1024 px` y `1` columna en `360 px`); con 2 o más departamentos pasa automáticamente a 2 columnas simétricas con subcategorías en cuadrícula interna de 2 columnas.
- **SQL aplicado:** ninguno.
- **Vuelta atrás** (si hiciera falta, en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.126 && npm install && bash scripts/deploy.sh --sin-pull`.


## 01/12 · G-79: Categorías 2.0 (visibilidad automática, árbol, editor directo, fusión 308, orden manual y 2 niveles) (de rc.125 a `v1.0.0-rc.126`)
Subida a producción por SSH (`ssh electroshop`, respaldo previo `~/respaldo-antes-rc126.dump` de `1.5M`, `npx prisma db push --skip-generate --accept-data-loss=false` tras verificar SQL 100 % aditivo y `bash scripts/deploy.sh --sin-pull`). Comprobada en el servidor y desde fuera el 01/12/2026 (`git describe --tags` `v1.0.0-rc.126`, PM2 `electroshop` `online` en `.next-b` sobre `127.0.0.1:3000` sin errores de aplicación, `https://electroshopve.com/` `200`, `/categorias` `200`, guarda de versión C-203 `/categorias` `204`, `/productos` `200`, `/admin/categories` sin sesión `307`, `POST /api/admin/categories/orden` sin sesión `401`, `/api/categories` `200` con 25 categorías y lista blanca estricta `PublicCategoryDTO` (`DTO_BAD_KEYS=[]`), y Open Graph `facebookexternalhit/1.1` + `WhatsApp/2.24` sobre `/og/pagina/categorias?v=305279b29c` respondiendo `200 image/jpeg` de `74.8 KB`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.126"): revisar en escritorio y teléfono (`360 px`) el nuevo árbol de `/admin/categories` (estado real `Visible`/`Oculta`, reordenamiento `Subir`/`Bajar`, hoja modal en móvil), el alta en 2 pasos (`/admin/categories/nueva`), el editor directo en 1 pantalla (`/admin/categories/[id]` con `Antes → Después`), la fusión con redirección `308` y `/categorias` ocultando vacías.

### El bloque que se subió: `v1.0.0-rc.126` (G-79)
- **Commit:** `dac5f91d` (merge de `gemini/G-79` `[f77c6df5]`, etiqueta `v1.0.0-rc.126`).
- **G-79 · Categorías 2.0 (`Productos 2.1.0`, `Tienda 1.28.0`, `Ofertas y cupones 1.4.2`, `Órdenes y pagos 1.9.3`, `Marco del panel 1.24.3`, `Reportes y seguridad 1.2.2`):**
  - Visibilidad automática en `/categorias` (oculta categorías con `0` publicados) y sello real **Visible en tienda** / **Oculta en tienda** en el panel, retirando imagen propia y selector de 4 azules (A1–A3).
  - Gestor en árbol (`GestorCategorias.tsx`, Server Component `categories/page.tsx`) con maestro-detalle en escritorio, hoja modal en móvil (`< lg`), 4 filtros compactos, buscador sin acentos, flechas de orden manual (`/api/admin/categories/orden`), presencia en vivo SSE y acceso directo `"Agregar producto aquí"` (`/admin/products/new?categoria=`).
  - Creación guiada en 2 pasos (`AsistenteCategoria.tsx`), selector de íconos propios por 6 rubros (`SelectorIconoCategoria.tsx`), editor directo en 1 pantalla (`EditorCategoria.tsx`) con vista previa en vivo, OCC (`409`) y confirmación `Antes → Después` + impacto, y eliminación/fusión atómica (`ModalEliminarCategoria.tsx`) con redirección HTTP `308` inmediata (`lib/direcciones-anteriores.ts` + `proxy.ts`).
  - Jerarquía estricta de 2 niveles (`lib/categorias/arbol.ts`), subcategorías también en Tecnología (chips y filtro lateral jerárquico) y expansión automática padre → subcategorías en promociones, cotizaciones, búsqueda del catálogo, filtro de productos del panel y mosaicos Open Graph.
- **SQL aditivo aplicado** (cero `DROP` y cero `ALTER ... TYPE`, sin variables de entorno nuevas ni cron):
```sql
ALTER TABLE "categories" ADD COLUMN "previousSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "categories_parentId_idx" ON "categories"("parentId");
CREATE INDEX "categories_isDepartment_sortOrder_idx" ON "categories"("isDepartment", "sortOrder");
CREATE INDEX "products_status_categoryId_idx" ON "products"("status", "categoryId");
CREATE INDEX "products_categoryId_deletedAt_idx" ON "products"("categoryId", "deletedAt");
```
- **Vuelta atrás** (si hiciera falta, en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.125 && npm install && bash scripts/deploy.sh --sin-pull` (las columnas e índices aditivos no afectan a `rc.125`).


## 01/12 · G-78: Productos 2.0 (stock/precio directo, Kardex, editor por pestañas, edición en lote, carga .json y retiro SADES) (de rc.124 a `v1.0.0-rc.125`)
Subida a producción por SSH (`ssh electroshop`, respaldo previo `~/respaldo-antes-rc125.dump` de `1.5M`, `npx prisma db push --skip-generate --accept-data-loss=false` tras verificar SQL 100 % aditivo y `bash scripts/deploy.sh --sin-pull`). Comprobada en el servidor y desde fuera el 01/12/2026 (`git describe --tags` `v1.0.0-rc.125`, PM2 `electroshop` `online` en `.next-a` sobre `127.0.0.1:3000` sin errores posteriores al reinicio, `https://electroshopve.com/` responde `200`, `/productos` responde `200` también para bots `facebookexternalhit/1.1` y `WhatsApp/2.24`, `/api/settings/public` `200`, `/admin/products` `307`, `/api/admin/products/inexistente/stock` `401` y `/api/webhooks/sades` `404` confirmando el retiro de SADES).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.125"): revisar stock/precio directo y Kardex desde la lista, editor directo por pestañas (`FichaProducto`) y compuerta al publicar, creación en 4 pasos, Edición en lote por vistas con `Antes → Después`, `Importar (.json)` en 4 pasos y filtros compactos en escritorio y móvil (`360 px`).

### El bloque que se subió: `v1.0.0-rc.125` (G-78)
- **Commit:** `bae94b10` (merge de `gemini/G-78` `[5f0b4ebb]`, etiqueta `v1.0.0-rc.125`).
- **G-78 · Productos 2.0 (`Productos 2.0.0`, `Marco del panel 1.24.2`, `Órdenes y pagos 1.9.2`, `Cotizaciones 1.6.1`):**
  - Ajuste rápido de stock (`+/−` atómico o `Conteo exacto` con OCC y validación de apartados `409`) y precio directo desde la lista (`CeldaStockDirecto`, `CeldaPrecioDirecto`) + historial **Kardex** por producto (`KardexProducto`, `/api/admin/products/[id]/stock`) alimentado desde un motor central (`lib/inventario/stock.ts`, `lib/inventario/devolver-stock.ts`).
  - Editor directo por pestañas en `/admin/products/[id]` (`FichaProducto`, `useEditorProducto.ts`) con guardado `PATCH` diferencial, edición puntual sin bloquear productos ya publicados, compuerta `validarParaPublicar` (`422` + `ModalCompletarPublicacion`) y confirmación `Antes → Después`.
  - Alta de producto en 4 pasos (`ProductWizard`) con selector `Físico / Digital` inline, subida de fotos visible en móvil (sin `"Agregar por URL"`) y SEO plegable.
  - Nueva **Edición en lote** en 3 vistas (`Precios y stock`, `Peso y medidas`, `Marca y categoría`) con navegación `Tab`/`Enter`, confirmación `Antes → Después`, guardado parcial fila por fila, protección para `DIGITAL` y papelera/restauración en lote (`/api/admin/products/papelera/lote`).
  - `Importar (.json)` guiado en 4 pasos (`herramientas-claras`), filtros compactos (`Filtros.tsx`, `products/page.tsx`) y eliminación de los 7 archivos de SADES / ElectroCaja (integración con L2 Go en tarea aparte). En `lib/auth.ts`, la omisión del 2FA quedó restringida únicamente a `process.env.NODE_ENV === 'development'` (en producción sigue siendo 100 % obligatorio).
- **SQL aditivo aplicado** (cero `DROP` y cero `ALTER ... TYPE`, sin variables de entorno nuevas ni cron): enum `StockMovementReason`, tabla `stock_movements` (`[productId, createdAt DESC]` + FK `ON DELETE CASCADE` a `products`) y 4 índices compuestos en `products` (`[deletedAt, status, createdAt]`, `[deletedAt, status, stock]`, `[deletedAt, supplierId]`, `[deletedAt, updatedAt]`).
- **Vuelta atrás** (si hiciera falta, en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.124 && npm install && bash scripts/deploy.sh --sin-pull` (la tabla e índices aditivos no afectan a `rc.124`).

## 24/11 · G-76 y G-76b: Contabilidad 2.0 (Hub Unificado, SNAT/2026/00093, Forma 99030) y Guía visual PDF/panel (de rc.122 a `v1.0.0-rc.124`)
Subida a producción por SSH (`ssh electroshop`, respaldo previo `~/respaldo-antes-rc124.dump`, `npx prisma db push --skip-generate --accept-data-loss=false` tras verificar diff 100 % aditivo y `bash scripts/deploy.sh --sin-pull`), más instalación y prueba en vivo del cron `/home/luami/cron-contabilidad.sh` (`0 12 * * *`). Comprobada en el servidor y desde fuera el 24/11/2026 (`git describe --tags` `v1.0.0-rc.124`, PM2 `electroshop` `online` en `.next-b` sobre `127.0.0.1:3000` sin errores nuevos, `https://electroshopve.com/` responde `HTTP/2 200`, guarda de versión `/categorias` `204`, `/admin/contabilidad` anónimo `307`, `/api/admin/contabilidad/guia-pdf` anónimo `401`, `/api/cron/contabilidad` `401` sin token y `200` con token devolviendo `{"revisadas":4,"avisos":0,"contingenciasPendientes":0}`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.124"): revisar en vivo las 5 pestañas de `/admin/contabilidad`, la descarga del Paquete Excel de 5 hojas, la Guía rápida + PDF visual de 3 páginas (`docs/guias/Guia-Contadora-ElectroShop.pdf`) y validar acceso con cuenta `ACCOUNTANT`.

### El bloque que se subió: `v1.0.0-rc.123` + `v1.0.0-rc.124` (G-76 y G-76b)
- **Commits:** `11dbf82d` (`v1.0.0-rc.123`, G-76) y `49e411d7` (`v1.0.0-rc.124`, G-76b).
- **G-76 · Contabilidad 2.0 (`Contabilidad 2.0.0`, `Marco del panel 1.24.1`, `Reportes y seguridad 1.2.1`, `Tienda 1.27.1`):** Hub Unificado en 5 pestañas (`Resumen y Cierre`, `Facturación`, `Libros e IVA`, `Movimientos`, `Ajustes de contabilidad` solo dueño), adaptador de Imprenta Digital SNAT/2026/00093 (`TALONARIO` / `SANDBOX` / `PRODUCCION`), Notas de Crédito/Débito, idempotencia, contingencia y retenciones de IVA (`75 %` / `100 %`), libro de compras y gastos con revisión y archivos privados, Hoja IVA con casillas reales SENIAT Forma 99030 (`40, 42, 43/49, 30, 33, 34/36, 20, 39, 66/55, 60, 90`), calendario de obligaciones con cron diario (`POST /api/cron/contabilidad`), cierre mensual firmado con candado y paquete Excel de 5 hojas (`lib/contabilidad/paquete-excel.ts`, sin costos fuera del dueño).
- **G-76b · Guía visual para la contadora (`Contabilidad 2.0.1`):** PDF visual de 3 páginas (`docs/guias/Guia-Contadora-ElectroShop.pdf`, generado con `scripts/generar-guia-contadora.ts`) con 3 códigos QR escaneables (Play Store, App Store y acceso directo), teléfonos dibujados y mapa Forma 99030, bienvenida `AsiFunciona` sin Chispa y modal `Guía rápida` (`ModalGuiaContadora.tsx`) con descarga segura (`GET /api/admin/contabilidad/guia-pdf`).
- **SQL aditivo aplicado** (cero `DROP` y cero `ALTER ... TYPE`): columna `uso` en `talonarios`; 12 columnas (`contingenciaCausal`, `contingenciaReportadaEl`, `emitidaHora`, `estadoTransmision`, `idExterno`, `imprentaProveedor`, `llaveIdempotencia`, `monedaOperacion`, `pdfPrivadoRuta`, `qrVerificacion`, `retencionFecha`, `xmlPrivadoRuta`) + 4 índices en `documentos_fiscales`; y 4 tablas nuevas (`config_contable`, `compras_gastos`, `obligaciones_fiscales`, `periodos_contables`) con sus 5 índices.
- **Cron instalado (`crontab` de `luami`):** `0 12 * * * /home/luami/cron-contabilidad.sh >> /home/luami/cron-contabilidad.log 2>&1` (8:00 a. m. Caracas). Variable `IMPRENTA_DIGITAL_API_KEY` opcional para cuando se active imprenta digital en producción.
- **Vuelta atrás** (si hiciera falta, en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.122 && npm install && bash scripts/deploy.sh --sin-pull`.

## 23/11 · G-75: "Recién llegados" real en portada, `publishedAt` en Edición rápida y orden de `/productos` (de rc.121 a `v1.0.0-rc.122`)
Subida a producción por SSH (`ssh electroshop`, `git pull --ff-only` y `bash scripts/deploy.sh --sin-pull`) y comprobada en el servidor y desde fuera el 23/11/2026 (`https://electroshopve.com/` responde `200` con `1.0.0-rc.122` y `#recien-llegados` muestra exactamente `12` productos únicos recientes en orden cronológico real; `/productos` responde `200`; guarda de versión en `/categorias` responde `204`; PM2 `electroshop` `online` en `.next-a` sobre `127.0.0.1:3000` sin errores nuevos de aplicación).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.122"): subir los nuevos productos y confirmar visualmente en portada (`#recien-llegados`) y `/productos`.

### El bloque que se subió: `v1.0.0-rc.122` (G-75)
- **Commit:** `2544b3bc` (etiqueta `v1.0.0-rc.122`).
- **Cambios:** `getRecienLlegados(120)` + selección directa de los 12 últimos publicados sin tope por categoría ni exclusión por Destacados en `app/page.tsx` (marcando luego sus IDs en `reparto`), `marcarPublicados()` en Edición rápida Modo 1 (`app/api/products/bulk/update/route.ts`) y orden `publishedAt DESC, createdAt DESC, id ASC` en `lib/queries/catalog.ts`.
- **SQL aplicado:** ninguno (sin cambios de `prisma/schema.prisma`), sin variables `.env` nuevas ni cron.
- **Vuelta atrás** (si hiciera falta, en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.121 && npm install && bash scripts/deploy.sh --sin-pull`.

## 21/11 · G-74: Contraste en Contabilidad (`1A`), pestañas en riel segmentado blanco (`2A`) y Studio de Portada + Video Kit 2.0 (`3A`) (de rc.120 a `v1.0.0-rc.121`)
Subida a producción por SSH (`ssh electroshop`, respaldo `~/respaldo-antes-rc121.dump`, `npx prisma db push --skip-generate --accept-data-loss=false` y `bash scripts/deploy.sh --sin-pull`) y comprobada en el servidor y desde fuera el 21/11/2026 (`https://electroshopve.com/` responde `1.0.0-rc.121|b110382a`, PM2 `online` en `.next-b` sobre `127.0.0.1:3000` con 28 líneas base y 0 errores nuevos, rutas públicas `200`, `/admin/marketing` sin sesión `307` y `/api/admin/marketing/portada` sin sesión `401`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.121"): revisar en escritorio y teléfono (`360 px`) la Mesa de la contadora, las pestañas segmentadas del panel y el Studio de Portada.

### El bloque que se subió: `v1.0.0-rc.121` (G-74)
- **Commit:** `b110382a` (etiqueta `v1.0.0-rc.121`).
- **G-74** (`rc.121` · 11 módulos actualizados en `lib/modulos.ts`: `Contabilidad 1.3.3`, `Marco del panel 1.24.0`, `Marketing 1.31.0`, `Tienda 1.26.0`, `Productos 1.19.3`, `Ofertas y cupones 1.4.1`, `ElectroStudio 2.6.2`, `Cursos 1.4.1`, `Clientes 1.11.1`, `Ajustes 1.10.1`, `Cuenta 1.15.2`):
  - **1A · Mesa de la contadora (`MesaContadora.tsx`):** píldora translúcida blanca (`border-white/20 bg-white/10 text-white` + ícono `text-brand-300`) sobre `bg-brand-700`.
  - **2A · Riel segmentado blanco (`lib/admin-ui.ts`):** `adminTabScroll` + `adminTabList` + hover claro en `adminTab` aplicados en las 12 vistas del panel admin y homologados en `Mi panel → Mi perfil` / `Garantías`.
  - **3A · Studio de Portada (`PortadaStudio.tsx`, `/api/admin/marketing/portada`, `lib/portada.ts`, `app/page.tsx`, `VideoPlayer.tsx`):** steppers de `8 rem`, cinta superior opcional, curaduría en vivo de destacados y estrella del día, orden/visibilidad de 10 bloques del inicio, preview de YouTube + ubicación del video con `VideoPlayer` Kit 2.0, vista previa fija `PC | 360 px` y modal `Antes → Después`.
- **Cambio de base aditivo aplicado en `company_settings`** (sin variables nuevas y sin cron):
```sql
ALTER TABLE "company_settings" ADD COLUMN     "homeBannerEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "homeBannerLink" TEXT,
ADD COLUMN     "homeBannerText" TEXT,
ADD COLUMN     "homeCategoryShelves" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "homeRotateFeatured" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "homeSectionsConfig" TEXT,
ADD COLUMN     "homeVideoPosition" TEXT NOT NULL DEFAULT 'bottom';
```
- **Subir** (en la terminal del servidor): respaldar BD (`pg_dump -Fc`), `cd /var/www/electroshopve && git pull --ff-only && npx prisma db push --skip-generate --accept-data-loss=false && bash scripts/deploy.sh --sin-pull`.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.120 && npm install && bash scripts/deploy.sh --sin-pull`.


## 21/11 · G-73: Kit de marca 2.0, fusiones del Admin Panel, pausa de Promotores y novedades en la Campana (de rc.119 a `v1.0.0-rc.120`)
Subida a producción por SSH (`ssh electroshop`, `bash scripts/deploy.sh --sin-pull`) y comprobada en el servidor y desde fuera el 21/11/2026 (`https://electroshopve.com/` responde `1.0.0-rc.120|e21e685f`, PM2 `online` en `.next-a` sobre `127.0.0.1:3000` sin errores nuevos, rutas públicas `200`, guarda de versión `204` y rutas privadas `307`/`401`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.120"): revisar las 4 pruebas en escritorio y teléfono (`360 px`).

### El bloque que se subió: `v1.0.0-rc.120` (G-73)
- **Commit:** `e21e685f` (etiqueta `v1.0.0-rc.120`).
- **G-73** (`rc.120` · 14 módulos actualizados en `lib/modulos.ts`): Kit de marca 2.0 unificado para Admin, Mi panel y Tienda (`/admin/marca`, `lib/marca.ts`, `lib/admin-ui.ts`), eliminación de los 6 componentes heredados de `components/ui/`, 4 reglas nuevas en `npm run check:marca`, avisos en Top Layer (`popover="manual"`, `ElectroToaster`) y modales nativos `<dialog>.showModal()` (`ModalDialog`, `ConfirmDialog`); menú del Admin Panel consolidado en 6 grupos sin truncado, `Mi seguridad` al pie, Verificaciones en Clientes, Creadores en Cursos y Creadores, división de Marketing (`Vitrina y Portada`, `Correos`, `Promociones y Sorteo` con `Afiliados (en pausa)`), `Documentos legales` y `Sistema y versiones` en Ajustes, pausa de Promotores en Mi panel conservando BD histórica, y novedades legibles en la Campana + pill discreta de recarga (`AvisosDeVersion`). **Sin cambio de base, sin variables de entorno nuevas y sin cron.**
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.119 && npm install && bash scripts/deploy.sh --sin-pull`.


## 20/11 · G-72: Tema de lanzamiento GTA VI (video protagonista + fuente Rockstar Anton + limpieza móvil) y Descripción inteligente en ficha de producto (de rc.116 a `v1.0.0-rc.119`)
Subida a producción por SSH (respaldo `~/respaldo-antes-rc117.dump`, `npx prisma db push` y `scripts/deploy.sh --sin-pull`) y comprobada desde fuera el 20/11/2026 (`https://electroshopve.com/` responde `1.0.0-rc.119|57f0fb51` y `/productos/grand-theft-auto-vi-ps5-psn-codigo` responde `200`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.119"): revisar las 3 pruebas en escritorio y teléfono (`360 px`).

### El bloque que se subió: `v1.0.0-rc.117`, `v1.0.0-rc.118` y `v1.0.0-rc.119` (G-72)
- **Commit:** `57f0fb51` (etiqueta `v1.0.0-rc.119`; adentro, `rc.117` en `277082e0` y `rc.118` en `7526bd05`).
- **G-72** (`rc.117` a `rc.119` · Tienda `1.24.2` + Marketing `1.29.2` + Productos `1.19.1` + Ajustes `1.9.1`): tema temporal de lanzamiento GTA VI (`Marketing → Lanzamiento`, píldora en barra, hero Vice City con wordmark oficial blanco en una línea, tráiler protagonista a 7 de 12 columnas, barra glass discreta Opción A sin textos genéricos inferiores ni verde menta fuera del kit, precio en fuente display Rockstar `Anton` centrado en móvil y selector simétrico PS5/Xbox con logos oficiales, modal de tráiler y fila de 4 productos) y grilla inteligente para `Descripción` en `/productos/[id]`.
- **Cambio de base aditivo aplicado en `company_settings`** (sin variables nuevas y sin cron):
```sql
ALTER TABLE "company_settings" ADD COLUMN     "launchThemeEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "launchThemeEyebrow" TEXT,
ADD COLUMN     "launchThemeFrom" DATE,
ADD COLUMN     "launchThemeLogo" TEXT,
ADD COLUMN     "launchThemePalette" TEXT NOT NULL DEFAULT 'vice',
ADD COLUMN     "launchThemePillText" TEXT,
ADD COLUMN     "launchThemeProductId" TEXT,
ADD COLUMN     "launchThemeProductIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "launchThemeShelfTitle" TEXT,
ADD COLUMN     "launchThemeSubtitle" TEXT,
ADD COLUMN     "launchThemeTitle" TEXT,
ADD COLUMN     "launchThemeTrailerUrl" TEXT,
ADD COLUMN     "launchThemeUntil" DATE;
```
- **Subir** (en la terminal del servidor): respaldar PostgreSQL (`pg_dump -Fc`), `cd /var/www/electroshopve && git pull --ff-only && npx prisma db push && bash scripts/deploy.sh --sin-pull`. Al terminar, `git describe --tags` dice `v1.0.0-rc.117`.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.116 && npm install && bash scripts/deploy.sh --sin-pull` (las 13 columnas aditivas de `company_settings` tienen valor por defecto o nulo y no afectan a `rc.116`).


## 20/11 · G-71: ElectroStudio 2.6.0 (Fases 1 y 2) y Marco del panel 1.22.1 (de rc.115 a `v1.0.0-rc.116`)
Subida a producción y comprobada desde fuera el 20/11/2026 (`https://electroshopve.com/` respondió `1.0.0-rc.116|2a056597`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.116"): las 4 pruebas de ElectroStudio en escritorio y teléfono.

### El bloque que se subió: `v1.0.0-rc.116` (G-71)
- **Commit:** `2a056597` (etiqueta `v1.0.0-rc.116`).
- **G-71** (`rc.116` · ElectroStudio `2.6.0` + Marco del panel `1.22.1`): Fases 1 y 2 de ElectroStudio — corrección de bugs Chrome/móvil, pasos honestos, Paso 4 en 4 pestañas + soltar texto de la plantilla (`C-271`), editor móvil Variante A con `Mover en lienzo` fullscreen, nuevo Home con Radar en vivo (`/api/admin/studio/radar`), `Ajustes de marca` en cajón propio, calendario `Semana` accionable y `Resultados` con `Repetir fórmula`. **Sin cambio de base, sin variables y sin cron.**
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.115 && npm install && bash scripts/deploy.sh --sin-pull`.


## 20/11 · G-70: Reportes por prioridad y Ventas ordenadas con tablas cebra y píldoras vibrantes (de rc.114 a `v1.0.0-rc.115`)
Subida a producción y comprobada desde fuera el 20/11/2026 (`https://electroshopve.com/` responde `1.0.0-rc.115|37cebdfb`).

**Falta que el equipo lo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.115"): las 3 pruebas visuales en producción.

### El bloque que se subió: `v1.0.0-rc.115` (G-70)
- **Commit:** `37cebdfb` (etiqueta `v1.0.0-rc.115`).
- **G-70** (rc.115): Reportes reorganizado por prioridad y las 5 pantallas de Ventas (Órdenes, Cotizaciones, Transacciones, Garantías y Gift Cards) con cabecera compacta, botones `Filtros` alineados, tabla cebra y bordes en gris neutro puro (`#d4d4d4` / `#bdbdbd`) sin rayas tipo Excel en escritorio, caja visible en Notas internas del detalle de orden y vibración suave cada 3,6 s únicamente en las píldoras de pendiente del panel admin. **Sin cambio de base, sin variables y sin cron.**
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`. Al terminar, `git describe --tags` debe decir `v1.0.0-rc.115`.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.114 && npm install && bash scripts/deploy.sh --sin-pull`.


## 18/11 · C-299 y C-298: el aviso del dispositivo de confianza y Ajustes → IA por prioridad (de rc.111 a `v1.0.0-rc.113`)
La subió el equipo el 18/11; la portada la sirve desde las 3:41 p. m. (`2026-11-18T19:41:02Z`). No quedó anotado quién la subió. Claude la vio al empezar C-302 y pasó el bloque aquí.

**Lo comprobado, el 18/11, desde fuera (como un visitante):**
- la portada dice `1.0.0-rc.113|7f7c6f28` (el commit de `main` con C-301, que solo cambia documentos);
- sin sesión, `/api/admin/ia` responde 401;
- `/sorteo` y el catálogo cargan; **el producto estrella sigue sin elegir** (no sale "Descubre el producto estrella" ni el sello "+10 boletos").

**Falta que el equipo lo mire** (`SIGUIENTE.md`, "Por confirmar de rc.113"): las 2 pruebas.

### El bloque que se subió: `v1.0.0-rc.113` (C-299 y C-298)
- **Commit:** `7f7c6f28` (etiqueta `v1.0.0-rc.113`; adentro, `v1.0.0-rc.112`).
Producción está en `v1.0.0-rc.111` (`6f5f2eaa`): la subió el equipo y Claude la vio desde fuera el 18/11 en la noche (bloque en `HISTORIAL.md`). Faltan rc.112 y rc.113. Si entran más tareas antes de subir, se suman aquí.
- **C-299** (rc.112): el aviso "Marcaste un dispositivo de confianza" sale solo a un correo comprobado (a una dirección sin comprobar rebotaba).
- **C-298** (rc.113): Ajustes → IA por prioridad, con plegables.
- **Sin cambio de base, sin variables y sin cron.**
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`. Al terminar, `git describe --tags` debe decir `v1.0.0-rc.113`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (antes, recarga el panel con Ctrl+R):
  1. **IA por prioridad** (C-298, unos 3 minutos, en la computadora y en el teléfono, con la cuenta del dueño): Ajustes → IA.
     - Arriba el estado; debajo El motor y Consumo y fallas, abiertos; Proveedores y claves, Los usos de la IA, Reglas y Guía, plegados, cada uno con su resumen ("1 de 4 con clave" o los que tengan clave, "6 usos"…);
     - toca "Los usos de la IA" y después "Respuesta a una consulta": salen Instrucciones, Probar y Motor;
     - en El motor elige otro modelo: "Revisar y publicar" muestra el antes → después y a cuántos usos les cambia ("Cambia 6 de 6 usos", o menos si un uso tiene su propio motor). **No publiques:** vuelve a elegir el de ahora.
  2. **El aviso del dispositivo de confianza** (C-299, un minuto, con la cuenta del dueño): entra con el número y marca "No pedir el número…". Ya no llega el rebote de `mailer-daemon` («Delivery Status Notification»).
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.111 && npm install && bash scripts/deploy.sh --sin-pull`. Para quitar solo C-298: `v1.0.0-rc.112`.


## 18/11 · C-296, C-292, C-293, C-294 y C-297: Chispa 3.1, la IA con proveedores, Ajustes ordenado y el sorteo que vende (de rc.106 a `v1.0.0-rc.111`)
La subió el equipo el 18/11, con el bloque de `SIGUIENTE.md`. No quedó anotado quién ni a qué hora. Claude lo vio el 18/11 en la noche, mientras sacaba las capturas para el kit de marca, y pasó el bloque aquí (C-301).

**Lo comprobado, el 18/11 en la noche, desde fuera (como un visitante):**
- la portada dice `1.0.0-rc.111|6f5f2eaa`. Como el guion no sirve una versión nueva con la base distinta, el SQL quedó aplicado;
- la portada, `/sorteo`, las fichas, Gift Cards, Ferretería, Ideas para regalar y Categorías se ven bien en la computadora y en el teléfono (capturas en el kit de marca);
- **la regla nueva del sorteo está aplicada:** la ficha del Nintendo Switch 2 ($1.087,98) dice "Con esta compra ganas 105 boletos" y la del televisor de $499,31, "45 boletos". `/sorteo` muestra "Así se ve tu boleto" y los tres caminos;
- sin sesión, `/api/admin/ia` responde 401 y `/admin/settings` lleva al login (307).
- **No se pudo mirar en el servidor:** las tablas nuevas, el registro de PM2 y el respaldo `~/respaldo-antes-rc108.dump`.
- **Falta el producto estrella:** `/sorteo` todavía no muestra "Descubre el producto estrella" (se elige en Marketing → Sorteo).

**Falta que el equipo lo mire** (`SIGUIENTE.md`, "Por confirmar de rc.111"): las 5 pruebas.

### El bloque que se subió: `v1.0.0-rc.111` (C-296, C-292, C-293, C-294 y C-297)
- **Commit:** `6f5f2eaa` (etiqueta `v1.0.0-rc.111`; adentro, `v1.0.0-rc.107` a `v1.0.0-rc.110`).
- **C-292** (rc.108) trae un **cambio de base aditivo:** una tabla nueva y seis columnas, sin `DROP` ni cambios de tipo. Sin variables nuevas y sin cron.
```sql
ALTER TABLE "ia_ajustes" ADD COLUMN     "porUso" JSONB,
ADD COLUMN     "proveedor" TEXT,
ADD COLUMN     "respaldo" TEXT;
ALTER TABLE "ia_pedidos" ADD COLUMN     "noSirvioAt" TIMESTAMP(3),
ADD COLUMN     "noSirvioMotivo" TEXT,
ADD COLUMN     "noSirvioPorId" TEXT;
CREATE TABLE "ia_proveedores" (
    "id" TEXT NOT NULL,
    "claveCifrada" TEXT,
    "claveCambiadaAt" TIMESTAMP(3),
    "modelo" TEXT,
    "precioEntrada" DECIMAL(10,4),
    "precioSalida" DECIMAL(10,4),
    "actualizadoPorId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ia_proveedores_pkey" PRIMARY KEY ("id")
);
```
- **C-297** (rc.111, el sorteo que vende) trae otro **cambio de base aditivo:** cuatro columnas en `sorteos`, cuyo valor por defecto mantiene la regla de antes (1 boleto por compra, sin escala ni reseñas), y la tabla `sorteo_estrellas`. Sin variables nuevas y sin cron. `deploy.sh` muestra este SQL junto con el de C-292:
```sql
ALTER TABLE "sorteos" ADD COLUMN     "boletosPorCompra" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "boletosPorEscala" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "boletosPorResena" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "escalaUSD" DECIMAL(65,30) NOT NULL DEFAULT 0;
CREATE TABLE "sorteo_estrellas" (
    "id" TEXT NOT NULL,
    "sorteoId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "desde" TIMESTAMP(3) NOT NULL,
    "hasta" TIMESTAMP(3) NOT NULL,
    "boletos" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sorteo_estrellas_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "sorteo_estrellas_sorteoId_desde_idx" ON "sorteo_estrellas"("sorteoId", "desde");
ALTER TABLE "sorteo_estrellas" ADD CONSTRAINT "sorteo_estrellas_sorteoId_fkey" FOREIGN KEY ("sorteoId") REFERENCES "sorteos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sorteo_estrellas" ADD CONSTRAINT "sorteo_estrellas_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```
- **SQL de datos (C-297, la regla nueva del sorteo):** `UPDATE "sorteos" SET "boletosPorCompra" = 2, "escalaUSD" = 50, "boletosPorEscala" = 5, "boletosPorResena" = 1, "updatedAt" = now() WHERE activo AND "sorteadoAt" IS NULL` (debía decir `UPDATE 1`).
- **Vuelta atrás:** `git reset --hard v1.0.0-rc.106 && npm install && bash scripts/deploy.sh --sin-pull`. La tabla y las columnas nuevas pueden quedarse.


## 18/11 · C-290, C-291 y C-295: los dos pasos, el dispositivo de confianza y ElectroStudio en el teléfono (de rc.103 a `v1.0.0-rc.106`)
La subió el equipo a mano en la terminal del servidor, con los pasos del bloque, el 18/11 cerca de las 10:17 a. m. (desde la PC de Claude de ese momento no había acceso SSH): el respaldo, `git pull --ff-only` y `deploy.sh --sin-pull`, el SQL de C-291 con `npx prisma db push`, y el guion otra vez. Sin variables nuevas y sin cron. C-296 (rc.107) entró a `main` después del `git pull` y quedó para el bloque siguiente.

**Lo comprobado, el 18/11, desde fuera (como un visitante):**
- la portada dice `1.0.0-rc.106|8dae211c`. Como el guion no sirve una versión nueva con la base distinta, el SQL quedó aplicado;
- la portada, Productos, Categorías, `/sorteo`, `robots.txt` y `/api/settings/public` responden 200;
- sin sesión, `/admin/studio`, `/admin/seguridad` y `/admin/settings` llevan al login (307), y `/api/admin/studio/flyers`, `/api/admin/studio/telegram`, `/api/admin/dos-pasos`, `/api/admin/equipo` y `/api/admin/ia` responden 401;
- una pestaña de otra versión recibe 204 en `/categorias` (se recarga entera).
- **No se pudo mirar en el servidor** (sin SSH): las tablas nuevas, el registro de errores de PM2 y que exista el respaldo `~/respaldo-antes-rc106.dump`.
- **Antes de subir:** C-290 y C-291, lo de sus estados (59 de 59 por HTTP y en el navegador para C-291); C-295, 48 de 48 en Firefox como teléfono, con "reducir movimiento" y en la computadora (`estado/C-295.md`).

**Falta que el equipo lo mire** (`SIGUIENTE.md`, "Por confirmar de rc.106"): las 8 pruebas.

### El bloque que se subió: `v1.0.0-rc.106` (C-290, C-291 y C-295)
- **Commit:** `8dae211c` (etiqueta `v1.0.0-rc.106`; adentro, `v1.0.0-rc.104` y `v1.0.0-rc.105`).
- **SQL (aditivo, de C-291):**
```sql
ALTER TABLE "user_sessions" ADD COLUMN     "confirmadoAt" TIMESTAMP(3),
ADD COLUMN     "segundoPaso" TEXT;
CREATE TABLE "dispositivos_confianza" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "huella" TEXT NOT NULL,
    "dispositivo" TEXT NOT NULL,
    "ip" TEXT,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "venceAt" TIMESTAMP(3) NOT NULL,
    "ultimoUsoAt" TIMESTAMP(3),
    "quitadoAt" TIMESTAMP(3),
    "motivoQuitado" TEXT,
    CONSTRAINT "dispositivos_confianza_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "dispositivos_confianza_huella_idx" ON "dispositivos_confianza"("huella");
CREATE INDEX "dispositivos_confianza_userId_idx" ON "dispositivos_confianza"("userId");
ALTER TABLE "dispositivos_confianza" ADD CONSTRAINT "dispositivos_confianza_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.103 && npm install && bash scripts/deploy.sh --sin-pull`. La tabla y las columnas nuevas se pueden quedar: rc.103 no las usa. Solo ElectroStudio en el teléfono: `v1.0.0-rc.105`.

## 18/11 · C-288, Claude en el panel: ajustes y reglas estrictas (de rc.102 a `v1.0.0-rc.103`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida (18/11), cerca de las 8:05 a. m.:
1. `git pull --ff-only` y `deploy.sh --sin-pull`. El guion paró por el cambio de base y mostró el SQL: solo los 3 `CREATE TABLE` y los 3 `CREATE INDEX` de abajo, sin `DROP` ni `ALTER`.
2. `npx prisma db push` y el guion otra vez. Terminó en "Listo: sirviendo .next-a (e82052e3 Merge branch 'claude/C-288')".

Sin variables nuevas y sin cron.

**Lo comprobado, el 18/11:**
- **En el servidor:**
  - `git describe --tags` dice `v1.0.0-rc.103` y la tienda escucha en `127.0.0.1:3000`;
  - las tres tablas existen, vacías: sin ajustes guardados, Claude sigue con el `.env` como antes;
  - el registro de errores de PM2 no tiene líneas nuevas (18 antes y 18 después).
- **Desde fuera, como un visitante:**
  - la portada dice `1.0.0-rc.103|e82052e3`;
  - la portada, Productos, `/sorteo` y `/api/settings/public` responden 200;
  - `/admin/settings` sin sesión lleva al login (307);
  - `/api/admin/ia` y `PUT /api/admin/ia/clave` responden 401.
- **Antes de subir,** en la tienda de prueba con Anthropic simulado: lo de `estado/C-288.md` (76 casos de reglas, 32 de 32 de punta a punta, la pantalla a 4 anchos).

**Falta que el equipo lo mire** (`SIGUIENTE.md`, "Por confirmar de rc.103"): las 3 pruebas.

### El bloque que se subió: `v1.0.0-rc.103` (C-288)
- **Commit:** `e82052e3` (etiqueta `v1.0.0-rc.103`).
- **SQL (aditivo):**
```sql
CREATE TABLE "ia_ajustes" ("id" TEXT NOT NULL DEFAULT 'default', "modelo" TEXT, "esfuerzo" TEXT, "claveCifrada" TEXT, "claveCambiadaAt" TIMESTAMP(3), "frases" JSONB, "instrucciones" JSONB, "actualizadoPorId" TEXT, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "ia_ajustes_pkey" PRIMARY KEY ("id"));
CREATE TABLE "ia_pedidos" ("id" TEXT NOT NULL, "uso" TEXT NOT NULL, "proveedor" TEXT NOT NULL DEFAULT 'anthropic', "modelo" TEXT NOT NULL, "esfuerzo" TEXT, "entrada" INTEGER NOT NULL DEFAULT 0, "salida" INTEGER NOT NULL DEFAULT 0, "busquedas" INTEGER NOT NULL DEFAULT 0, "costoUsd" DECIMAL(12,6) NOT NULL DEFAULT 0, "ms" INTEGER NOT NULL, "falla" TEXT, "detalle" TEXT, "reintento" BOOLEAN NOT NULL DEFAULT false, "usuarioId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "ia_pedidos_pkey" PRIMARY KEY ("id"));
CREATE TABLE "ia_atajadas" ("id" TEXT NOT NULL, "uso" TEXT NOT NULL, "regla" TEXT NOT NULL, "accion" TEXT NOT NULL, "antes" TEXT NOT NULL, "despues" TEXT, "referencia" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "ia_atajadas_pkey" PRIMARY KEY ("id"));
CREATE INDEX "ia_pedidos_createdAt_idx" ON "ia_pedidos"("createdAt");
CREATE INDEX "ia_pedidos_uso_createdAt_idx" ON "ia_pedidos"("uso", "createdAt");
CREATE INDEX "ia_atajadas_createdAt_idx" ON "ia_atajadas"("createdAt");
```
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.102 && npm install && bash scripts/deploy.sh --sin-pull`. Las tablas nuevas se pueden quedar: rc.102 no las usa.

## 17/11 · C-287, ElectroStudio y Claude en Productos (de rc.101 a `v1.0.0-rc.102`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida, cerca de las 3:05 p. m.: `git pull --ff-only` y `deploy.sh --sin-pull`, sin base, sin SQL y sin cron. Terminó en "Listo: sirviendo .next-b (417f2769 Merge branch 'claude/C-287')".

**Lo comprobado, el 17/11:**
- **En el servidor:** `git describe --tags` dice `v1.0.0-rc.102` y la tienda escucha en `127.0.0.1:3000`. El registro de errores de PM2 no tiene líneas nuevas (98 antes y 98 después).
- **Desde fuera, como un visitante:** la portada dice `1.0.0-rc.102|417f2769`; la portada, Productos, `/sorteo` y `/api/settings/public` responden 200; `/admin/studio` sin sesión lleva al login (307) y `/api/admin/studio/telegram` responde 401.
- **Antes de subir,** en la tienda de prueba: lo de `estado/C-287.md` (arrastrar el título y guardarlo, el diálogo y la imagen a Telegram con el bot simulado).

**Falta que el equipo lo mire** (`SIGUIENTE.md`, "Por confirmar de rc.102"): las 5 pruebas.

### El bloque que se subió: `v1.0.0-rc.102` (C-287)
Producción está en `v1.0.0-rc.101` (`b76157f`); su bloque está en `HISTORIAL.md`. Era el único bloque pendiente.
- Sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.102`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (unos 10 minutos; antes, recarga el panel con Ctrl+R):
  1. **ElectroStudio, imagen** (en la computadora): en una historia, el botón "Imagen". Sale "¿Qué hago con la imagen?" con tres opciones. "Mandarlo por Telegram": llega al chat del bot como archivo, con el texto de la historia.
  2. **ElectroStudio, video** (en el teléfono de marketing): Publicar → "Video" → "Las dos cosas". Se descarga y llega a Telegram; dura entero.
  3. **Arrastrar un título:** en una historia de 1 producto, toma el título de la plantilla con el mouse y suéltalo más abajo. Queda ahí al recargar, y "A su lugar" lo devuelve.
  4. **Una historia nueva al toque:** entra a ElectroStudio, elige una plantilla enseguida y cámbiale algo. Arriba dice "Guardado", no "No se pudo guardar".
  5. **Importar productos:** descarga la plantilla y pásasela a claude.ai con la foto de un producto con su etiqueta. Devuelve un solo modelo, confirmado, con sus medidas y, en "notas", de dónde salió cada dato.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.101 && npm install && bash scripts/deploy.sh --sin-pull`. Las historias con títulos corridos se ven con el título en su lugar de siempre con rc.101.


## 17/11 · C-284 y C-285 (de rc.99 a `v1.0.0-rc.101`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida, cerca de las 2:35 p. m., minutos después de publicar el código:
- el respaldo (`~/respaldo-antes-rc101.dump`, 1,4 MB, del tamaño de los anteriores);
- `git pull --ff-only` y `deploy.sh --sin-pull`, que se paró por la base mostrando exactamente el SQL del bloque (la columna `compraId` de `orders` y sus tres índices, sin `DROP` ni cambios de tipo);
- `npx prisma db push` y `deploy.sh --sin-pull` otra vez. Terminó en "Listo: sirviendo .next-a (b76157f8 Merge branch 'claude/C-285')".

**Antes de publicar,** solo leyendo en el servidor: nginx le pasa a la tienda el dominio que pidió el navegador (`Host`), y `NEXTAUTH_URL` y `NEXT_PUBLIC_BASE_URL` son el dominio de la tienda. De eso depende que la revisión del origen reconozca lo suyo.

**Lo comprobado, el 17/11:**
- **El origen, lo primero** (desde fuera, con un `POST` a `/api/contact` sin datos): con el `Origin` de la tienda, con `www.`, sin `Origin` y con `null` responde 400 (faltan los datos, o sea que pasó la revisión); con el de otro sitio, y con un dominio que solo empieza igual, 403 "Origen no permitido". Leer desde otro sitio sigue respondiendo 200, y el aviso de presencia de la tienda, 204. Un `PATCH` a las órdenes desde otro sitio, 403.
- **En el servidor:**
  - `git describe --tags` dice `v1.0.0-rc.101` y la tienda escucha en `127.0.0.1:3000`, sin reinicios después del cambio;
  - la columna `compraId` y los tres índices están en la base, y el segundo `deploy.sh` pasó el paso de la base sin pararse;
  - el registro de errores de PM2 no tiene líneas nuevas (98 antes y 98 después, también después de las pruebas).
- **Desde fuera, como un visitante:**
  - la portada dice `1.0.0-rc.101|b76157f8`; la portada, Productos, Categorías, `/sorteo`, entrar, registrarse, contacto, gift cards, servicios, cursos y canjear responden 200;
  - `/api/public/stats` responde 404;
  - sin sesión, las API privadas responden 401 (los Puntos ES, las órdenes, el creador, las del panel) y también un `POST` desde la propia tienda a órdenes, a la verificación del Pago Móvil, a la recarga y a las subidas;
  - un enlace de activación inventado, y uno con la marca de la huella, 400; pedir otro enlace para un correo sin cuenta da la respuesta de siempre;
  - una pestaña de otra versión recibe 204 al navegar; la imagen para compartir de la portada, el `manifest`, el feed y el sitemap siguen en su lugar.
- **Con sesión:** se probó en la tienda de prueba, sobre el mismo código (21 de 21 de cada tarea, las regresiones, la prueba de humo 60 de 60 y el registro y la recuperación en el navegador), porque desde fuera no hay una cuenta de cliente ni de administrador.

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.101"): sobre todo entrar al panel y guardar algo, una compra, y crear una cuenta o recuperar una contraseña con el enlace del correo. **Y el 18/11 después de las 2:35 p. m.** ya se puede quitar el respaldo de los enlaces viejos (`PLAN.md` §5.2).

### El bloque que se subió: `v1.0.0-rc.101` (C-284 y C-285)
Producción está en `v1.0.0-rc.99` (`4bb9c1c`); su bloque está en `HISTORIAL.md`. Era el único bloque pendiente.
- **C-284 (rc.100):** dinero, lo que quedó de la auditoría (`estado/C-284.md`).
  - **Cambia la base: una columna nueva (`compraId` en `orders`) y tres índices, aditivo.** `deploy.sh` se para y muestra esto, y nada más. Si es igual, `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez:
```sql
-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "compraId" TEXT;

-- CreateIndex
CREATE INDEX "orders_compraId_idx" ON "orders"("compraId");

-- CreateIndex
CREATE INDEX "orders_userId_createdAt_idx" ON "orders"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "orders_status_createdAt_idx" ON "orders"("status", "createdAt");
```
  - Sin variables nuevas, sin SQL de datos, sin cron y sin dependencias nuevas.
- **C-285 (rc.101):** acceso y seguridad, lo que quedó de la auditoría (`estado/C-285.md`). Sin cambio de base, sin variables nuevas, sin cron y sin dependencias nuevas.
- **Respaldo antes** (en la terminal del servidor): `cd /var/www/electroshopve && DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc101.dump`
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Se para por la base (arriba): `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.101`, o una mayor si entró otra tarea antes del `git pull`.
- **Lo primero después de subir** (desde cualquier terminal; lo hace Claude si sube él): que la tienda acepte lo suyo y rechace lo ajeno.
  - `curl -s -o /dev/null -w '%{http_code}\n' -X POST https://electroshopve.com/api/contact -H 'Origin: https://electroshopve.com' -H 'Content-Type: application/json' -d '{}'` debe dar **400** (faltan los datos), no 403.
  - Lo mismo con `-H 'Origin: https://otro.sitio'` debe dar **403**.
  - Si el primero da 403, la tienda no reconoce su propia dirección: vuelta atrás (abajo) y avisa a Claude.
- **Pruebas de C-284** (unos 10 minutos). Antes, recarga la tienda y el panel (Ctrl+R):
  1. **Una compra** (con tu cuenta de cliente, como siempre): llega al final y queda una sola orden en Mi panel → Mis pedidos. Si puedes, toca "Completar pedido" dos veces seguidas: sigue siendo una.
  2. **Una recarga manual** (Zelle o transferencia, con una cuenta de prueba; después la rechazas desde Transacciones): al equipo le llega "Recarga por aprobar", como siempre.
  3. **Una recarga por Pago Móvil** (solo si hay una de verdad, no hace falta forzarla): al pedirla ya no llega "Recarga por aprobar"; se aprueba sola al verificar el pago. Si el pago no alcanza, llega "Recarga por revisar".
  4. **Un código digital** (solo si hay una venta digital de verdad): se entrega desde la orden como siempre.
  5. **Una garantía** (solo si hay una de verdad por resolver): devolver en Puntos ES funciona como siempre.
- **Pruebas de C-285** (unos 10 minutos):
  1. **Entrar y usar el panel** (en la computadora): entra con tu cuenta y tus dos pasos, y guarda cualquier cosa (una nota en una orden, por ejemplo): se guarda como siempre. Si algo que guardas responde "Origen no permitido", avísale a Claude con la pantalla.
  2. **Comprar o agregar al carrito** (en el teléfono, con tu cuenta de cliente): agregar un producto y abrir el carrito funciona como siempre.
  3. **Recuperar la contraseña** (con una cuenta de cliente de prueba): "¿Olvidaste tu contraseña?" → llega el correo → el enlace abre la pantalla y la contraseña nueva entra.
  4. **Crear una cuenta** (con un correo tuyo que no tenga cuenta): llega el correo de activación y el enlace la activa. En el checkout o en Mi perfil, "Reenviar" dice "Te enviamos un nuevo enlace" y, si lo tocas otra vez enseguida, cuántos segundos esperar.
  5. **La contraseña mala** (en una ventana de incógnito, con la cuenta de prueba): falla la contraseña seis veces: dice cuánto esperar. Desde el teléfono con datos (otra conexión), esa misma cuenta entra con la contraseña buena.
  6. **Contacto:** manda un mensaje desde `/contacto` con tu correo: llega a Consultas y te llega "recibimos tu mensaje".
  7. **El panel del creador** (solo si hay un creador activo): su perfil se ve y se guarda como siempre.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.99 && git checkout v1.0.0-rc.101 -- prisma/schema.prisma && npm install && bash scripts/deploy.sh --sin-pull`.
  - El segundo paso deja el esquema nuevo con el código de rc.99, para que `deploy.sh` no se pare pidiendo quitar la columna: la columna `compraId` y los índices se quedan, y al código anterior no le molestan (compila igual; se comprobó).
  - Las compras hechas con rc.100 conservan su llave para cuando vuelva.
  - Los enlaces de activación o de recuperación creados con rc.101 quedan guardados como huella y la versión anterior no los reconoce: quien tenga uno pide otro (duran 24 horas y 1 hora).



## 17/11 · C-286, los videos de ElectroStudio (de rc.98 a `v1.0.0-rc.99`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida (marketing la esperaba), cerca de la 1:50 p. m.: `git pull --ff-only` y `deploy.sh --sin-pull`, sin base, sin SQL y sin cron. Terminó en "Listo: sirviendo .next-b (4bb9c1c6 Merge branch 'claude/C-286')".

**Lo comprobado, el 17/11:**
- **En el servidor:** `git describe --tags` dice `v1.0.0-rc.99`, la tienda escucha en `127.0.0.1:3000` y `mp4-muxer` quedó instalada. El registro de errores de PM2 no tiene líneas nuevas (98 antes y 98 después).
  - Las 45 que sumó desde rc.98 son 15 pedidos de afuera con un identificador falso de acción del servidor ("r2s"), que Next rechaza: un escáner automático. No vienen del Dashboard.
- **Desde fuera, como un visitante:** la portada dice `1.0.0-rc.99|4bb9c1c6`; la portada, Productos, `/sorteo` y `/api/settings/public` responden 200; `/admin/studio` sin sesión lleva al login (307) y la ruta nueva, `POST /api/admin/studio/telegram`, responde 401.
- **Antes de subir,** en la tienda de prueba: lo de `estado/C-286.md` (el MP4 de ElectroStudio con `ffprobe`: 15,000 s y 900 cuadros a 60, y la ruta de Telegram 6 de 6 con el bot simulado).

**Falta que el equipo lo mire** (`SIGUIENTE.md`, "Por confirmar de rc.99"): las 5 pruebas, sobre todo la del teléfono de marketing.

### El bloque que se subió: `v1.0.0-rc.99` (C-286)
Producción está en `v1.0.0-rc.98` (`342c56f`); su bloque está en `HISTORIAL.md`. Era el único bloque pendiente.
- Sin cambio de base, sin SQL, sin variables nuevas y sin cron. Trae una dependencia nueva (`mp4-muxer`), que instala `deploy.sh`.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.99`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (unos 10 minutos). Antes, recarga el panel (Ctrl+R):
  1. **En el teléfono de marketing, con Chrome:** ElectroStudio → una historia → Animación: 15 s → Publicar → "Descargar video". Sale "Armando el video: N %" y se descarga. Ábrelo en la galería: dura los 15 s enteros.
  2. **Telegram:** el mismo video llega al chat del bot con el texto de la historia, en Full HD, y el panel dice "Listo en Telegram". Ábrelo ahí: también dura 15 s.
  3. **En la computadora:** lo mismo con otra historia; el video se ve entero en el reproductor de la PC.
  4. **Apagarlo** (solo si no lo quieren en Telegram): Notificaciones → Qué avisar → Marketing → "Video de ElectroStudio", la casilla de Telegram.
  5. **El flyer del sorteo** (un cliente con boletos, en el teléfono): "Video" → se descarga y dura entero.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.98 && npm install && bash scripts/deploy.sh --sin-pull`.


## 17/11 · C-279, el Dashboard nuevo (de rc.97 a `v1.0.0-rc.98`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida, cerca de la 1:05 p. m.: `git pull --ff-only` y `deploy.sh --sin-pull`, sin base, sin SQL y sin cron. Terminó en "Listo: sirviendo .next-a (342c56f0 Merge branch 'claude/C-279')".

**Lo comprobado, el 17/11:**
- **En el servidor:** `git describe --tags` dice `v1.0.0-rc.98` y la tienda escucha en `127.0.0.1:3000`. El registro de errores de PM2 no tiene líneas nuevas (53 antes y 53 después).
- **Desde fuera, como un visitante:** la portada dice `1.0.0-rc.98|342c56f0`; la portada, Productos, `/sorteo` y `/api/settings/public` responden 200; `/admin` sin sesión lleva al login (307) y el buscador nuevo, `/api/admin/buscar`, responde 401.
- **Antes de subir,** en la tienda de prueba: lo de `estado/C-279.md` (el Dashboard a cinco anchos, Personalizar con la esquina, las plantillas y Listo, Ctrl K y guardar la existencia desde el tablero).

**Falta que el equipo lo mire** (`SIGUIENTE.md`, "Por confirmar de rc.98"): las 7 pruebas, unos 10 minutos.

### El bloque que se subió: `v1.0.0-rc.98` (C-279)
Producción está en `v1.0.0-rc.97` (`552a434`); su bloque está en `HISTORIAL.md`. Era el único bloque pendiente.
- Sin cambio de base, sin SQL, sin variables nuevas y sin cron. No hace falta respaldo: los tableros guardados de antes (chico, mediano y ancho) se leen solos.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.98`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (unos 10 minutos, en la computadora con Chrome; la 6, también en el teléfono). Antes, recarga el panel (Ctrl+R):
  1. **La recepción:** el Dashboard abre con el saludo y tu nombre, la frase de lo que toca hoy, los pasos del día al costado y, a la derecha, la tasa, el corte de las 2:00 p. m. y quién está en la tienda. Ya no dice "Dashboard" en grande.
  2. **Un paso del día:** toca el primero (por ejemplo "Confirmar los pagos"): baja hasta "Por atender" y la marca; "Revisar el pago" abre esa orden en Órdenes.
  3. **Ctrl K:** escribe el nombre de un producto, y después el número de una orden: aparecen y Enter los abre. Escape lo cierra.
  4. **Personalizar** (al lado de la fecha): arrastra la esquina de abajo a la derecha de una tarjeta para agrandarla; elige otro tamaño en su menú (el ícono de las flechas); toca la plantilla "Lo justo" y después "Cancelar": vuelve a como estaba. Repite y toca "Listo": recarga la página y queda guardado. "De fábrica" vuelve a la plantilla Dueño.
  5. **La existencia** (solo si hay un producto que se está acabando): en "Se están acabando", el + de uno y "Guardar 1 → 2": el producto queda con 2 (míralo en Productos y déjalo como estaba).
  6. **En el teléfono:** el Dashboard se ve entero, sin salirse a los costados; los pasos del día se deslizan de lado.
  7. **La mesa de la contadora:** con su cuenta (o pídele que entre), la hoja "Así funciona" ya no muestra a Chispa (solo sale la primera vez: si ya la vio, no hace falta).
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.97 && npm install && bash scripts/deploy.sh --sin-pull`. Los tableros guardados con rc.98 (ancho × alto) los lee rc.97 como el tamaño de cada tarjeta por defecto: no se rompe nada.


## 17/11 · C-282 y C-283 (de rc.95 a `v1.0.0-rc.97`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida, cerca de las 10:27 a. m.: `git pull --ff-only` y `deploy.sh --sin-pull`, sin base, sin SQL y sin cron. Las dos versiones (rc.96 y rc.97) entraron en un solo bloque. C-283 se publicó y se subió con minutos de diferencia, porque cerraba fallas de dinero y el repositorio es público. Terminó en "Listo: sirviendo .next-b (552a4347 Merge branch 'claude/C-283')".

**Lo comprobado, el 17/11:**
- **En el servidor:** `git describe --tags` dice `v1.0.0-rc.97` y la tienda escucha en `127.0.0.1:3000`. El registro de errores de PM2 no tiene líneas nuevas (38 antes y 38 después). En la tabla de rutas del build ya no están `/api/cart/reserve` ni `/uploads/products/[filename]`.
- **Desde fuera, como un visitante:**
  - la portada dice `1.0.0-rc.97|552a434`; la portada, Productos, Categorías, `/sorteo`, `/servicios`, el carrito, entrar, `/canjear-gift-card` y `/cursos` responden 200;
  - `/uploads/products/<archivo que no existe>` responde 404 en JSON desde la ruta protegida, con `Cache-Control: no-store`;
  - `/manifest.webmanifest` responde 200 y la portada trae "Saltar al contenido" (C-282);
  - las API privadas siguen en 401 sin sesión, las reseñas de servicios en 200, y una pestaña de otra versión recibe 204.
- **Una consulta de solo lectura en producción** (aprobada por el equipo): ningún Pago Móvil quedó registrado dos veces. Las referencias aprobadas que hay guardadas tienen 4 y 6 dígitos: el banco compara por los últimos dígitos, como supone el arreglo.
- **Antes de subir,** en la tienda de prueba: lo de `estado/C-283.md` (23 de 23 por HTTP, las 50 de C-280 otra vez y la prueba de humo, 60 de 60, con C-282 adentro) y lo de `estado/C-282.md`.

**Falta que el equipo la mire** (`SIGUIENTE.md`, "Por confirmar de rc.97"): las 7 pruebas, unos 15 minutos.

### El bloque que se subió: `v1.0.0-rc.97` (C-282 y C-283)
Producción está en `v1.0.0-rc.95` (`96f2573`); su bloque está en `HISTORIAL.md`. Este es el único bloque pendiente y trae dos versiones.
- **C-282 (rc.96):** la guía web y los arreglos sueltos de la auditoría.
- **C-283 (rc.97):** lo más urgente de dinero de la auditoría.
- Las dos, sin cambio de base, sin SQL, sin variables nuevas y sin cron. No hace falta respaldo.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.97`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (unos 15 minutos; antes, recarga la tienda y el panel con Ctrl+R). De la 1 a la 5 son de C-282; la 6 y la 7, de C-283:
  1. **Transacciones** (en la computadora): "Exportar CSV" y ábrelo en Excel: se ve igual que antes, con los montos como números.
  2. **El lote de impresas:** Gift Cards → "Generar impresas" → una de $5 → genera. Sin cerrar la ventana, toca "Gift Cards" en el menú: arriba dice "Tienes un lote de 1 tarjeta sin cerrar"; "Ver el lote" la vuelve a abrir con su PIN. Imprime la hoja y ciérralo: el aviso se va. La tarjeta queda "Por activar": no vale nada hasta venderla en caja.
  3. **Instalar la tienda** (en el teléfono, con Chrome): abre electroshopve.com → menú ⋮ → "Instalar aplicación" o "Agregar a la pantalla de inicio": queda el ícono azul de Electro Shop y abre a pantalla completa. Si no te sirve, la quitas como cualquier ícono.
  4. **Saltar al contenido** (en la computadora): en cualquier página, la primera vez que tocas Tab aparece "Saltar al contenido" arriba a la izquierda; Enter lleva al título de la página.
  5. **La recarga** (en el teléfono, con tu cuenta de cliente): Mi panel → Puntos ES → Recargar: al tocar el monto sale el teclado de números; Escape (o "Cerrar") la cierra.
  6. **Órdenes** (en la computadora): cambia el estado de una orden como siempre (por ejemplo, de Pagada a En preparación): funciona igual. Abre una orden cancelada: se le puede escribir una nota, pero su estado ya no cambia.
  7. **Un Pago Móvil** (solo si hay una compra o una recarga de verdad, no hace falta forzarla): se verifica como siempre. Si alguien vuelve a escribir la misma referencia, con espacios o con menos dígitos, dice que ya fue utilizada.
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.95 && npm install && bash scripts/deploy.sh --sin-pull`.

## 17/11 · C-281 y C-280 (de rc.93 a `v1.0.0-rc.95`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida, cerca de las 9:05 a. m.: `git pull --ff-only` y `deploy.sh --sin-pull`, sin base, sin SQL y sin cron. Las dos versiones (rc.94 y rc.95) entraron en un solo bloque. Terminó en "Listo: sirviendo .next-a (96f25731 Merge branch 'claude/C-280')".

**Lo comprobado, el 17/11:**
- **En el servidor:** `git describe --tags` dice `v1.0.0-rc.95` y la tienda escucha en `127.0.0.1:3000`. El registro de errores de PM2 no tiene líneas nuevas (35 antes y 35 después).
- **Desde fuera, como un visitante:**
  - la portada dice `1.0.0-rc.95|96f2573`; la portada, Productos, Categorías, `/sorteo`, `/servicios`, el carrito, entrar, `/canjear-gift-card` y `/cursos` responden 200;
  - una API privada sin sesión responde 401 en JSON (`{"error":"No autorizado"}`; antes de subir, 307 a la página de entrada), también una del panel y la de los Pagos Móvil sin orden (C-281). Abierta como navegación, va a `/login` con su retorno;
  - las reseñas de servicios responden 200 sin sesión (antes de subir, 307);
  - un archivo de `/uploads` que no existe sale 404 con `Cache-Control: no-store` (antes de subir, `public, max-age=31536000, immutable`);
  - los precios del carrito sin cuenta (`POST /api/products/precios`, C-281) responden 200;
  - `/canjear-gift-card` lleva su imagen para compartir (pedida como Facebook) y la imagen baja como WhatsApp (200, JPEG, 41 KB). No había ningún curso publicado para probar la suya;
  - una pestaña de otra versión recibe 204 y una carga normal, 200.
- **Antes de subir,** en las tiendas de prueba: lo de `estado/C-280.md` (50 de 50 por HTTP y la prueba de humo, 60 de 60, con C-281 adentro) y lo de `estado/C-281.md`.

**Falta que el equipo la mire** (`SIGUIENTE.md`, "Por confirmar de rc.95"): las 10 pruebas, unos 20 minutos.

### El bloque que se subió: `v1.0.0-rc.95` (C-281 y C-280)
Producción está en `v1.0.0-rc.93` (`e99ad13`); su bloque está en `HISTORIAL.md`. Este es el único bloque pendiente y trae dos versiones.
- **C-281 (rc.94):** los flujos que venden y el día del panel.
- **C-280 (rc.95):** los arreglos medios de dinero y seguridad de la auditoría.
- Las dos, sin cambio de base, sin SQL, sin variables nuevas y sin cron. No hace falta respaldo.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.95`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (unos 20 minutos; antes, recarga la tienda y el panel con Ctrl+R). De la 1 a la 6 son de C-281; de la 7 a la 10, de C-280:
  1. **Órdenes** (en la computadora): busca una orden vieja por su número, después por el teléfono del cliente (como sea: con guiones o con +58) y por la guía de ZOOM: aparece aunque no esté entre las 50 de la lista, con "1 orden" al lado. Toca "Listas para recoger", "Canceladas" y "Reembolsadas": la cuenta de "Todas" es la suma de todas las píldoras.
  2. **Transacciones:** busca una recarga vieja por su referencia o por el teléfono del cliente.
  3. **"Comprar ahora" sin cuenta** (en el teléfono, en una ventana de incógnito): en un producto, "Comprar ahora" → lleva a entrar; entra con tu cuenta de cliente y llegas al pago con el producto. Vacía ese carrito al terminar.
  4. **Canjear sin cuenta** (en incógnito): en `/canjear-gift-card`, escribe el código de una gift card de prueba y "Verificar": salen "Crear mi cuenta gratis" y "Ya tengo cuenta". Toca "Ya tengo cuenta", entra, y al volver el código ya está escrito y verificado, con su valor (no la canjees si no quieres).
  5. **Lo que se comparte** (desde el teléfono): manda por WhatsApp el enlace de un curso y el de `/canjear-gift-card`: cada uno con su imagen (el curso, con su portada, su precio y su nivel).
  6. **El Pago Móvil que se recupera** (solo si hay una compra real con Pago Móvil en curso, no hace falta forzarla): si un cliente verificó su pago y recargó la página, el pago le muestra "Ya tienes un Pago Móvil verificado" arriba.
  7. **La tasa** (con la cuenta del dueño, en la computadora): Configuración → Precios y pagos. En "Manual", agrégale un cero a la tasa y toca Guardar: sale "La tasa cambia más de 50 %", con el antes y el después. Toca **"Revisar"** (no se guarda nada) y después "Descartar".
  8. **La contraseña** (con una cuenta de cliente de prueba): Mi panel → Mi perfil → Seguridad. Ya no hay casilla: dice "Al cambiarla se cierran tus otras sesiones". Si la cambias, esa cuenta queda fuera en los demás dispositivos.
  9. **Las reseñas de un trabajo** (en una ventana de incógnito): en `/servicios`, abre un trabajo. Las reseñas cargan, o dice que no hay: ya no se queda cargando.
  10. **Una recarga por Pago Móvil** (solo si vas a hacer una de verdad, no hace falta forzarla): el monto en bolívares del paso de verificar es el que hay que pagar, y se aprueba sola.
- **Lo que comprueba Claude desde fuera al subir:** una API privada sin sesión responde 401, las reseñas de servicios responden 200, y un archivo de `/uploads` que no existe sale con `no-store`.
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.93 && npm install && bash scripts/deploy.sh --sin-pull`.

## 17/11 · C-278 (de rc.92 a `v1.0.0-rc.93`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida, pasada la medianoche: `git pull --ff-only` y `deploy.sh --sin-pull`, sin base, sin SQL y sin cron. Terminó en "Listo: sirviendo .next-b (e99ad137 Merge branch 'claude/C-278')".

**Lo comprobado, el 17/11:**
- **En el servidor:** `git describe --tags` dice `v1.0.0-rc.93` y la tienda escucha en `127.0.0.1:3000`. El registro de errores de PM2 tiene una sola línea nueva, de las 00:11, escrita por rc.92 mientras rc.93 compilaba (el build terminó a las 00:13): es el bot de siempre que prueba "server actions" con un ID inventado, no esta subida.
- **Desde fuera:** la portada dice `1.0.0-rc.93|e99ad137`; la portada y `/sorteo` responden 200; Clientes y su API, sin sesión, mandan al login.
- **La lista sin las cifras** se vio en la tienda de prueba a 4 anchos (8 de 8), con las pruebas de C-276 otra vez (116 de 116).

**Falta que el equipo la mire** (`SIGUIENTE.md`, "Por confirmar de rc.93"): un minuto.

### El bloque que se subió: `v1.0.0-rc.93` (C-278)
Producción está en `v1.0.0-rc.92` (`d026d04`); su bloque está en `HISTORIAL.md`. Este es el único bloque pendiente.
- **C-278 (rc.93):** la lista de Clientes sin las cuatro cifras de arriba. Sin cambio de base, sin SQL, sin variables nuevas y sin cron. No hace falta respaldo.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.93`, o una mayor si entró otra tarea antes del `git pull`.
- **Prueba** (un minuto, en la computadora; antes, recarga el panel con Ctrl+R): Clientes empieza en la búsqueda, sin las cuatro cifras; las píldoras siguen con su cuenta (Todos, Nuevos, Sin activar…) y cada fila con sus pedidos "en curso".
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.92 && npm install && bash scripts/deploy.sh --sin-pull`.

## 16/11 · C-276 (de rc.91 a `v1.0.0-rc.92`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida, cerca de las 11:50 p. m.:
- el respaldo (`~/respaldo-antes-rc92.dump`, 1,3 MB, del tamaño de los anteriores);
- `git pull --ff-only` y `deploy.sh --sin-pull`, que se paró por la base mostrando exactamente el SQL del bloque (la tabla `notas_cliente`, su índice y su enlace a `users`, sin `DROP` ni cambios de tipo);
- `npx prisma db push` y `deploy.sh --sin-pull` otra vez. Terminó en "Listo: sirviendo .next-a (d026d046 Merge branch 'claude/C-276')".

**Lo comprobado, el 16/11:**
- **En el servidor:**
  - `git describe --tags` dice `v1.0.0-rc.92` y la tienda escucha en `127.0.0.1:3000`;
  - el segundo `deploy.sh` pasó el paso de la base sin pararse, así que la tabla quedó aplicada;
  - el registro de errores de PM2 no cambió desde antes de la subida (sus últimas líneas son de las 11:28 p. m.).
- **Desde fuera:**
  - la portada dice `1.0.0-rc.92|d026d046`, y la portada, `/sorteo` y `/categorias` responden 200;
  - la imagen para compartir de la portada sigue en su lugar;
  - sin sesión, `/admin/customers`, `/api/customers`, las API nuevas de `/api/admin/clientes/…` (también un `POST` a `avisos`) y `/admin/orders?orden=…` mandan al login y no entregan nada.
- **Con sesión:** la de un cliente da 403 en las ocho rutas, y la de un administrador hace todo lo del bloque. Se probó en la tienda de prueba (116 de 116, el caso normal y el manipulado), porque desde fuera no hay una cuenta de cliente ni de administrador.

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.92"): la lista y la ficha con los clientes reales, una orden desde la ficha, una nota, escribirle por la campana, el correo y WhatsApp, editar y suspender con una cuenta de prueba.

### El bloque que se subió: `v1.0.0-rc.92` (C-276, Clientes)
Producción está en `v1.0.0-rc.91` (`25729ac`); su bloque está en `HISTORIAL.md`. Este es el único bloque pendiente.
- **C-276 (rc.92):** Clientes rediseñado (`estado/C-276.md`).
  - **Cambia la base: una tabla nueva, `notas_cliente` (las notas del equipo), aditiva.** `deploy.sh` se para y muestra esto, y nada más. Si es igual, `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez:
```sql
-- CreateTable
CREATE TABLE "notas_cliente" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "autorId" TEXT,
    "autorNombre" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notas_cliente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notas_cliente_clienteId_createdAt_idx" ON "notas_cliente"("clienteId", "createdAt");

-- AddForeignKey
ALTER TABLE "notas_cliente" ADD CONSTRAINT "notas_cliente_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```
  - Sin variables nuevas, sin SQL de datos, sin cron y sin dependencias nuevas.
- **Respaldo antes** (en la terminal del servidor): `cd /var/www/electroshopve && DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc92.dump`
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Se para por la base (arriba): `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.92`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas de C-276** (unos 15 minutos, en la computadora con Chrome; la 7, también en el teléfono). Antes, recarga el panel (Ctrl+R):
  1. **La lista:** Clientes. Arriba, cuántos hay, los nuevos del mes, los sin activar y los que tienen órdenes activas. Busca un cliente por su teléfono (solo los últimos números) y después por su cédula. Toca "Sin activar" y "Con pedidos": la cuenta de cada píldora coincide con la lista. Ninguna cuenta del equipo sale en la lista.
  2. **La ficha:** abre un cliente que tenga pedidos. Arriba, sus sellos (correo, teléfono, cédula, términos, empresa) y lo gastado; en Documentos y firmas, "PDF" abre lo que firmó. "Ver los N" de Actividad muestra todo lo que pasó en su cuenta. Mira si algo de los datos reales se ve raro (un teléfono, una fecha) y avísale a Claude.
  3. **Una orden:** en Pedidos, toca una: se abre esa orden en Órdenes (antes, una página que no existía). Ciérrala: la dirección vuelve a la de la lista. Lo mismo desde una garantía, en "Pedido".
  4. **Una nota:** en Notas del equipo, escribe "Prueba de notas" y guárdala: sale con tu nombre y la fecha. Bórrala.
  5. **Escribirle** (con tu propia cuenta de cliente, o una de prueba: le llega de verdad): "Escribirle" → "Un mensaje tuyo", título "Prueba", un mensaje corto → Siguiente → marca la campana y el correo → "Revisar y enviar": ves lo que llega en cada uno → Enviar. En la tienda, con esa cuenta, la campana tiene el mensaje con el ícono del chat, y llega el correo con el marco de la tienda. En la ficha, "Avisos que recibió" dice que se lo mandaste tú.
  6. **WhatsApp:** repite la 5 marcando también "Su WhatsApp": al enviar, "Abrir WhatsApp con el mensaje" abre el chat de ese número con el texto escrito (no lo envíes si no quieres).
  7. **Editar:** "Editar" → cambia solo el teléfono de esa cuenta de prueba → "Revisar y guardar" muestra antes → después → Guardar. Vuelve a la ficha con el teléfono nuevo, y en Actividad, "cambió sus datos · Cambió: Teléfono". En el teléfono, los pasos se ven enteros.
  8. **Suspender** (solo con la cuenta de prueba): "Más" → Suspender, con un motivo. Esa cuenta ya no entra a la tienda; "Más" → Reactivar la devuelve. Los dos quedan en Actividad, con el motivo.
- **Si algo falla, la vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.91 && npm install && bash scripts/deploy.sh --sin-pull`. La tabla `notas_cliente` no molesta a rc.91: no se quita (las notas quedan guardadas para cuando vuelva rc.92). Los avisos que ya se mandaron se ven en la campana del cliente con rc.91 también.

## 16/11 · C-230 y C-277 (de rc.89 a `v1.0.0-rc.91`)
La subió Claude por SSH desde la PC de Andrés, con la aprobación del equipo para esta subida (`git pull --ff-only` y `deploy.sh --sin-pull`; sin base, sin SQL y sin cron). La rc.90 (C-230) ya estaba en el servidor desde unos minutos antes (`v1.0.0-rc.90-4-g95406de3`), subida sin anotar aquí: esta subida la completa con C-277.

**La falla que cierra C-277:** `GET /api/admin/verifications` tenía el control de permiso vacío (el `if` sin `return`), y el proxy deja pasar a `/api/admin/*` a cualquier cuenta con sesión. Así, un cliente cualquiera podía pedir la lista y recibir el perfil completo de cada cuenta de empresa (cédula, teléfonos, RIF, direcciones, el carrito y la última IP), con su nombre y su correo. Ahora pide `MANAGE_USERS`, como el `PATCH` del mismo archivo, y entrega solo los campos de la pantalla. No había otra ruta con el mismo error (se revisaron todas las de `app/api`). Salió del inventario de Clientes para C-276.

**Lo comprobado, el 16/11:**
- **En el servidor:** `git describe --tags` dice `v1.0.0-rc.91`; la tienda escucha en `127.0.0.1:3000`; el registro de errores de PM2 no trae nada de esta subida (solo el ruido de siempre: un bot que prueba "server actions" y ZOOM que tarda).
- **Desde fuera:** la portada dice `1.0.0-rc.91|25729ace`; la portada, `/sorteo`, `/productos`, `/login` y las API públicas responden 200; la imagen para compartir llega a WhatsApp y a Facebook.
- **La ruta:** sin sesión manda al login y no entrega nada. Con sesión de cliente responde 403: se probó en la tienda de prueba (8 de 8, el caso normal y el manipulado), porque desde fuera no hay una cuenta de cliente.

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.91"): las de C-230 y ver que Verificaciones sigue mostrando las empresas.

### El bloque que se subió: `v1.0.0-rc.91` (C-230 y C-277)
Producción está en `v1.0.0-rc.89` (`a724c8a`), subida el 16/11 a las 8:51 p. m. desde la laptop. Este es el único bloque pendiente.
- **C-230 (rc.90):** el libro de ventas con su Excel, la tasa del día de la factura, el pronóstico del talonario y la mesa de la contadora con "Así funciona".
- **C-277 (rc.91):** el permiso de la lista de Verificaciones. Conviene subirla cuanto antes.
- Sin cambio de base (el libro sale de las facturas que ya están), sin SQL, sin variables nuevas y sin cron. No hace falta respaldo.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.91` (o `v1.0.0-rc.91-…`, con los commits de documentos que entraron después), o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (unos 15 minutos, en la computadora con Chrome; la 4, también en el teléfono). Antes, recarga el panel (Ctrl+R):
  1. **La tasa del día:** Contabilidad → Facturas → "Nueva factura". En el primer paso, junto a la fecha, "Tasa BCV del día de la factura" viene con la de hoy. Cambia la fecha a ayer: la tasa se vacía y pide la de ese día. Vuelve a hoy y sal sin registrar.
  2. **El libro:** Contabilidad → Libro de ventas. Arriba, el IVA del mes con "Se declara hasta el 15/12"; debajo, las facturas de noviembre (la anulada, en cero) y lo de la declaración.
     - "Descargar en Excel" y ábrelo: una fila por factura, los totales y lo de la declaración.
     - "Imprimir": sale solo el libro, apaisado.
  3. **El talonario:** en Facturas, la tarjeta del talonario dice hasta cuándo alcanza. Si no llega a abril, debajo dice cuántas pedir a la imprenta.
  4. **La mesa:** con la cuenta de la contadora (o pídele que entre), la primera vez sale "Así funciona tu mesa" con "Empezar: dibujar mi firma". En la mesa, "Libro de ventas en Excel". En el teléfono, el libro va en tarjetas.
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.89 && npm install && bash scripts/deploy.sh --sin-pull`. C-230 no cambia la base: volver no pierde nada. Las facturas registradas con la tasa del día quedan como están.

## 16/11 · C-272 y C-273 (de rc.87 a `v1.0.0-rc.89`)
La subió el equipo desde la laptop, unos minutos después del merge de C-273, con el bloque de abajo (`git pull --ff-only` y `deploy.sh --sin-pull`; sin base, sin SQL y sin cron). No quedó anotada: Claude la vio desde la PC de Andrés al leer la versión de la portada, y el equipo confirmó que la laptop había terminado.

**Lo comprobado en el servidor, el 16/11:**
- **El deploy:** el `git pull --ff-only` llegó a `a724c8a` a las 8:51 p. m., y la tienda reinició a las 8:54 p. m. (00:54 UTC del 17/11) sirviendo `.next-b`.
- **Después:** `git describe --tags` dice `v1.0.0-rc.89`, sin cambios locales; escucha en `127.0.0.1:3000`; PM2 en línea, y el registro de errores sin líneas nuevas desde rc.87.

**Lo comprobado desde fuera, el 16/11:**
- **La portada dice `1.0.0-rc.89|a724c8a`.**
- **Las páginas responden `200`:** la portada, `/categorias`, `/sorteo`, `/productos`, `/login`, `/api/settings/public` y las fuentes del estudio de rc.87. `/admin/studio` sin sesión lleva al login (307) y una pestaña sin versión recibe el `204`.
- C-272 y C-273 no traen archivos nuevos en `public/`.

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.89"): los stickers, los números del editor, las entradas y salidas, la línea de tiempo y el video con el cierre, dentro del panel.

### El bloque que se subió: `v1.0.0-rc.89` (C-272 y C-273)
- **C-272 (rc.88):** los stickers de ElectroStudio. **C-273 (rc.89):** las entradas, el énfasis y las salidas, la línea de tiempo, la duración del video y el cierre con el logo; y los números del editor que se escriben tecla por tecla.
- Sin cambio de base (los stickers y las animaciones van dentro de cada historia), sin SQL, sin variables nuevas y sin cron. No hace falta respaldo.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
- **Pruebas:** las 5 de `SIGUIENTE.md`, "Por confirmar de rc.89".
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.87 && npm install && bash scripts/deploy.sh --sin-pull`. **Ojo:** rc.87 no conoce los stickers ni las animaciones de las piezas. Mientras esté rc.87, no abras para editar una historia que los tenga: al guardarse sola, pierde los stickers, las animaciones de las piezas, la duración del video y el cierre con el logo (los títulos quedan, con su estilo). Las que no se toquen los recuperan al volver a subir rc.89.

## 16/11 · C-268, C-270 y C-271 (de rc.84 a `v1.0.0-rc.87`)
La subió Claude por SSH desde la PC de Andrés, con su aprobación para este deploy: el primero con la llave de esa PC, que el equipo autorizó ese mismo día (`OPERACION.md` §3). Las otras sesiones de Claude de la PC no empujaron nada mientras tanto.

**Lo comprobado en el servidor, el 16/11:**
- **Antes:** `v1.0.0-rc.84`, sin cambios locales, 6,5 GB de memoria libre y ningún deploy corriendo.
- **El deploy:** `git pull --ff-only` llegó a `v1.0.0-rc.87` y `deploy.sh --sin-pull` terminó bien: la base sin cambios, las dependencias instaladas (cambió el `package-lock.json`), el build de 209 páginas, 558 archivos de las versiones anteriores que se siguen sirviendo y la tienda sirviendo `.next-a` (`2cdc0af`). Reinició a las 8:13 p. m. (00:13 UTC del 17/11).
- **Después:** `git describe --tags` dice `v1.0.0-rc.87`, sin cambios locales; escucha en `127.0.0.1:3000`; PM2 en línea, y el registro de errores sin líneas nuevas.

**Lo comprobado desde fuera, el 16/11:**
- **La portada dice `1.0.0-rc.87|2cdc0af`.**
- **Las páginas responden `200`:** la portada, `/categorias`, `/sorteo`, `/productos`, `/login`, `/api/settings/public`, `/llms.txt` y `/sitemap.xml`. `/admin/studio` sin sesión lleva al login (307), `www` redirige (308) y una pestaña sin versión recibe el `204`.
- **C-271:** las 8 fuentes nuevas del estudio (`/fonts/studio/`, en woff2, de 14 a 75 KB) y sus licencias responden, y la portada no carga ninguna.

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.87"): el video, los seis pasos, los títulos que se mueven y las fuentes, dentro del panel.

### El bloque que se subió: `v1.0.0-rc.87` (C-268, C-270 y C-271)
- **C-268 (rc.85):** el video de ElectroStudio. **C-270 (rc.86):** ElectroStudio 2.0, las capas y los seis pasos. **C-271 (rc.87):** las 8 fuentes y los estilos listos.
- Archivos nuevos que trae el `git pull`: las fuentes en `public/fonts/studio/`, cada una con su licencia.
- Sin cambio de base (las capas van dentro de cada historia), sin SQL, sin variables nuevas y sin cron. No hace falta respaldo.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
- **Pruebas:** las 9 de `SIGUIENTE.md`, "Por confirmar de rc.87".
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.84 && npm install && bash scripts/deploy.sh --sin-pull`. **Ojo:** rc.84 no conoce los títulos sueltos ni sus fuentes. Mientras esté rc.84, no abras para editar una historia que los tenga: al guardarse sola, los pierde. Las que no se toquen los recuperan al volver a subir rc.86.

## 16/11 · C-267 (de rc.83 a `v1.0.0-rc.84`)
La subió el equipo con el bloque de Claude (`git pull --ff-only` y `deploy.sh --sin-pull`; sin base, sin SQL y sin cron). No lo avisó en el chat: Claude lo vio el 16/11 al revisar el error del video (C-268).

**Lo comprobado desde fuera, el 16/11:**
- **La portada dice `1.0.0-rc.84|7504584`,** compilada el 16/11 a las 7:15 a. m. (11:15 UTC).
- **Los archivos del navegador del estudio** son idénticos a los de un build local del mismo commit (C-268).

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.84"): Mis pedidos y Puntos ES en el teléfono.

### El bloque que se subió: `v1.0.0-rc.84` (C-267)
- **C-267 (rc.84):** Mis pedidos y Puntos ES ya no se salen del teléfono, y el flyer tiene salida cuando el teléfono no comparte. Sin cambio de base, sin SQL, sin variables nuevas y sin cron. No hace falta respaldo.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
- **Pruebas** (5 minutos, en el teléfono, con tu cuenta):
  1. **Mis pedidos:** la página entra en la pantalla con la letra de siempre. Las píldoras de los filtros se deslizan de lado dentro de su fila, sin mover la página.
  2. **Puntos ES → Movimientos:** lo mismo con sus filtros.
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.83 && npm install && bash scripts/deploy.sh --sin-pull`.

## 16/11 · C-262, C-264, C-263 y C-265 (de rc.79 a `v1.0.0-rc.83`)
La subió el equipo con el bloque de Claude: el respaldo, `git pull --ff-only`, `deploy.sh --sin-pull`, `npx prisma db push` para la columna `ganadorCodigo` de `sorteos` y `deploy.sh --sin-pull` otra vez. No lo avisó en el chat: Claude lo vio al comprobar la versión.

**Lo comprobado desde fuera, el 16/11:**
- **La portada dice `1.0.0-rc.83`.**
- **La base:** `/sorteo` responde leyendo el sorteo con la columna nueva, así que el `db push` se aplicó.
- **C-263:**
  - el enlace corto `/s/<código>` responde 307 hacia `/sorteo`, con `X-Robots-Tag: noindex`;
  - los archivos nuevos del `git pull` responden: las fuentes Poppins, el sello (`/images/sorteo/sello-es.png`) y los logos de PS4 y PS5 de los correos.
- **C-264:** la base 4 de `/sorteo` termina con "…cuenta para quien la invitó primero".
- **C-265:** Mi panel sin sesión lleva al login y vuelve a la página pedida (`/customer` y `/customer/orders`).
- **Con el sorteo abierto,** `/sorteo` sigue con "Gana una", "Quiero mi boleto" y la hoja "Así participas", y la bandera del inicio con "¡Gánate una…".
- **Lo que se comparte:** `/sorteo` y la portada dan su título y su imagen a WhatsApp y a Facebook, y la imagen de `/sorteo` responde (JPEG).

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.83"): Mi panel con una cuenta, los boletos y el flyer desde el teléfono (WhatsApp, Instagram y TikTok), la garantía de un pedido de códigos y el aviso de cookies sobre Mi panel. Lo del ganador se ve el 20/12, al sortear.

### El bloque que se subió: `v1.0.0-rc.83` (C-262, C-264, C-263 y C-265)
Producción está en `v1.0.0-rc.79` (`e68d68f`); su bloque está en `HISTORIAL.md`. Este es el único bloque pendiente.
- **C-262 (rc.80):** los amigos invitados y los boletos, más claros. Sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-264 (rc.81):** el amigo repetido cuenta para quien lo invitó primero; un solo reparto para la pantalla, la lista y los avisos. Sin cambio de base.
- **C-265 (rc.83):** Mi panel rediseñado. Sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-263 (rc.82):** el boleto épico y el flyer para compartir.
  - **Cambia la base: una columna nueva en `sorteos`, aditiva.** `deploy.sh` se para y muestra esto, y nada más. Si es igual, `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez:
```sql
ALTER TABLE "sorteos" ADD COLUMN     "ganadorCodigo" TEXT;
```
  - Sin variables nuevas, sin SQL de datos y sin cron. Archivos nuevos que trae el `git pull`: las fuentes Poppins (`public/fonts`), el sello (`public/images/sorteo/sello-es.png`) y los logos de PS4 y PS5 para los correos (`public/images/correo/`).
- **Respaldo antes** (en la terminal del servidor): `cd /var/www/electroshopve && DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc83.dump`
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Se para por la base (arriba): `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.83`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas de C-265** (unos 15 minutos, en la computadora y en el teléfono, con una cuenta que tenga pedidos):
  1. **El menú:** en la computadora, la columna blanca llega abajo con mucho y con poco contenido, y "Cerrar sesión" queda al pie al bajar. Una captura de página entera ya no lo corta.
  2. **El inicio:** con boletos del sorteo, Puntos ES va en blanco (los boletos son lo fuerte); en una cuenta sin boletos, en el azul oscuro. "Pedidos anteriores" no repite los de "Pedidos en curso".
  3. **WhatsApp:** en Mi panel está en la cabecera, junto a la campana, y no flota; en la tienda sigue flotando. Tocarlo abre el chat.
  4. **Mis pedidos:** en dos columnas en la computadora; "Detalle y recibo" abre el seguimiento y el recibo lado a lado, con "Factura n.º" si la tiene. En el teléfono, una columna sin nada tapado.
  5. **La pestaña del navegador** dice "Mis pedidos | Electro Shop" (y así en cada página).
  6. **Garantía → Nueva:** un pedido de solo códigos no sale; debajo, "Códigos y recargas…" con WhatsApp.
  7. **Puntos ES → Recargar,** con una cuenta que no firmó los términos: sale la firma; Esc o la X la cierran y la recarga queda con "Leer y firmar".
  8. **El aviso de cookies** (en una ventana privada, en el teléfono): con el aviso a la vista, abrir el menú de Mi panel. El menú queda encima del aviso.
- **Pruebas de C-263** (unos 10 minutos, en el teléfono, con una cuenta que tenga boletos):
  1. **Mi panel:** sale "¡Tienes N boletos para la PS4!" con los boletos, que se animan una vez (la segunda visita, quietos), y "Te falta 1 amigo…" si aplica. En el teléfono se deslizan, con "Tu próximo boleto" al final.
  2. **"Compartir mi flyer" → "Compartir":** se abre la hoja del teléfono con la imagen. Probar las tres:
      - **WhatsApp → Mi estado:** la imagen con el texto y el enlace, que se toca;
      - **Instagram → Historia:** agregar el sticker «Enlace» y pegar (el enlace ya está copiado);
      - **TikTok:** la imagen sola; el QR se lee con la cámara de otro teléfono.
  3. **`/sorteo` → "Tus boletos":** los boletos con el monto chico debajo, "Descargar" (baja la imagen con todos) y "Mi flyer".
  4. **El enlace corto:** abrir `electroshopve.com/s/<tu código>` en una ventana privada: lleva a `/sorteo` con "Te invitó un amigo". Compartirlo por WhatsApp muestra la vista previa del sorteo.
  5. **El 20/12, al sortear:** el panel y `/sorteo` dicen "Ganó el boleto … de …", y el código es uno de los boletos del ganador.
- **Pruebas de C-262 y C-264** (unos 10 minutos, en el teléfono):
  1. **`/sorteo` con una cuenta que invitó amigos** (por ejemplo, la de prueba de rc.74, con un amigo registrado con su enlace):
      - en "Tus boletos" sale "Invitando amigos", con "0 de 3 boletos" y la frase de lo que falta;
      - cada amigo con su nombre corto ("Luisa P.") y su sello;
      - si alguno no activó su cuenta, "Recordarles por WhatsApp" abre WhatsApp con el mensaje listo.
  2. **Mi panel** con esa cuenta: la tarjeta del sorteo dice lo de los amigos ("1 amigo tuyo todavía no cuenta" o "Te falta 1 amigo…").
  3. **La campana:** registra un amigo nuevo con tu enlace, en una ventana privada. En tu campana sale "… se unió con tu enlace". Al activar su cuenta desde su correo, sale "… ya cuenta para tu boleto" o "¡Ganaste un boleto!".
  4. **Las bases del sorteo** (abajo, en `/sorteo`, "Las bases del sorteo"): la 4 termina con "…si se registra con el enlace de dos participantes, cuenta para quien la invitó primero".
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.79 && npm install && bash scripts/deploy.sh --sin-pull`. La columna `ganadorCodigo` puede quedarse: el código de rc.79 no la lee.

## 15/11 · C-261, C-260 y C-254 (de rc.76 a `v1.0.0-rc.79`)
La subió el equipo el 15/11, con el bloque de Claude: el respaldo, `git pull --ff-only`, `deploy.sh --sin-pull`, `npx prisma db push` para las seis columnas de `sorteos` y `deploy.sh --sin-pull` otra vez. No lo avisó en el chat: Claude lo vio al comprobar la versión.

**Lo comprobado desde fuera, el 15/11:**
- **La portada dice `1.0.0-rc.79`.**
- **C-261:** `/solicitar-producto` sin cuenta muestra "Entra para pedirlo", con "Crear mi cuenta gratis" y "Ya tengo cuenta: entrar", y no el formulario.
- **C-254, con el sorteo abierto:**
  - `/sorteo` sigue con "Gana una" y "Quiero mi boleto", sin "¡Ya hay ganador!", y la hoja "Así participas" sigue ahí;
  - la bandera del inicio sigue diciendo "¡Gánate una…";
  - la página lee el sorteo con las columnas nuevas y responde, así que el `db push` se aplicó;
  - la imagen para compartir `/sorteo` responde a WhatsApp y a Facebook.

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.79"): lo de C-261 y C-260 con una cuenta. Las etapas de C-254 se ven el 19/12, el 20/12 y después de sortear.

### El bloque que se subió: `v1.0.0-rc.79` (C-261, C-260 y C-254)
Producción está en `v1.0.0-rc.76` (`38cd1f7`); su bloque está en `HISTORIAL.md`. Este es el único bloque pendiente.
- **C-261 (rc.77):** las tres decisiones de C-258. Sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-260 (rc.78):** el kit de onboarding en más lugares y las misiones de Mi panel. Sin cambio de base.
- **C-254 (rc.79):** la semana del ganador: la bandera por etapas, el ganador en `/sorteo` y "Publicar la entrega" en el panel.
  - **Cambia la base: seis columnas nuevas en `sorteos`, aditivas.** `deploy.sh` se para y muestra esto, y nada más. Si es igual, `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez:
```sql
ALTER TABLE "sorteos" ADD COLUMN     "entregaCiudad" TEXT,
ADD COLUMN     "entregaFoto" TEXT,
ADD COLUMN     "entregaNombre" TEXT,
ADD COLUMN     "entregaPermiso" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "entregaPublicadaAt" TIMESTAMP(3),
ADD COLUMN     "entregaVideo" TEXT;
```
  - Sin variables nuevas, sin SQL de datos y sin cron.
- **Respaldo antes** (en la terminal del servidor): `cd /var/www/electroshopve && DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc79.dump`
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Se para por la base (arriba): `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.79`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (unos 20 minutos, en el teléfono y en la computadora):
  1. **`/solicitar-producto` en una ventana privada, sin entrar:**
      - sale "Entra para pedirlo", con "Crear mi cuenta gratis" y "Ya tengo cuenta: entrar", y no el formulario;
      - "Ya tengo cuenta: entrar" lleva al login y, al entrar, vuelve a la página con el formulario.
  2. **Mi panel → Garantía:**
      - con una cuenta sin garantías pedidas, abre en "Nueva";
      - con una que tiene una en curso, abre en "Mis solicitudes", con "Pedir garantía" arriba.
  3. **Mi panel → Puntos ES → Recargar,** con un método que no sea Pago Móvil (por ejemplo Binance Pay):
      1. escribe el monto: el botón dice "Recargar $… con …";
      2. sal con "Cancelar" sin recargar. Si haces una recarga de verdad, ya no sale "¿Estás seguro?".
  4. **"Agregar" en una tarjeta del inicio** (en el teléfono y en la computadora): sale "¡Listo! Ya está en tu carrito" con "Ver carrito", y el carrito salta una vez. "Ver carrito" lleva al carrito.
  5. **Los términos de Puntos ES**, con una cuenta que todavía no los firmó (o en la ventana de firmar de otro documento):
      - mientras falta leer, abajo sale "Baja hasta el final para firmar", y tocarla baja el texto;
      - en el paso de la firma, el recuadro vacío muestra una firma que se dibuja y "Firma aquí", que se va al tocar.
  6. **Mis códigos** (un pedido con un código digital, si hay uno a mano): "Voltear tarjeta" es el botón azul lleno.
  7. **Mi panel**, con una cuenta que todavía tiene misiones: "¿Cómo funciona la tienda?" abre la hoja con los tres pasos. "Entendido" la cierra.
  8. **C-254, hoy (el sorteo sigue abierto):**
      - el inicio sigue igual: "¡Gánate una PS4!";
      - `/sorteo` sigue con "Gana una" y "Quiero mi boleto";
      - en el panel, Marketing → Sorteo se ve como antes ("Publicar la entrega" sale recién después de sortear).
  9. **C-254, el 19 de diciembre** (ya cerró la última compra, en la computadora ancha y en el teléfono): la bandera dice "Resultado 20 de dic." y la píldora, "Resultado el 20 de diciembre". El 20, antes de sortear, "Hoy sale el ganador".
  10. **C-254, después de sortear** (en el teléfono, sin entrar):
      - la bandera dice "¡Ya hay ganador!" con la foto del premio;
      - `/sorteo` arriba dice "¡Ya hay ganador!" con el correo tapado;
      - compartir `/sorteo` por WhatsApp muestra "¡Ya hay ganador!".
  11. **C-254, la entrega,** cuando la persona acepte y esté su video en YouTube (como Oculto o Short). En la computadora, Marketing → Sorteo → "Publicar la entrega":
      1. **La foto y el video:** "Subir foto" (o "Tomar foto" en el teléfono) y pegar el enlace de YouTube. Debe decir "Short de YouTube: sale vertical" o "Video de YouTube: sale horizontal".
      2. **Su nombre:** el nombre y la inicial del apellido ("María G.") y de dónde es.
      3. **Revisar y publicar:** marcar "La persona aceptó salir en la tienda" → "Publicar la entrega".
      - **Después, en el teléfono:**
        - el inicio muestra su foto y "¡María G. ganó una PS4!";
        - `/sorteo` muestra su nombre y su foto;
        - el play abre el video ahí mismo.
      - **Si la persona cambia de idea:** "Quitar de la tienda", y vuelve el correo tapado.
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.76 && npm install && bash scripts/deploy.sh --sin-pull`. Las seis columnas de C-254 pueden quedarse: la versión anterior no las lee. Si se publicó una entrega, deja de verse.

## 15/11 · C-258 y C-257 (de rc.74 a `v1.0.0-rc.76`)
La subió el equipo el 15/11, con el bloque de Claude: `git pull --ff-only` y `deploy.sh --sin-pull`. No cambiaba la base.

**Lo comprobado desde fuera, el 15/11:**
- **La portada dice `1.0.0-rc.76`.**
- **`/sorteo` trae la hoja "Así participas"** (C-257): "Dos caminos: comprar o invitar amigos." y "Quiero participar", que lleva a `#como-participar`. La vista previa para WhatsApp responde 200.
- **Las pestañas** (C-258) dicen, con la marca una sola vez:
  - "Carrito de compras | Electro Shop";
  - "Recuperar contraseña | Electro Shop";
  - "Activar tu cuenta | Electro Shop".
- **`/login` sin sesión sale de una vez,** sin "Verificando sesión…", con el campo de la contraseña.
- **El latido de presencia** responde 204. Claude mandó uno de prueba, que se borra solo en unos minutos.
- **Las poses de Chispa** (`/images/studio/chispa-3/`) cargan.

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.76"): el recorrido con una cuenta y las hojas del checkout y de Puntos ES, que piden sesión.

### El bloque que se subió: `v1.0.0-rc.76` (C-258 y C-257)
Producción está en `v1.0.0-rc.74` (`c7d994b`); su bloque está en `HISTORIAL.md`. Este es el único bloque pendiente.
- **C-258 (rc.75):** los arreglos de los caminos del cliente: el teléfono de las cuentas viejas en el checkout, el latido de presencia, el carrito guardado sin cambios, la lista de ciudades una vez por visita, el login, los títulos y el ícono del carrito.
  - **Sin cambio de base,** sin SQL, sin variables nuevas y sin cron. No hace falta respaldo antes.
- **C-257 (rc.76):** el kit de onboarding: el recorrido de bienvenida con Chispa y la hoja "Así funciona" en `/sorteo`, `/checkout` y Puntos ES. Sin cambio de base.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.76`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas de C-258** (unos 10 minutos, en la computadora y en el teléfono):
  1. **El login, en una ventana privada:** `/login` muestra de una vez "Iniciar sesión" con el correo y la contraseña, sin "Verificando sesión…".
  2. **Las pestañas:** el carrito dice "Carrito de compras | Electro Shop" (una vez la marca), y `/recuperar-contrasena` dice "Recuperar contraseña | Electro Shop".
  3. **El carrito, con tu cuenta, en la computadora:** agrega un producto. El ícono del carrito, arriba, abre la lista con "Ver Carrito Completo". Recarga la página: el producto sigue ahí.
  4. **El carrito en dos dispositivos, con la misma cuenta:**
      1. en el teléfono, sube la cantidad a 2;
      2. en la computadora, recarga la página sin tocar nada;
      3. vuelve a abrir el carrito en el teléfono: sigue en 2. Antes, la recarga de la computadora lo devolvía a 1.
  5. **"Calcula tu envío"** en una ficha: elige estado y ciudad. Sale lo que cobra ZOOM, como siempre.
  6. **Reportes → En vivo** (si se usa): con dos o tres teléfonos en el Wi-Fi de la tienda navegando a la vez, todos aparecen conectados.
  7. **El checkout con el teléfono viejo** (solo si alguna cuenta de producción lo tiene así; si no, se salta): con esa cuenta, "Siguiente: revisar" se puede tocar.
- **Pruebas de C-257, el onboarding** (unos 15 minutos). Cada guía sale una sola vez por navegador, así que se prueban en una ventana privada:
  1. **El recorrido, en el teléfono:**
      1. En una ventana privada, entra con tu cuenta y ve al inicio. A los 1 o 2 segundos todo se oscurece en azul y sale la tarjeta "¡Hola, …!", con Chispa asomado por detrás, saludando.
      2. Toca "Empezar". El foco viaja al buscador y un anillo blanco se dibuja alrededor. Chispa se agacha y vuelve señalando; la lupa se dibuja y "busca".
      3. Sigue con "Siguiente": Explora, Tu carrito y Tu cuenta. Termina con "¡Listo!" y confeti azul.
      4. En ningún paso Chispa tapa lo que se explica, ni se le ve el corte de la cintura.
  2. **El recorrido, en la computadora:** lo mismo, con el buscador, Productos, el carrito y la cuenta del header. Con el teclado, → y ← cambian de paso y Esc cierra.
  3. **Una cuenta sin activar** (la de prueba de rc.74, si no la activaste, o una nueva): en el inicio, la bienvenida dice "Activa tu cuenta con el enlace de tu correo y ya puedes comprar", con el sobre.
  4. **`/sorteo`, en una ventana privada:**
      1. A 1 o 2 segundos sube "Así participas": "Dos caminos: comprar o invitar amigos" y tres íconos que se dibujan uno tras otro.
      2. "Quiero participar" baja a "Cómo participar".
      3. Recarga la página: la hoja ya no sale.
  5. **El checkout:** con un producto físico en el carrito, la primera vez sale "Así compras" ("Pagas solo en el último paso"). "Empezar" la cierra.
  6. **Mi panel → Puntos ES:** sale "Así funcionan tus Puntos ES". "Recargar Puntos ES" abre la recarga: ciérrala sin recargar.
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.74 && npm install && bash scripts/deploy.sh --sin-pull`. No hay nada de base que deshacer.

## 15/11 · C-255 y C-256 (de rc.72 a `v1.0.0-rc.74`)
La subió el equipo el 15/11, con el bloque de Claude: `git pull --ff-only` y `deploy.sh --sin-pull`. No cambiaba la base.

**Lo comprobado desde fuera, el 15/11:**
- **La portada dice `1.0.0-rc.74`.** El inicio, `/registro` y la vista previa de `/sorteo` para WhatsApp responden 200.
- **`/sorteo`:**
  - "Cómo participar" (`#como-participar`) con sus tres pasos y "Crea tu cuenta gratis";
  - "Gana boletos por dos caminos", con Camino 1 (comprar) antes que Camino 2 (invitar);
  - "Lo que más nos preguntan" y el logo de ZOOM;
  - las bases, con "activen su cuenta desde el correo";
  - en ningún lado dice "No tienes que comprar".

**Falta que el equipo haga las pruebas** (`SIGUIENTE.md`, "Por confirmar de rc.74"): el camino de registro en el teléfono, con la activación desde el correo, y que la bienvenida no salga en `/sorteo`.

### El bloque que se subió: `v1.0.0-rc.74` (C-255 y C-256)
**Producción está en `v1.0.0-rc.72`** (`e9fa074`); su bloque está en `HISTORIAL.md`.
- **C-255 (rc.73):** "Cómo participar" en `/sorteo` con íconos (los tres pasos, los dos caminos con la compra primero y las preguntas), el logo corto de PS4 y el de ZOOM en el banner, y el camino de registro que vuelve al sorteo.
  - **Sin cambio de base,** sin SQL, sin variables nuevas y sin cron. No hace falta respaldo antes.
- **C-256 (rc.74):** las dos decisiones del equipo sobre C-255. El recorrido de bienvenida ya no sale en `/sorteo`, y se usa una sola palabra, "activar la cuenta". Sin cambio de base.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.74`, o una mayor si entró otra tarea antes del `git pull`.
- **Pruebas** (unos 15 minutos, en la computadora y en el teléfono):
  1. **`/sorteo` en la computadora, en una ventana privada (sin entrar):**
      - arriba, "Gana una" y "PlayStation 4" con el logo de PS4 donde decía "Sony", del alto de las letras;
      - en "Envío gratis", el logo de ZOOM en una píldora blanca.
  2. **"Quiero mi boleto"** baja a "Cómo participar":
      - tres pasos con su número, unidos por una línea que se dibuja, y los íconos que entran una vez y se quedan quietos;
      - el paso 2, "Gana boletos por dos caminos": primero "Camino 1 · Compra $5 o más" (con "Ver productos"), después "Camino 2 · Invita a tus amigos";
      - al lado, "Cada boleto es una oportunidad";
      - en ningún lado dice "No tienes que comprar".
  3. **"Lo que más nos preguntan":** siete preguntas, la primera abierta ("¿Hay más de una forma de ganar boletos? Sí, dos…"). "¿Cuánto me cuesta si gano?" lleva el logo de ZOOM.
  4. **En el teléfono:** lo mismo, uno debajo del otro, sin moverse de lado.
  5. **El camino entero, en el teléfono** (con un correo de prueba, por ejemplo `tucorreo+sorteo@gmail.com`, que llega a tu bandeja):
      1. En una ventana privada, `/sorteo` → "Crear mi cuenta gratis". Llena el registro.
      2. Vuelve solo a `/sorteo`: el paso 1 dice "Ya tienes tu cuenta" y pide activarla; en el paso 2 sale su enlace para invitar.
      3. Copia ese enlace. Ábrelo en otra ventana privada: arriba del paso 1 dice "Te invitó un amigo". No hace falta registrarse.
      4. En tu correo, "Activa tu cuenta de Electro Shop" → "Activar mi cuenta". Si se abre en el mismo navegador, dice "Volver al sorteo" y vuelve solo; si se abre en otro, va al login y después al sorteo.
      5. En `/sorteo` ya no pide activar la cuenta.
      6. Con esa cuenta nueva, en `/sorteo` no sale el recorrido de bienvenida ("Te mostramos la tienda en 4 pasos"); en el inicio, sí.
  6. **Las bases del sorteo** dicen "…y activen su cuenta desde el correo te dan 1 boleto…".
      - La cuenta de prueba queda como una cuenta normal. No da boletos: hacen falta 2 amigos.
- **Vuelta atrás** (en la terminal del servidor): `cd /var/www/electroshopve && git reset --hard v1.0.0-rc.72 && npm install && bash scripts/deploy.sh --sin-pull`. No hay nada de base que deshacer.

## 15/11 · C-253 (de rc.71 a `v1.0.0-rc.72`)
La subió el equipo el 15/11, con los pasos de Claude. `deploy.sh` se paró por las tres columnas de `sorteos`; después vinieron `npx prisma db push` y `deploy.sh --sin-pull` otra vez. Terminó en "Listo: sirviendo .next-b (e9fa074 Merge branch 'claude/C-253')" y `v1.0.0-rc.72` (captura del equipo).

**Lo comprobado desde fuera, el 15/11:**
- **La portada dice `1.0.0-rc.72`.**
- **`/sorteo`, con el banner nuevo:** "Quiero mi boleto" lleva a `#como-participar`, la foto lleva el fundido de los bordes (`mask-image`) y está el aviso de marcas de Sony (en las bases y a la vista).
- **El inicio, con la bandera** (`bandera-entra` y `bandera-sube`), que lleva a `/sorteo`. Dice "Sorteo" porque el nombre corto todavía no está cargado.
- **La base:** la página lee el sorteo con las columnas nuevas y responde 200, así que el `db push` se aplicó.

**La revisión de la falla que cerró rc.69** (las dos consultas del bloque de rc.71, corridas por el equipo después de esta subida): **nadie la usó.**
- **Los Puntos ES que cambiaron sin un movimiento que lo explique:** ninguno (0 filas).
- **Las cuentas con un rol que no es de cliente:** tres, las del equipo (dos superadministradores, uno de ellos el de Luis, y la contadora). Ninguna cuenta de cliente cambió de rol.

**Falta que el equipo cargue en el panel** el premio con el paréntesis, lo que trae, el sello y "PS4", y que haga las pruebas (`SIGUIENTE.md`, "Por confirmar de rc.72").

### El bloque que se subió: `v1.0.0-rc.72` (C-253)
**Producción está en `v1.0.0-rc.71`** (`629d0c5`); su bloque está en `HISTORIAL.md`.
- **C-253 (rc.72):** el banner nuevo de `/sorteo`, la bandera del sorteo en el inicio y el paso "Lo que trae" del panel.
  - **Cambia la base: tres columnas nuevas en `sorteos`, aditivas.** `deploy.sh` se para y muestra esto, y nada más. Si es igual, `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez:
```sql
ALTER TABLE "sorteos" ADD COLUMN "incluye" JSONB,
ADD COLUMN "lema" TEXT,
ADD COLUMN "nombreCorto" TEXT;
```
  - Sin variables nuevas, sin SQL de datos y sin cron.
- **Respaldo antes** (en la terminal del servidor): `cd /var/www/electroshopve && DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc72.dump`
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`.
  - Se para por la base (arriba): `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez.
  - Al terminar, `git describe --tags` debe decir `v1.0.0-rc.72`, o una mayor si entró otra tarea antes del `git pull`.
- **Después, en el panel** (en la computadora). Sin esto, el banner sale sin "Lo que trae" y la bandera dice "Sorteo". Marketing → Sorteo → "Cambiar":
  1. **"El premio":** en Premio, `PlayStation 4 Sony (Remanufacturada)`. Lo que va entre paréntesis sale aparte, como etiqueta.
  2. **"Lo que trae":**
      - "Agregar lo que trae": `1000 GB de almacenamiento`, y en el detalle, `para muchos juegos`;
      - "Agregar otra": `1 control azul eléctrico`;
      - "Agregar otra": `1 cable HDMI y 1 cable de poder`;
      - Sello: `¡Lista para jugar!`;
      - Nombre en el inicio: `PS4`. Al lado, la bandera con el logo.
  3. **"Revisar y publicar":** "Lo que cambia" dice el premio, lo que trae, el sello y el nombre → "Guardar el cambio".
- **Pruebas** (unos 10 minutos, en la computadora y en el teléfono):
  1. **`/sorteo`, en la computadora:**
      - arriba, "Gana una" y "PlayStation 4 Sony" en grande, con "¡Lista para jugar!" y "Remanufacturada";
      - los días que faltan junto a "Envío gratis", y "Quiero mi boleto";
      - la foto a la derecha, sin cuadro alrededor;
      - abajo, la franja "Lo que trae" con las tres cosas y sus íconos.
  2. **"Quiero mi boleto"** baja a "Cómo participar", y el título no queda tapado por el encabezado.
  3. **Al final de la página,** debajo de las bases, el aviso: "Sony, PlayStation, PS4… son marcas registradas de Sony Interactive Entertainment Inc. … no está patrocinado, avalado ni administrado por Sony".
  4. **El inicio en una pantalla ancha** (1440 px o más, como la de la oficina):
      - al borde izquierdo, a media altura, entra la pestaña con la foto, "¡Gánate una", el logo de PS4 y el regalo;
      - da dos destellos y se queda quieta;
      - tocarla lleva a `/sorteo`.
  5. **El inicio en el teléfono:** abajo a la izquierda, frente a WhatsApp, "¡Gánate una PS4!" con "Sorteo de Navidad" debajo. Lleva a `/sorteo`.
  6. **`/sorteo` en el teléfono:** el nombre, la foto, los días con el envío, el botón y "Lo que trae" uno debajo del otro, sin moverse de lado.
- **Vuelta atrás:** `deploy.sh` no vuelve solo a una versión con menos base (`PLAN.md` §5.2). Si hace falta volver, avisa a Claude. Las columnas no molestan al código anterior.


## 15/11 · C-243 a C-251b (de rc.56 a `v1.0.0-rc.71`)
La subió el equipo en dos pasos, el 15/11:
- **rc.63** (C-243 a C-249), con el `db push` de C-246. Ese día no quedó registrada. Claude la vio desde fuera más tarde: la portada decía "1.0.0-rc.63".
- **rc.71** (C-249b a C-251b, sin base), con los pasos de Claude: `git pull`, `deploy.sh --sin-pull` y `git describe --tags`.
  - Se subió enseguida por una falla de seguridad que cerró rc.69 (C-251, `estado/C-251.md`).
  - Era una ruta de la API del cliente que ninguna pantalla usaba (`/api/customer/payment-methods`). Aceptaba más de lo que debía: con una cuenta de cliente se podían cambiar los Puntos ES o el rol de la cuenta. Estuvo en producción hasta el 15/11.
  - Claude le pidió al equipo dos consultas de la base para saber si alguien la usó: las cuentas del equipo, y los Puntos ES que cambiaron sin un movimiento que lo explique. **Nadie la usó** (el resultado, en el bloque de rc.72, arriba).

**Lo comprobado desde fuera, el 15/11** (esta sesión y la de los correos):
- **La portada dice `1.0.0-rc.71`.**
- **Una pestaña de una versión anterior se recarga sola:** `/categorias` con `sec-fetch-dest: empty` responde 204.
- **Los íconos de los correos** con `?v=2` responden 200. **Las imágenes para compartir** de la portada y de `/sorteo` llevan su versión (`og:image`).
- **La foto del sorteo:** el equipo la subió desde el panel (prueba 7), y `/sorteo` la sirve desde `/api/uploads/` en 448 px.
- **El aliado comercial y los crons** (lo comprobó la sesión de los correos):
  - `POST /api/proveedor/despacho/<un enlace inventado>` responde 404 `{"error":"Este enlace no existe."}`;
  - `POST /api/cron/despachos` y `/api/cron/sorteo` sin clave responden 401, y con GET, 405.
- **La base de C-246 está:** rc.63 y rc.71 se sirven, y `deploy.sh` se para en el paso 2 si faltan columnas.
- **La ruta quitada no se puede ver desde fuera:** sin sesión, toda dirección de cliente manda al inicio de sesión (307), exista o no. La versión servida no la tiene. La prueba 22 la confirma con una sesión, y debe dar "404".

**Falta que el equipo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.71"): las pruebas 1 a 23. La 7, la foto del sorteo, ya está.

### El bloque que se subió: `v1.0.0-rc.71` (C-243 a C-251b; en dos pasos, rc.63 y después rc.71)
Producción estaba en `v1.0.0-rc.56` (`471a54d`); su bloque está abajo. El bloque pedía un respaldo antes (`~/respaldo-antes-rc60.dump`).
- **C-243 (rc.57):** el kit de marca. **Sin cambio de base, sin SQL, sin variables nuevas y sin cron.**
  - **Las imágenes para compartir cambian de dirección** (`?v=`): WhatsApp y Facebook las vuelven a pedir solas.
  - **Los íconos de los correos** pasan a `?v=2`.
- **C-244 (rc.58):** la vista previa de los correos, fija mientras se recorre la lista. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-247 (rc.59):** la foto del premio del sorteo, más grande y sin fondo blanco. Sin cambio de base, sin SQL, sin variables nuevas y sin cron. La foto se sube desde el panel (prueba 7).
- **C-246 (rc.60):** el destino claro para la guía, los datos fiscales del proveedor y hasta 3 correos de despacho.
  - **Cambia la base: tres columnas nuevas en `suppliers`, aditivas.** `deploy.sh` se para y muestra esto, y nada más; si es igual, `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez:
```sql
ALTER TABLE "suppliers" ADD COLUMN "fiscalAddress" TEXT,
ADD COLUMN "legalName" TEXT,
ADD COLUMN "taxId" TEXT;
```
  - Sin variables nuevas, sin SQL de datos y sin cron.
- **C-245 (rc.61):** el panel entero con el kit. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-248 (rc.62):** dos botones de Contabilidad. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-249 (rc.63):** los filtros en píldoras de Órdenes, Transacciones, Mensajes, Cursos, Trabajos realizados, Creadores y ElectroStudio. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-249b (rc.64):** la oferta o el cupón y las gift cards impresas, por pasos en su propia página. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron. Una ruta nueva que solo lee (`POST /api/admin/promotions/vista-previa`).
- **C-249c (rc.65):** el método de pago y la categoría, por pasos en su propia página. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron. Una ruta nueva que solo lee (`POST /api/admin/payments/vista-previa`).
- **C-250 (rc.66):** el color de las categorías, solo con los azules del kit, y el aviso de la gift card impresa en azul. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-249d (rc.67):** la campaña de correo y el promotor, por pasos en su propia página. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron. Una ruta nueva que solo lee (`POST /api/influencers/vista-previa`).
- **C-249e (rc.68):** el curso y el trabajo de Servicios, por pasos en su propia página. Solo el panel: sin cambio de base, sin SQL, sin variables nuevas y sin cron. La subida de fotos del panel acepta dos tipos más (`curso` y `servicio`), en `public/uploads` como las demás.
- **C-251 (rc.69):** Mi panel revisado: las fallas y lo nuevo. **Conviene subirlo pronto** (lo de seguridad de `estado/C-251.md`). Sin cambio de base, sin SQL, sin variables nuevas y sin cron. Se quitan dos rutas de la API del cliente que ninguna pantalla usaba (`/api/customer/payment-methods` y `/api/customer/chat`).
- **C-252 (rc.70):** el precio de un curso nuevo y las fotos de Servicios, validados en el servidor. Sin cambio de base, sin SQL, sin variables nuevas y sin cron.
- **C-251b (rc.71):** Mi panel con el kit (colores, filtros en píldoras y la tarjeta de opción). Solo pantallas: sin cambio de base, sin SQL, sin variables nuevas y sin cron.


## 15/11 · C-235, C-227 y C-242 (de rc.53 a `v1.0.0-rc.56`)
La subió el equipo en dos pasos, la noche del 14 al 15/11:
- **rc.55** (C-235 y C-227), con los pasos de la sesión de los correos. Respaldo en `~/respaldo-antes-rc55.dump`, el SQL de abajo con `npx prisma db push` y el cron de los despachos.
- **rc.56** (C-242, sin base), con los pasos de Claude: `git pull` y `deploy.sh --sin-pull`.

**Lo comprobaron las dos sesiones desde fuera, el 15/11:**
- **La portada dice `1.0.0-rc.56`,** y el panel, "Versión 1.0.0-rc.56 · 471a54d" (captura del equipo).
- **La base del aliado comercial está:** `/proveedor/despacho/<enlace inventado>` da 404 y su API responde `{"error":"Este enlace no existe."}`, una consulta por `orders.proveedorTokenHash` que daría 500 si faltara la columna. El `db push` se aplicó.
- **Los crons responden en JSON:** `/api/cron/sorteo` y `/api/cron/despachos` sin clave dan 401 `{"error":"No autorizado"}`. Antes rebotaban al inicio de sesión, así que el arreglo del proxy está arriba y `CRON_SECRET` está configurado.

**Falta que el equipo confirme** (`SIGUIENTE.md`, "Por confirmar de rc.55 y rc.56"):
- lo que responden `~/cron-sorteo.sh` y `~/cron-despachos.sh`, y que la línea `5 10 * * *` de los despachos quedó en el `crontab`;
- las pruebas de la contadora, del aliado comercial y de Facturas.

### El bloque que se subió: `v1.0.0-rc.56` (C-235, C-227 y C-242; en dos pasos, rc.55 y después rc.56)
Producción estaba en `v1.0.0-rc.53` (`a604c77`); su bloque está abajo.
- **C-235 (rc.54):** la contadora en el equipo.
  - **Cambia la base: un rol nuevo y dos tablas, aditivos.** `deploy.sh` muestra estas cinco líneas y las de C-227, abajo (lo de rc.53 ya está en la base). El `ALTER TYPE` de la primera línea **es el esperado:** agrega el rol "Contadora" y no cambia a nadie.
```sql
ALTER TYPE "Role" ADD VALUE 'ACCOUNTANT';
CREATE TABLE "firmas_contables" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "nombre" TEXT NOT NULL, "titulo" TEXT NOT NULL, "cpc" TEXT NOT NULL, "imagen" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "firmas_contables_pkey" PRIMARY KEY ("id"));
CREATE TABLE "notas_contables" ("id" TEXT NOT NULL, "periodo" TEXT NOT NULL, "autorId" TEXT NOT NULL, "texto" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "notas_contables_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "firmas_contables_userId_key" ON "firmas_contables"("userId");
CREATE INDEX "notas_contables_periodo_idx" ON "notas_contables"("periodo");
```
  - Sin variables nuevas y sin cron. **Después del deploy, el dueño invita a la contadora** (§3, paso 23).
- **C-227 (rc.55):** los correos al aliado comercial (el proveedor que despacha él mismo).
  - **Cambia la base: ocho columnas nuevas y un índice, aditivos.** `deploy.sh` los muestra junto con lo de C-235 (no pide `--accept-data-loss`):
```sql
ALTER TABLE "suppliers" ADD COLUMN "bienvenidaAt" TIMESTAMP(3),
ADD COLUMN "contactEmail" TEXT,
ADD COLUMN "contactName" TEXT,
ADD COLUMN "contactWhatsapp" TEXT;
ALTER TABLE "orders" ADD COLUMN "proveedorAvisoAt" TIMESTAMP(3),
ADD COLUMN "proveedorPreparandoAt" TIMESTAMP(3),
ADD COLUMN "proveedorRecordatorioAt" TIMESTAMP(3),
ADD COLUMN "proveedorTokenHash" TEXT;
CREATE INDEX "orders_proveedorTokenHash_idx" ON "orders"("proveedorTokenHash");
```
  - **Un cron nuevo** (en la terminal del servidor, después del deploy): `cp /var/www/electroshopve/docs/plan/scripts/cron-despachos.sh ~/cron-despachos.sh && chmod +x ~/cron-despachos.sh`, y en `crontab -e` la línea `5 10 * * * /home/luami/cron-despachos.sh >> /home/luami/cron-despachos.log 2>&1`.
  - Sin variables nuevas ni SQL de datos. **Arregla el cron del sorteo de C-219,** que rebotaba al login (su línea del crontab ya está).
- **Respaldo antes** (en la terminal del servidor): `cd /var/www/electroshopve && DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc55.dump`
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`. Se para y muestra el SQL de arriba; si es igual, `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez. Al terminar, `git describe --tags` debe decir `v1.0.0-rc.56`.
- **Pruebas** (unos 20 minutos, con la cuenta del dueño):
  1. **La contadora** (C-235):
      - Contabilidad → "Mesa de la contadora": el saludo con tu nombre, el mes en números y, a la derecha, "La firma de la contadora" (vacía hasta que ella la dibuje).
      - Equipo → Invitar: está la opción "Contadora", con lo que puede y no puede hacer. **Invítala de verdad en el paso 23 de §3**, no con una cuenta de prueba.
      - Cuando ella entre (después del paso 23): en su menú solo están Contabilidad, Mi seguridad y Versiones. Si escribe `/admin/orders`, vuelve a su mesa.
  2. **Los crons** (en la terminal del servidor): `~/cron-despachos.sh` responde `{"avisos":0,"recordatorios":0}`, y `~/cron-sorteo.sh` ahora sí responde `{"recordatorio":0,"motivo":"Todavía faltan más de 3 días para el cierre"}`.
  3. **El aliado comercial** (C-227), en Productos → Lista del proveedor → la ferretería:
      - en "Su contacto de despacho", **por ahora tu propio correo** como correo de despacho, con el nombre y el WhatsApp de la ferretería → "Guardar contacto";
      - "Ver la bienvenida": "¡Gracias por elegirnos!", la credencial "Aliado comercial de Electro Shop" y cuántos productos suyos están publicados. "Enviarla": te llega a ti; ábrela en el teléfono;
      - Marketing → Correos → Plantillas → Proveedores: los cuatro, en Escritorio y en Móvil.
  4. **Una venta de prueba de la ferretería** (con tu cuenta de cliente y un producto barato). Págala con Puntos ES, que al cancelarla vuelven solos; o con un pago manual sin dinero de verdad y, en el panel, "Marcar pagado":
      - te llega "¡Se vendió su producto!" (con tu correo como el del proveedor) y su copia a los correos de avisos;
      - "Anotar la guía", en el teléfono: ZOOM en grande, la oficina, el plazo, los datos de la guía y el costo;
      - "Lo estoy preparando": en el panel, la orden queda En preparación y su detalle lo dice;
      - **no anotes una guía de mentira:** cancela la orden en el panel, con su motivo. Te llega "Se canceló la orden: no la despache" y la página lo dice.
      - Al terminar, pon el correo de despacho real de la ferretería. La bienvenida de verdad se la envían cuando el equipo lo decida.
  5. **Facturas** (C-242), en Contabilidad → Facturas, con la cuenta del dueño:
      - arriba, tres tarjetas del mismo alto: "La próxima factura" (0072), "Talonario Serie A" (29 por usar, con su barra) y "Cobradas sin factura" ("Al día" en verde, o el número con "Te toca");
      - bajo el talonario, en gris, "Anular un papel dañado" y "Cargar otro talonario". **No anules ninguno de prueba:** el número se gasta;
      - las (i) de "Talonario Serie A" y de "Cobradas sin factura" abren su nota;
      - "Nueva factura": en "De dónde sale" el ícono va al lado del título y "Contado / Crédito" quedan centrados. Vuelve con "Atrás" sin emitir;
      - en el teléfono, las tres tarjetas una debajo de otra.
- **Vuelta atrás:** `deploy.sh` no vuelve solo a una versión con menos base: al ver las dos tablas de C-235, se para en el paso 2 y la tienda sigue como está (`PLAN.md` §5.2). Si hace falta volver, avisa a Claude. Las dos tablas no molestan al código anterior. **Si la contadora ya está invitada,** el código anterior no conoce su rol: antes de volver atrás, quítale el acceso en Equipo y corre con `psql "$DB"` `UPDATE "users" SET role = 'USER' WHERE role = 'ACCOUNTANT';` (vuelve a ser contadora con el deploy siguiente: Equipo → Invitar otra vez). Las columnas de C-227 tampoco molestan al código anterior; el cron de los despachos se quita con `crontab -e`.

## 14/11 · De rc.43 a `v1.0.0-rc.53` (C-226, C-221, C-222, C-219, C-225, C-223, C-229, C-224, C-234 y C-241)
La subió el equipo el 14/11, hacia las 23:00 (hora del servidor), con los pasos que preparó Claude ese día. El `git pull` trajo `a604c77`: C-235 (rc.54) entró a `main` minutos después y va en el bloque siguiente.
- **Lo que se hizo, en la terminal del servidor:**
  1. **El respaldo** en `~/respaldo-antes-rc53.dump`, y los textos de antes en `~/textos-antes-c221.txt`.
  2. **`deploy.sh` se paró** con el SQL de C-222, C-219, C-229 y C-234 (abajo), y se aplicó con `npx prisma db push`.
  3. **El SQL de datos:** el relleno de "Aragua", los textos para buscadores, el lema y el sorteo de Navidad.
  4. **`deploy.sh --sin-pull`** terminó con "Listo: sirviendo .next-a (a604c77 …)" y `v1.0.0-rc.53`.
  5. **El cron del sorteo** quedó en el `crontab` (`0 10 * * *`).
     - Su prueba a mano rebota al inicio de sesión: a `proxy.ts` le falta `/api/cron/sorteo` entre las rutas del cron, una falla de C-219.
     - No rompe nada, porque el recordatorio sale del 16 al 18/12. Se arregla en C-227 (rc.55).
- **Claude lo comprobó desde fuera el mismo día, como un visitante:**
  - **La portada** dice `1.0.0-rc.53`, con "Por qué comprar en Electro Shop" y el lema "Todo lo encuentras con nosotros." en el pie.
  - **La pestaña** dice "Electro Shop: tecnología y ferretería, envíos a toda Venezuela".
  - **La imagen para compartir el inicio** (1200 × 630, pedida como WhatsApp) dice "Tecnología, ferretería y gift cards", con el lema debajo.
  - **`/llms.txt`** empieza "Tienda en Guanare, Portuguesa, Venezuela".
  - **`/sorteo`** muestra la PlayStation 4 reacondicionada.
  - **`/productos` dice desde dónde sale cada producto.** Con `?desde=aragua` sale el filtro "Desde Aragua". La ficha de un producto de la ferretería dice "Sale de La Victoria, estado Aragua".
  - **Las cookies:** sin las claves de Google y del píxel no sale el aviso ni "Cookies" en el pie.
  - **`/checkout`** sin sesión lleva al inicio de sesión.
- **Lo que falta probar con una cuenta y en el teléfono** está en `SIGUIENTE.md`, "Por confirmar de rc.53".
- **Con esta subida quedó confirmado el SQL de rc.43:** después del `db push`, `deploy.sh` no encontró ninguna diferencia entre la base y el esquema, que lo incluye.

### El bloque que se subió: `v1.0.0-rc.53` (C-226, C-221, C-222, C-219, C-225, C-223, C-229, C-224, C-234 y C-241, con rc.44 a rc.52 adentro; unos 70 minutos)
Producción estaba en `v1.0.0-rc.43` (`fcdc4c0`, compilada el 14/11 a las 00:10 UTC); su bloque está abajo.
- **C-226 (rc.44):** ningún contenedor ámbar; lo que hay que hacer va en el azul claro de la tienda. **Sin SQL, sin variables nuevas y sin cron.**
- **C-221 (rc.45):** el sorteo por pasos. **Sin cambio de base, sin variables nuevas y sin cron.** Lleva un **SQL de datos** (abajo).
- **C-222 (rc.46):** "Desde Aragua" y el filtro de ubicación. **Cambia la base: dos columnas nuevas, aditivas.** Sin variables nuevas y sin cron.
  - **Respaldo antes** (en la terminal del servidor): `cd /var/www/electroshopve && DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-deploy-rc46.dump`
  - `deploy.sh` para y muestra este SQL; si es igual, `npx prisma db push` y `bash scripts/deploy.sh --sin-pull` otra vez:
```sql
ALTER TABLE "suppliers" ADD COLUMN "dispatchStateName" TEXT;
ALTER TABLE "orders" ADD COLUMN "dispatchStateName" TEXT;
```
  - **Después del `db push`, el relleno** (con `psql "$DB"`): el estado de la ferretería y de sus pedidos de antes (La Victoria es la ciudad 244 de ZOOM).
```sql
UPDATE "suppliers" SET "dispatchStateName" = 'Aragua' WHERE "dispatchCityCode" = '244' AND "dispatchStateName" IS NULL;
UPDATE "orders" SET "dispatchStateName" = 'Aragua' WHERE "dispatchCityCode" = '244' AND "dispatchStateName" IS NULL;
```
- **C-219 (rc.47):** los correos de la tienda, rediseñados, y los 19 que faltaban.
  - **Cambia la base: una columna nueva, aditiva.** `deploy.sh` la muestra junto con las de C-222:
```sql
ALTER TABLE "sorteos" ADD COLUMN "recordatorioAt" TIMESTAMP(3);
```
  - **Un cron nuevo** (en la terminal del servidor, después del deploy): `cp /var/www/electroshopve/docs/plan/scripts/cron-sorteo.sh ~/cron-sorteo.sh && chmod +x ~/cron-sorteo.sh`, y en `crontab -e` la línea `0 10 * * * /home/luami/cron-sorteo.sh >> /home/luami/cron-sorteo.log 2>&1`. Probarlo con `~/cron-sorteo.sh`: hasta el 15/12 responde `{"recordatorio":0,"motivo":"Todavía faltan más de 3 días para el cierre"}`.
  - Sin variables nuevas.
- **SQL de datos (C-220 y C-221), antes de subir** (en la terminal del servidor). Cambia los textos para Google y el lema (lo que el equipo iba a cambiar en el panel) y crea el sorteo de Navidad ya publicado, con los números de Andrés del 13/11. Si ya hay un sorteo, no crea otro.
  1. Guardar los textos de hoy, para poder volver:
     `cd /var/www/electroshopve && DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && psql "$DB" -c "SELECT tagline, \"metaTitle\", \"metaDescription\", \"metaKeywords\", \"productsMetaDescription\" FROM company_settings" > ~/textos-antes-c221.txt`
  2. Correr esto con `psql "$DB"`:
```sql
UPDATE company_settings SET
  tagline = 'Todo lo encuentras con nosotros.',
  "metaTitle" = 'Electro Shop: tecnología y ferretería, envíos a toda Venezuela',
  "metaDescription" = 'Tienda en Guanare con tecnología, ferretería, gift cards y recargas. Precios en $ y Bs a tasa BCV, IVA incluido, y envío por ZOOM o MRW a todo el país.',
  "metaKeywords" = 'tecnología, ferretería, herramientas, iluminación, gift cards, recargas, Guanare, Portuguesa, Venezuela, Pago Móvil',
  "productsMetaDescription" = 'Tecnología, ferretería, gift cards y recargas con envío a toda Venezuela. Precios en dólares y bolívares a tasa BCV.';

INSERT INTO sorteos (id, titulo, premio, imagen, "costoPremioUSD", "compraMinimaUSD", "topeInvitar", desde, hasta, "resultadoEl", activo, "createdAt", "updatedAt")
SELECT 'sorteo-navidad-2026', 'Sorteo de Navidad', 'PlayStation 4 reacondicionada con 1 control y 1 TB', NULL, 220, 10, 3,
  '2026-11-14 04:00:00', '2026-12-19 03:59:59.999', '2026-12-20 04:00:00', true, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM sorteos);
```
  - Las fechas van en UTC: del 14/11 al 18/12 (hasta las 11:59 p. m.) y el resultado el 20/12, hora de Venezuela.
  - La foto de la consola se agrega después en Marketing → Sorteo → Cambiar (se sube desde la computadora). Sin foto, /sorteo se ve igual, sin el recuadro de la imagen.
- **C-229 (rc.50):** Contabilidad → Facturas, las facturas de talonario.
  - **Cambia la base: dos tablas y una columna nuevas, aditivas, con sus índices y llaves.** `deploy.sh` las muestra junto con las de C-222 y C-219:
```sql
ALTER TABLE "orders" ADD COLUMN "documentoFiscalId" TEXT;
CREATE TABLE "talonarios" ("id" TEXT NOT NULL, "serie" TEXT NOT NULL, "numeroDesde" INTEGER NOT NULL, "numeroHasta" INTEGER NOT NULL, "proximo" INTEGER NOT NULL, "controlSerie" TEXT NOT NULL DEFAULT '00', "controlDesde" INTEGER NOT NULL, "controlHasta" INTEGER NOT NULL, "emisorNombre" TEXT NOT NULL, "emisorRif" TEXT NOT NULL, "emisorDomicilio" TEXT NOT NULL, "emisorTelefono" TEXT, "imprenta" TEXT NOT NULL, "imprentaRif" TEXT NOT NULL, "autorizacion" TEXT NOT NULL, "elaboradoEl" TIMESTAMP(3), "region" TEXT, "estado" TEXT NOT NULL DEFAULT 'EN_USO', "notas" TEXT, "creadoPorId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "talonarios_pkey" PRIMARY KEY ("id"));
CREATE TABLE "documentos_fiscales" ("id" TEXT NOT NULL, "tipo" TEXT NOT NULL DEFAULT 'FACTURA', "medio" TEXT NOT NULL DEFAULT 'TALONARIO', "talonarioId" TEXT, "serie" TEXT, "numero" INTEGER NOT NULL, "numeroControl" TEXT NOT NULL, "emitidaEl" TIMESTAMP(3) NOT NULL, "periodo" TEXT NOT NULL, "estado" TEXT NOT NULL DEFAULT 'EMITIDA', "motivoAnulacion" TEXT, "anuladaEl" TIMESTAMP(3), "anuladaPorId" TEXT, "origen" TEXT NOT NULL, "compradorTipo" TEXT, "compradorNombre" TEXT, "compradorDocumento" TEXT, "compradorDomicilio" TEXT, "compradorTelefono" TEXT, "condicionPago" TEXT NOT NULL DEFAULT 'CONTADO', "renglones" JSONB, "descuentoBs" DECIMAL(65,30) NOT NULL DEFAULT 0, "baseBs" DECIMAL(65,30) NOT NULL DEFAULT 0, "alicuota" DECIMAL(65,30) NOT NULL DEFAULT 16, "ivaBs" DECIMAL(65,30) NOT NULL DEFAULT 0, "exentoBs" DECIMAL(65,30) NOT NULL DEFAULT 0, "totalBs" DECIMAL(65,30) NOT NULL DEFAULT 0, "totalUSD" DECIMAL(65,30), "tasa" DECIMAL(65,30), "ivaRetenidoBs" DECIMAL(65,30), "comprobanteRetencion" TEXT, "documentoAfectadoId" TEXT, "creadoPorId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "documentos_fiscales_pkey" PRIMARY KEY ("id"));
CREATE INDEX "documentos_fiscales_periodo_idx" ON "documentos_fiscales"("periodo");
CREATE UNIQUE INDEX "documentos_fiscales_talonarioId_numero_key" ON "documentos_fiscales"("talonarioId", "numero");
ALTER TABLE "orders" ADD CONSTRAINT "orders_documentoFiscalId_fkey" FOREIGN KEY ("documentoFiscalId") REFERENCES "documentos_fiscales"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "documentos_fiscales" ADD CONSTRAINT "documentos_fiscales_talonarioId_fkey" FOREIGN KEY ("talonarioId") REFERENCES "talonarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```
  - Sin variables nuevas y sin cron. **Después del deploy, el dueño carga el talonario** (§3, paso 22).
- **C-224 (rc.51):** lo que nos hace únicos. Sin cambio de base, sin variables nuevas y sin cron.
- **C-234 (rc.52):** cuándo sale cada pedido.
  - **Cambia la base: tres columnas nuevas, aditivas, con su valor de siempre** (el corte a las 2:00 p. m. y sin días de más). `deploy.sh` las muestra junto con las de C-222, C-219 y C-229:
```sql
ALTER TABLE "company_settings" ADD COLUMN "diasAbiertos" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "diasCerrados" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "horaCorte" TEXT NOT NULL DEFAULT '14:00';
```
  - Sin variables nuevas y sin cron.
- **C-241 (rc.53):** el checkout por pasos. Sin cambio de base, sin variables nuevas y sin cron.
- **Subir** (en la terminal del servidor): `cd /var/www/electroshopve && git pull --ff-only && bash scripts/deploy.sh --sin-pull`. Al terminar, `git describe --tags` debe decir `v1.0.0-rc.53`.
- **Pruebas** (unos 10 minutos, en la computadora y en el teléfono):
  1. **En el panel:** Configuración → Respaldos con los respaldos apagados, y Productos → Nuevo → Publicar con un dato faltante. El aviso va en azul claro, con el ícono cian en su placa azul noche. No queda ninguna caja ámbar.
  2. **En la tienda,** con una cuenta sin verificar: el checkout muestra "Verificación requerida" con el círculo azul noche. Mi panel → Documentos con uno por firmar: la nota va en azul claro.
  3. **Un presupuesto** (Cotizaciones → uno con nota): "Lo que no incluye" va en azul claro, también al imprimirlo.
  4. **Los textos:** `https://electroshopve.com` dice en la pestaña "Electro Shop: tecnología y ferretería, envíos a toda Venezuela", y el pie, "Todo lo encuentras con nosotros." (un minuto después del SQL).
  5. **El sorteo** (Marketing → Sorteo): sale su tablero, "En la tienda", con la línea de tiempo y los cuatro números. `/sorteo` muestra "Gana una PlayStation 4…". Cambiar → Cómo se gana → poner $15 → Revisar: dice qué cambia y cuántos boletos quedan; volver sin guardar.
  6. **La Lista del proveedor** (Productos → Más): los pasos se ven igual que antes, con su número, y la línea entre ellos.
  7. **"Desde Aragua"** (en el teléfono): `/productos` muestra "Desde Aragua" en la ferretería y "Desde Portuguesa" en lo de la tienda, con el ícono de ubicación. En Filtros, "Desde dónde sale": al tocar Aragua quedan solo los de la ferretería y arriba sale "Desde Aragua" para quitarlo.
  8. **La ficha** de un producto de la ferretería empieza la entrega con "Sale de La Victoria, estado Aragua". El carrito con uno de cada lugar dice "uno desde Portuguesa (Guanare) y uno desde Aragua (La Victoria)".
  9. **Un correo de verdad** (C-219): Configuración → Correo → "Probar conexión" a tu Gmail.
     - Ábrelo en la computadora y en el teléfono, también en modo oscuro: arriba ELECTRO SHOP con la cinta, abajo Chispa con gorro y el cierre "sin miedo" con el RIF.
     - Si puedes, reenvíalo a un Outlook o Hotmail. Si algo se ve mal, manda la captura.
  10. **Los 54** (Marketing → Correos → Plantillas): salen por grupo. Abre "Pago confirmado" en Escritorio y en Móvil: las fotos de los productos se ven.
  11. **Una compra pequeña con Pago Móvil, con tu cuenta de cliente:** llega un solo correo, "¡Pago confirmado!", con la foto, el total en $ y en Bs., y el aviso del flete en azul claro.
  12. **Contacto:** manda un mensaje desde `/contacto` con tu correo: llega "¡Te leímos!". En el panel, Mensajes → ese mensaje → "Redactar con Claude" → "Enviar con el diseño de la tienda": llega la respuesta y el mensaje queda "Respondido".
  13. **Los buscadores** (C-225): `https://electroshopve.com/llms.txt` empieza "Tienda en Guanare, Portuguesa, Venezuela". Al compartir `https://electroshopve.com` por WhatsApp, la imagen dice "Tecnología, ferretería y gift cards" con "Todo lo encuentras con nosotros." debajo (desde el teléfono: el de escritorio guarda la vista previa vieja).
  14. **Las cookies** (C-223): sin las claves de Google y del píxel en el `.env` (como hoy), no sale ningún aviso ni "Cookies" en el pie. El aviso sale cuando se pongan (sección 3, paso 10).
  15. **Contabilidad** (C-229), con la cuenta del dueño:
      - En el menú está Contabilidad → Facturas. Carga el talonario (§3, paso 22).
      - "Nueva factura": elige una compra de este mes y sigue los 4 pasos.
      - En "Revisar y emitir" la factura se ve con sus casillas numeradas, y en el teléfono, casilla por casilla.
      - **Si la escribes de verdad,** toca "Ya la escribí". Si es solo una prueba, no la registres: el número se gasta. En ese caso vuelve con "Atrás" o cierra la pestaña.
  16. **Con una cuenta de administrador:** Contabilidad → Facturas abre, pero "Cargar el talonario" no aparece, y `/admin/contabilidad/talonarios/nuevo` lleva al inicio del panel.
  17. **Lo que nos hace únicos** (C-224): el inicio dice "Por qué comprar en Electro Shop", con "Tu Pago Móvil lo confirma el banco" y "Una tienda de verdad, con taller propio" (14 años en Portuguesa). El pie también dice los 14 años.
  18. **Cuándo sale cada pedido** (C-234):
      - **En el panel,** Configuración → Envíos y retiro → "Cuándo sale cada pedido": la hora de corte dice 2:00 p. m. y la lista trae los feriados que vienen, desde el 24 de diciembre (Nochebuena). El ejemplo de abajo dice que lo pagado el sábado a las 12:00 sale el lunes, y lo de un proveedor, el martes. No cambies nada si no hace falta.
      - **En el teléfono,** la ficha de un producto de la tienda: junto a "Agregar", "Compra en las próximas … y sale hoy" (de lunes a viernes antes de las 2:00 p. m.) o "Compra hoy y sale el …". Uno de la ferretería sale un día hábil después, "desde Aragua". Una gift card dice cuándo llega.
      - **El carrito y el checkout** dicen la misma fecha por paquete. En la compra de la prueba 11, el correo dice "Sale el …" en "Así te llega", y Mi pedido también.
  19. **El checkout por pasos** (C-241), en el teléfono, con una compra pequeña: arriba Carrito, Entrega, Revisar y Pagar.
      - En Entrega, sin elegir ZOOM o MRW, "Siguiente: revisar" está apagado y dice por qué.
      - En Revisar, sin los términos, "Siguiente: pagar" está apagado.
      - En Pagar están el método y "Completar Pedido". Tocar "Entrega" arriba vuelve, y lo elegido sigue ahí.
      - Ninguna letra ámbar; "Verificado" (a la derecha, en tu información de contacto) va en verde fuerte con letra blanca.
- **Vuelta atrás (como se escribió):** `git reset --hard v1.0.0-rc.43 && npm install && bash scripts/deploy.sh --sin-pull`. **No funciona así:** con las tablas nuevas en la base, `deploy.sh` ve `DROP` en el paso 2 y se para (la tienda sigue como está). Pendiente en `PLAN.md` §5.2.

## 14/11 · C-210 a C-218 (de rc.34 a `v1.0.0-rc.43`), sin anotar
Se compiló en producción el 14/11 a las 00:10 UTC (`fcdc4c0`). Claude lo vio desde fuera ese día, leyendo la versión de la portada, pero nadie anotó la subida.
- **Su SQL quedó confirmado** el 14/11, con la subida de rc.53: la base coincide con el esquema, que lo incluye.
- **No se sabe si se corrió el relleno de la fecha de publicación** (`c210-fecha-de-publicacion.sql`). Ni sus pruebas: quedan en `SIGUIENTE.md`, "Por confirmar de rc.43".

### El bloque que se subió: `v1.0.0-rc.43` (C-210 a C-218, con rc.35 a rc.42 adentro)
Antes, producción estaba en `v1.0.0-rc.34` (C-207), comprobada desde fuera el 13/11; su bloque está en `HISTORIAL.md`. Lo que sigue es el bloque tal como se preparó: hay que confirmar su SQL y sus pruebas.
- **C-210 (rc.35):**
  - "Destacados" muestra solo lo que tiene estrella, de toda la tienda;
  - "Recién llegados" va por la fecha de publicación, con hasta 4 por departamento;
  - las píldoras del panel van llenas, como las de la tienda, y los botones se animan.
- **C-211 (rc.36):** "Buscar en la web" con Claude Haiku 5.5 en esfuerzo alto, con Groq de respaldo. Una dependencia nueva (`@anthropic-ai/sdk`, la instala `deploy.sh`) y **una variable nueva en el `.env`**.
- **C-212 (rc.37):** el sorteo de la PlayStation 4: `/sorteo`, la tarjeta en Mi panel y Marketing → Sorteo. Dos tablas nuevas.
- **C-213 (rc.38):** la pestaña Resumen de la ficha del cliente, con Claude, y "Total gastado" sin lo pendiente ni lo cancelado. Sin cambio de base.
- **C-214 (rc.39):** "Redactar con Claude" en los mensajes de contacto. Sin cambio de base.
- **C-215 (rc.40):** los mensajes y las solicitudes por urgencia, con Claude. 9 columnas nuevas.
- **C-216 (rc.41):** sin píldoras ámbar: lo que hay que hacer va en un sello azul noche. Sin cambio de base.
- **C-217 (rc.42):** "Armar con Claude" en las campañas de correo. Sin cambio de base.
- **C-218 (rc.43):** el catálogo de la ferretería con Claude y "Lo tiene <proveedor>" en las solicitudes. Una tabla y una columna nuevas.

**SQL total** (`prisma migrate diff` contra el esquema de `v1.0.0-rc.34`). Es aditivo: 11 columnas nuevas y tres tablas nuevas; no toca ningún dato.
```sql
ALTER TABLE "products" ADD COLUMN "publishedAt" TIMESTAMP(3);

ALTER TABLE "contact_messages" ADD COLUMN "iaMotivo" TEXT,
ADD COLUMN "iaRevisadoAt" TIMESTAMP(3),
ADD COLUMN "iaTipo" TEXT,
ADD COLUMN "iaUrgencia" TEXT;

ALTER TABLE "product_requests" ADD COLUMN "iaArticuloId" TEXT,
ADD COLUMN "iaCoincide" TEXT,
ADD COLUMN "iaMotivo" TEXT,
ADD COLUMN "iaProductoId" TEXT,
ADD COLUMN "iaRevisadoAt" TIMESTAMP(3),
ADD COLUMN "iaUrgencia" TEXT;

CREATE TABLE "articulos_proveedor" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "departamento" TEXT,
    "categoria" TEXT,
    "marca" TEXT,
    "modelo" TEXT,
    "existencia" DECIMAL(65,30),
    "precioLista" DECIMAL(65,30),
    "enLista" BOOLEAN NOT NULL DEFAULT true,
    "vistoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "iaNombre" TEXT,
    "iaCategoriaId" TEXT,
    "iaDuda" TEXT,
    "iaNombreDe" TEXT,
    "iaRevisadoAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "articulos_proveedor_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "articulos_proveedor_supplierId_enLista_idx" ON "articulos_proveedor"("supplierId", "enLista");
CREATE UNIQUE INDEX "articulos_proveedor_supplierId_codigo_key" ON "articulos_proveedor"("supplierId", "codigo");
ALTER TABLE "articulos_proveedor" ADD CONSTRAINT "articulos_proveedor_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "sorteos" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "premio" TEXT NOT NULL,
    "imagen" TEXT,
    "costoPremioUSD" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "compraMinimaUSD" DECIMAL(65,30) NOT NULL DEFAULT 10,
    "topeInvitar" INTEGER NOT NULL DEFAULT 3,
    "desde" TIMESTAMP(3) NOT NULL,
    "hasta" TIMESTAMP(3) NOT NULL,
    "resultadoEl" TIMESTAMP(3) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT false,
    "sorteadoAt" TIMESTAMP(3),
    "ganadorUserId" TEXT,
    "ganadorEmail" TEXT,
    "ganadorDetalle" TEXT,
    "boletosAlSortear" INTEGER,
    "huellaLista" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sorteos_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sorteo_participantes" (
    "id" TEXT NOT NULL,
    "sorteoId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "invitadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sorteo_participantes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "sorteo_participantes_codigo_key" ON "sorteo_participantes"("codigo");
CREATE INDEX "sorteo_participantes_invitadoPorId_idx" ON "sorteo_participantes"("invitadoPorId");
CREATE UNIQUE INDEX "sorteo_participantes_sorteoId_userId_key" ON "sorteo_participantes"("sorteoId", "userId");
ALTER TABLE "sorteo_participantes" ADD CONSTRAINT "sorteo_participantes_sorteoId_fkey" FOREIGN KEY ("sorteoId") REFERENCES "sorteos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sorteo_participantes" ADD CONSTRAINT "sorteo_participantes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```
Después, una sola vez, el relleno de lo ya publicado: `docs/plan/scripts/c210-fecha-de-publicacion.sql`. Sin crons.

**Antes del deploy, la clave de Claude.** La del 13/11 ya no sirve (Anthropic responde "invalid x-api-key"): si la borraste, crea una nueva en platform.claude.com → API Keys. En la terminal del servidor, en `/var/www/electroshopve`:
1. `nano .env` y, al final, una línea nueva: `ANTHROPIC_API_KEY="tu clave"`. Guarda con Ctrl + O, Enter, y sal con Ctrl + X.
2. Comprueba que quedó una sola: `grep -c '^ANTHROPIC_API_KEY' .env` debe decir `1`.
3. **Opcional:** `ANTHROPIC_EFFORT="high"` es el esfuerzo por defecto. `"max"` tarda más de lo que nginx espera: no lo pongas sin hablar con Claude.

**Paso a paso.** En la terminal del servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb                       # v1.0.0-rc.34 y sin cambios
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc35.dump
bash scripts/deploy.sh                       # se detiene y muestra el SQL de arriba
npx prisma db push && bash scripts/deploy.sh # agrega las columnas y las tres tablas, y compila
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && psql "$DB" -f docs/plan/scripts/c210-fecha-de-publicacion.sql
git describe --tags --abbrev=0               # v1.0.0-rc.43
```
- `prisma db push` no debería preguntar nada: las columnas y las tablas son nuevas. Si avisa de perder datos, no sigas y pásale el texto a Claude.
- **El relleno termina con `publicados_sin_fecha`, que debe decir 0.** Si dice otro número, pásale la salida a Claude.

**Pruebas** (unos 10 minutos):
1. **En la computadora, en una ventana de incógnito,** abre el inicio.
   - "Destacados de la semana" muestra los que tienen la estrella: hoy, la hidrolavadora, el taladro, los audífonos y el SSD.
   - "Recién llegados" abre con la lijadora, el esmeril y la aspiradora.
2. **En el panel, Productos:** quítale la estrella a uno y recarga el inicio: ya no sale en Destacados. Vuelve a ponérsela.
3. **Publica un borrador** (uno de la ferretería, en Productos → Borradores): recarga el inicio y sale primero en "Recién llegados".
4. **En el panel, Productos → Nuevo producto → Producto físico:** escribe "Taladro de impacto 1/2 650 W Emtop" y toca "Buscar". En unos 20 segundos, la descripción dice "Redactada por Claude Haiku 5.5 (esfuerzo alto)…". Si dice Groq, la clave no quedó bien en el `.env`.
5. **En el panel, Órdenes:**
   - las píldoras van llenas: "Entregada" en verde con su ícono y "Digital" en azul, como en la tienda; "Pendiente", en azul noche con el reloj en cian (ninguna píldora ámbar en el panel);
   - la guía de ZOOM va en gris con el camión;
   - al pasar el ratón por "Códigos" o por el ojo, el botón se levanta.
6. **El resumen del cliente:** en el panel, Clientes → "Ver detalles" de un cliente con compras → pestaña **Resumen**.
   - "Lo que hay que atender" lista sus órdenes abiertas, garantías y cotizaciones; "Total gastado" no cuenta lo cancelado.
   - Toca **"Resumir con Claude"**: en unos 15 segundos dice quién es como cliente y hasta 3 productos para ofrecerle, y abajo "Redactado por Claude Haiku 5.5 (esfuerzo alto)". Si dice que falta la clave o que Claude no respondió, la clave del `.env` no quedó bien.
7. **La respuesta a un mensaje:** en el panel, Clientes → Mensajes y solicitudes → abre un mensaje → **"Redactar con Claude"**.
   - Arriba salen los datos que usó (su orden, un producto, la ciudad y el flete de ZOOM), y el texto se puede editar.
   - "Responder por correo" abre tu correo con el asunto y el texto. Si el mensaje es de alguien con cuenta y otro teléfono, no sale "Enviar por WhatsApp", a propósito.
8. **Los mensajes por urgencia:** en Mensajes y solicitudes, toca **"Ordenar por urgencia"** una vez (lo que llegó antes del deploy no está revisado).
   - En unos segundos, la lista queda con "Urgente", "Puede esperar" y de qué trata cada uno, y "Más urgentes primero" los ordena.
   - En **Solicitudes de productos**, si alguien pidió algo que ya vendes, sale "Ya está en la tienda" con el enlace.
9. **Una campaña con Claude:** en el panel, Marketing → Campañas de correo → **Nueva campaña**. En "¿De qué es la campaña?" escribe "Gift cards para Navidad" y toca **"Armar el borrador"**.
   - En unos 20 segundos se llenan el asunto y los bloques, con las gift cards de la tienda, sus fotos y sus precios, y la vista previa los muestra.
   - Revísala, envíate una prueba y bórrala o guárdala: nada se envía solo.
10. **El catálogo de la ferretería:** en el panel, Productos → Más → Lista del proveedor. Elige la ferretería y sube su lista como siempre (así queda guardada).
   - En el paso 3 sale **"Proponer con Claude"** con la cuenta de lo nuevo. La primera vez, para ver cómo propone, tócalo, deja que corra unos 30 segundos y toca **"Parar"**.
   - Revisa unas filas: el nombre propuesto, "Claude: categoría …" y, si tiene, su duda (salen en "Nombres para revisar"). Si te gusta, toca otra vez "Proponer con Claude" para los demás: lo hecho no se repite.
11. **El sorteo: armarlo y encenderlo** (en la computadora, con tu cuenta).
   1. **La foto de la consola:** súbela como foto de un producto (o en Configuración), ábrela y copia su dirección, la que empieza con `/api/uploads/`.
   2. **En el panel, Marketing → Sorteo:** revisa lo propuesto (premio, del día de hoy al 18/12, resultado el 20/12, USD 10 y 3 por invitar) y pon lo que te costó la consola.
   3. Pega la dirección de la foto, marca "En la tienda" y guarda.
   4. **En una ventana de incógnito,** abre `electroshopve.com/sorteo`: el premio con su foto, "Cómo participar" y las bases.
   5. **Con una cuenta de cliente,** en el teléfono: "Tus boletos" y "Compartir por WhatsApp". En Mi panel sale la tarjeta "Tienes N boletos".
   6. **El 20/12,** en Marketing → Sorteo, "Sortear ahora". Solo se puede después del cierre y una sola vez. Escríbele al ganador al correo que sale ahí.

**Vuelta atrás:** `git reset --hard v1.0.0-rc.34 && npm install && bash scripts/deploy.sh --sin-pull`. Las columnas y las tres tablas nuevas, y la clave del `.env`, no molestan al código anterior y se pueden quedar.

## 13/11 · C-207 (de rc.33 a `v1.0.0-rc.34`)
La subió Andrés el 13/11 con los pasos de abajo. Claude lo comprobó el mismo día desde fuera, como un visitante:
- **La portada dice `1.0.0-rc.34`.** Trae la franja "Feliz Navidad" (sin popup), "Lo último que llegó a la tienda", "Más categorías" y la sección de gift cards.
- **Ningún producto se repite:** Destacados 5, gift cards 6, Recién llegados 6 y Ferretería 12.
- **Lo que Andrés vio mal ese mismo día lo arregló C-210** (rc.35):
  - Destacados se completaba con relleno;
  - "Recién llegados" ordenaba por la fecha de creación, y la lijadora, el esmeril y la aspiradora (publicados el 13/11) no subían;
  - las píldoras del panel, al revés de las de la tienda.

### El bloque que se subió: `v1.0.0-rc.34` (C-207; unos 10 minutos)
Producción está en `v1.0.0-rc.33` (C-205), comprobada desde fuera el 13/11; su bloque está en `HISTORIAL.md`.
- **C-207 (rc.34):** el saludo navideño en una franja (ya no tapa la tienda), cada producto una sola vez en el inicio, "Recién llegados" de toda la tienda, las gift cards en una sola sección y "Compra por categoría" con fotos.

Sin cambio de base, sin variables nuevas, sin crons y sin dependencias nuevas.

**Paso a paso.** En la terminal del servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb   # v1.0.0-rc.33 y sin cambios
bash scripts/deploy.sh                             # no hay SQL: compila y reinicia
git describe --tags --abbrev=0                     # v1.0.0-rc.34
```

**Pruebas** (unos 10 minutos):
1. **En la computadora, en una ventana de incógnito,** abre el inicio y espera unos segundos.
   - Nada tapa la tienda.
   - Debajo de los destacados está la franja "Feliz Navidad", con "Ver ideas para regalar", que lleva a la página de regalos.
2. **Ningún producto se repite.** De arriba abajo:
   - "Destacados de la semana";
   - "Gift cards y recargas digitales", con las 6 tarjetas, su "Desde $…" y "Elegir monto";
   - "Recién llegados": la hidrolavadora, el taladro, el panel LED, Sonic, GTA V y el teclado;
   - "Ferretería", con lo demás de la ferretería.
3. **En la computadora, "Compra por categoría":**
   - Ferretería, con "12 productos";
   - Gift Cards y Recargas, y Videojuegos, cada una con la foto de un producto;
   - "Más categorías", con cuatro fotos redondas.
   - Ninguna dice "1 producto".
4. **En el teléfono,** la franja lleva el saludo y "Ver ideas para regalar →", y se toca en cualquier parte.
5. **En el panel, Marketing → Navidad:**
   - "El saludo en el inicio" tiene marcada "La franja navideña", con "Recomendada";
   - la vista previa muestra la franja;
   - en "Popup del home", el aviso dice que el inicio lleva la franja navideña.

**Vuelta atrás:** `git reset --hard v1.0.0-rc.33 && npm install && bash scripts/deploy.sh --sin-pull`. No hay nada de la base que deshacer.


## 12-13/11 · C-204, C-204b, C-199 y C-205 (de rc.29 a `v1.0.0-rc.33`, con rc.30 a rc.32 adentro)
**rc.30 (C-204)** la subió el equipo entre el 12 y el 13/11, sin anotarlo (usuario `luami`). El 13/11 el servidor decía `v1.0.0-rc.30` y la portada, `1.0.0-rc.30`. **rc.33** la subió el equipo el 13/11 desde rc.30, con los pasos de abajo. Por eso el SQL fue de 4 columnas: `suppliers.noShipTerms` ya estaba desde rc.30.

Claude lo comprobó el 13/11 desde fuera, como un visitante:
- **La portada dice `1.0.0-rc.33`.**
- **Los 12 productos publicados de la ferretería** traen `despacho` = La Victoria (ZOOM 244) en la API pública: en el panel ya se eligió "Él mismo, desde La Victoria".
- **"Calcula tu envío":**
  - `/api/public/envio/destinos` responde `200`;
  - el estimado de un cable de la ferretería a Caracas da un paquete desde La Victoria: ZOOM real, Bs 6.923,77 ($7,59), no aproximado.
- **Falta probar con una cuenta:** la Lista del proveedor por pasos (C-205) y una compra mixta en dos paquetes.

### El bloque que se subió: `v1.0.0-rc.33` (C-204, C-204b, C-199 y C-205, con rc.30 a rc.32 adentro; unos 25 minutos)
Producción está en `v1.0.0-rc.29` (C-203), comprobada desde fuera el 12/11; su bloque está en `HISTORIAL.md`.
- **C-204 (rc.30):** la carga masiva completa: el Excel y las fotos juntos, lo que no se envía, "Sugeridos", la columna "Modelo" y el paso 5 (la lista de control, "Completar con la web" y "Publicar los listos").
- **C-204b (rc.31):** lo que no se envía, sin falsos positivos ("Motobomba a gasolina" se crea), el botón "Sí se envía", y de una carpeta solo se toman las fotos.
- **C-199 (rc.32):** el envío desde el proveedor (dos paquetes y dos órdenes, solo envío) y "Calcula tu envío" en la ficha y el carrito.
- **C-205 (rc.33):** la Lista del proveedor por pasos, los campos del tamaño de su dato y los filtros con ícono y subtítulo. Sin cambio de base.

**SQL total** (`prisma migrate diff` contra el esquema de `v1.0.0-rc.29`). Es aditivo: cinco columnas nuevas.
```sql
ALTER TABLE "suppliers" ADD COLUMN "dispatchCityCode" TEXT, ADD COLUMN "dispatchCityName" TEXT, ADD COLUMN "noShipTerms" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "orders" ADD COLUMN "dispatchCityCode" TEXT, ADD COLUMN "dispatchCityName" TEXT;
```
Sin variables nuevas, sin crons y sin dependencias nuevas.

**Paso a paso.** En la terminal del servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb                       # v1.0.0-rc.29 y sin cambios
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc33.dump
bash scripts/deploy.sh                       # se detiene y muestra el SQL de arriba
npx prisma db push && bash scripts/deploy.sh # aplica las cinco columnas y compila
git describe --tags --abbrev=0               # v1.0.0-rc.33
```
- `prisma db push` no debería preguntar nada: las columnas son nuevas. Si avisa de perder datos, no sigas y pásale el texto a Claude.

**Después del deploy, en el panel:** Productos → Más → Lista del proveedor. Elige el proveedor de la ferretería y, en "Quién despacha sus pedidos", "Él mismo, desde La Victoria" (está en el grupo Aragua).

**Pruebas** (unos 15 minutos, en la computadora; la consola se abre con F12):
1. **Una pestaña de antes del deploy (C-203):** antes de correr el guion, deja abierta la Lista del proveedor. Después, sin recargar, toca "Productos": se carga entera y sin errores rojos.
2. **"Calcula tu envío":** en la ficha de cualquier producto físico publicado, elige tu estado y tu ciudad. Sale lo que cobra ZOOM, en $ y Bs. En otra ficha, recuerda la ciudad.
3. **La Lista del proveedor (C-204 y C-205):** arriba se ven los 5 pasos.
   - En el paso 1, elige el proveedor y marca "Su lista trae el IVA incluido": el descuento y el margen son campos chicos, y "Así queda" muestra la cuenta.
   - En el paso 2, suelta juntos el archivo de los 70, su listado de existencia y la carpeta "Fotos para subir": dice "105 fotos · 74 códigos de su lista con foto".
   - En el paso 3, las píldoras llevan ícono y subtítulo, la "Motobomba a gasolina" dice "Nuevo" y cada fila con foto muestra su miniatura.
4. **Lo de la ferretería** (cuando publiques el primero):
   - su ficha dice "Sale desde La Victoria", sin delivery ni retiro en Guanare;
   - en el carrito, con algo de la tienda, "Tu pedido llega en 2 paquetes";
   - el checkout no ofrece retiro ni delivery.

**Vuelta atrás:**
- `git reset --hard v1.0.0-rc.29 && npm install && bash scripts/deploy.sh --sin-pull`.
- Las columnas no molestan al código anterior.
- Una compra hecha en dos paquetes queda como dos órdenes normales.

## 11-12/11 · C-203 (de rc.28 a `v1.0.0-rc.29`)
Lo subió el equipo entre el 11 y el 12/11 (no quedó anotado quién). Claude lo comprobó el 12/11 desde fuera, como un visitante:
- **El filtro de las pestañas viejas está activo.** Un pedido del router sin versión a `/categorias` (`Sec-Fetch-Dest: empty` y `Sec-Fetch-Site: same-origin`) responde `204`, y la página normal, `200`.
- **La miniatura de un video de `/servicios`,** por el optimizador de imágenes, responde `200` (`image/jpeg`). Antes daba 400.
- **La prueba con una pestaña abierta durante el deploy** pasó al bloque de rc.30 (`SIGUIENTE.md`), porque se hace en el próximo deploy.

### El bloque que se subió: `v1.0.0-rc.29` (C-203; unos 10 minutos)
Producción está en `v1.0.0-rc.28` (C-201, C-202 y C-200), subida el 10/11 por Andrés y comprobada desde fuera. Su bloque está en `HISTORIAL.md`.
- **C-203 (rc.29):**
  - una pestaña abierta antes de un deploy se recarga entera al navegar, en vez de mezclar las dos versiones;
  - el deploy sigue sirviendo 7 días los archivos del navegador de las versiones anteriores;
  - las miniaturas de los videos de `/servicios` se ven.

**Sin SQL**, sin variables nuevas y sin crons. `package-lock.json` cambió solo en el número de versión: el guion corre `npm install` y no instala nada nuevo.

**Paso a paso.** En la terminal del servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb   # v1.0.0-rc.28 y sin cambios
git pull --ff-only                                 # primero: este deploy cambia deploy.sh, y el que corre no se actualiza solo
bash scripts/deploy.sh                             # en el paso 4 dice "Archivos de versiones anteriores que se siguen sirviendo: N"
git describe --tags --abbrev=0                     # v1.0.0-rc.29
curl -s -o /dev/null -w '%{http_code}\n' -H 'sec-fetch-dest: empty' -H 'sec-fetch-site: same-origin' http://127.0.0.1:3000/categorias   # 204
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/categorias                                                                # 200
```
- El primer `curl` hace de una pestaña de antes del deploy, sin versión: responde `204`, vacío. El segundo es abrir la página: `200`.
- Si el primero responde `200`, el filtro no está activo: no sigas con las pruebas y pásale la salida a Claude.

**Pruebas** (unos 5 minutos, en la computadora; la consola se abre con F12 → Consola):
1. **Una pestaña vieja:** antes del deploy, deja abiertas `/categorias` y el panel de Categorías. Después del deploy, sin recargar, haz clic en un enlace en cada una. La página se carga entera (se ve el parpadeo) y la consola no muestra errores rojos.
2. **Navegar normal:** en una pestaña nueva, recorre la tienda (Productos, una ficha, el carrito) y el panel. Las páginas cambian sin recargarse enteras, como siempre.
3. **Servicios:** `/servicios` muestra las miniaturas de los videos.

**Vuelta atrás:** `git reset --hard v1.0.0-rc.28 && npm install && bash scripts/deploy.sh --sin-pull`. Sin cambio de base.


## 10/11 (noche) · C-201, C-202 y C-200 (de rc.25 a `v1.0.0-rc.28`, con rc.26 y rc.27 adentro)
Subido el 10/11 por Andrés, con `scripts/ferreteria-departamento.ts --aplicar`. Claude lo comprobó el mismo día desde fuera, como un visitante:
- `/`, `/productos`, `/categorias`, `/llms.txt`, `/sitemap.xml`, `/feed/productos.xml` y `/api/products/public` responden 200.
- **C-200:**
  - `/categorias/ferreteria` tiene el aviso del envío y los chips de sus categorías.
  - `/categorias/pinturas` existe, con la miga hacia Ferretería y el aviso.
  - `/categorias` muestra Ferretería sin sus 9 categorías sueltas.
  - El inicio todavía no muestra la vitrina ni el acceso, porque no hay productos publicados: así tiene que ser.
- **C-202:**
  - Las direcciones viejas de los productos renombrados responden 308 a la nueva: `fuente-poder-hp-pce011-250-watts` y `nintendo-eshop-card-saldo`.
  - El producto renombrado comparte con su nombre nuevo en `og:title`, y su imagen (200, JPEG) se ve también por la dirección vieja.
- Lo que necesita una cuenta quedó en `SIGUIENTE.md`, "Por confirmar de rc.28".
- **Los 14 nombres:** Andrés los cambió con el botón "Usar este nombre", y 10 quedaron con los nombres propios en minúscula o en inglés (lista en `SIGUIENTE.md`).

### El bloque que se subió: `v1.0.0-rc.28` (C-201, C-202 y C-200, con rc.26 y rc.27 adentro; unos 20 minutos)
Producción está en `v1.0.0-rc.25`, subida el 10/11 y comprobada desde fuera; su bloque está en `HISTORIAL.md`.
- **C-201 (rc.26):** el inicio de Mi panel sin errores y más claro.
- **C-202 (rc.27):** los nombres de producto escritos normal (la columna "Nombre en la tienda" y el aviso del asistente), y cambiar un nombre ya no rompe el enlace.
- **C-200 (rc.28):** el departamento Ferretería, que no se ve hasta que tenga productos publicados, y el pack de íconos v1.2.

**SQL total** (`prisma migrate diff` contra el esquema de `v1.0.0-rc.25`). Es aditivo: tres columnas nuevas.
```sql
ALTER TABLE "products" ADD COLUMN "previousSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[], ADD COLUMN "supplierName" TEXT;
ALTER TABLE "categories" ADD COLUMN "isDepartment" BOOLEAN NOT NULL DEFAULT false;
```
Sin variables nuevas, sin crons y sin dependencias nuevas. Un guion para después: `scripts/ferreteria-departamento.ts`.

**Paso a paso.** En la terminal del servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb                       # v1.0.0-rc.25 y sin cambios
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc28.dump
bash scripts/deploy.sh                       # se detiene y muestra el SQL de arriba
npx prisma db push && bash scripts/deploy.sh # aplica las tres columnas y compila
git describe --tags --abbrev=0                                          # v1.0.0-rc.28
npx tsx scripts/ferreteria-departamento.ts            # muestra lo que haría: Ferretería y sus 9 categorías
npx tsx scripts/ferreteria-departamento.ts --aplicar  # las crea
```
- `prisma db push` no debería preguntar nada, porque las tres columnas son nuevas. Si avisa de perder datos, no sigas y pásale el texto a Claude.
- El guion no cambia nada de lo que ve el cliente: el departamento aparece cuando tenga productos publicados, y eso espera a C-199.

**Pruebas** (unos 20 minutos; si no ves un cambio, recarga):
1. **Mi panel (C-201), en el teléfono, con una cuenta de cliente que tenga alguna compra:**
   - Nada se sale de la pantalla.
   - Dice "Actividad reciente" y nunca "Saldo".
   - No sale "En vivo", y en Garantía se ven enteras las tres pestañas.
2. **Lista del proveedor (C-202):**
   - Sube el archivo de los 60 con su listado de existencia.
   - En "Nuevos", la columna se llama "Nombre en la tienda", y "Nombres para revisar" filtra lo que va en ámbar. No hace falta crear nada.
3. **El aviso del asistente (C-202):** edita el teclado AOAS sin guardar. Sale "Está en mayúsculas" con el nombre propuesto.
4. **Categorías (C-200):**
   - Están Ferretería y sus 9 categorías, con los íconos nuevos.
   - Ferretería tiene marcada "Departamento aparte".
   - En la tienda no cambió nada: ni la franja ni el inicio la muestran, porque todavía no tiene productos publicados.
5. **Cambiar un nombre (C-202), cuando apruebes los 14 de `estado/C-202.md`:** renombra uno y abre su dirección vieja en una ventana de incógnito. Lleva sola a la nueva.

**Vuelta atrás:**
- `git reset --hard v1.0.0-rc.25 && npm install && bash scripts/deploy.sh --sin-pull`.
- Las tres columnas y las categorías del guion no molestan al código anterior.
- Si ya se renombró algún producto, sus direcciones viejas vuelven a dar "no encontrado" hasta subir de nuevo.


## 10/11 · C-196, C-196b y C-197 (de rc.23 a `v1.0.0-rc.25`, con rc.24 adentro)
Subido el 10/11 por Andrés. Claude lo comprobó el mismo día desde fuera, como un visitante:
- La ficha del teclado AOAS tiene la tarjeta nueva: "De un vistazo", "Tipo de LED" (no en mayúsculas), las especificaciones en dos columnas y sin "No especificado" en pantalla (C-197).
- **La base nueva está aplicada:** la ficha lee todas las columnas del producto (`findFirst` con `include`), y sin `supplierId`, `supplierSku` y `supplierSyncedAt` daría error. Responde 200.
- `/`, `/productos` y `/api/products/public` responden 200; la API pública no dice proveedor ni costo; `/admin/products/proveedor` pide sesión (307).

Lo que necesita una cuenta (el panel y la Lista del proveedor) quedó en `SIGUIENTE.md`, "Por confirmar de rc.25".

Producción estaba en `v1.0.0-rc.23`; rc.24 fue adentro. Después de este deploy, `git describe --tags --abbrev=0` en el servidor dice `v1.0.0-rc.25`.
- **C-196:** Admin → Productos para miles de productos: la lista por páginas, el proveedor y el costo en cada producto, y Productos → Más → Lista del proveedor (su Excel en lote y las fotos por código).
- **C-196b:** en la Lista del proveedor, la casilla "Su lista trae el IVA incluido".
- **C-197:** la ficha del producto en una sola tarjeta, sin el hueco de la Descripción.

**SQL total** (`prisma migrate diff` contra el esquema de `v1.0.0-rc.23`). Es aditivo: una tabla, tres columnas, cinco índices y una clave:
```sql
ALTER TABLE "products" ADD COLUMN "supplierId" TEXT, ADD COLUMN "supplierSku" TEXT, ADD COLUMN "supplierSyncedAt" TIMESTAMP(3);
CREATE TABLE "suppliers" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "discountPercent" DECIMAL(65,30) NOT NULL DEFAULT 0, "pricesIncludeTax" BOOLEAN NOT NULL DEFAULT false, "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "suppliers_name_key" ON "suppliers"("name");
CREATE INDEX "products_status_idx" ON "products"("status");
CREATE INDEX "products_categoryId_idx" ON "products"("categoryId");
CREATE INDEX "products_createdAt_idx" ON "products"("createdAt");
CREATE UNIQUE INDEX "products_supplierId_supplierSku_key" ON "products"("supplierId", "supplierSku");
ALTER TABLE "products" ADD CONSTRAINT "products_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```
Sin variables nuevas, sin crons y sin dependencias nuevas.

**Paso a paso.** En la terminal del servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb                       # v1.0.0-rc.23 y sin cambios
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc25.dump
bash scripts/deploy.sh                       # para y muestra el SQL de arriba
npx prisma db push && bash scripts/deploy.sh # aplica y compila (ver la nota de abajo)
git describe --tags --abbrev=0                                          # v1.0.0-rc.25
```
(`git describe --tags` sin `--abbrev=0` dice `v1.0.0-rc.25-2-g…`: son los dos commits de documentación que van después de la etiqueta. Es normal.)
**Nota sobre `prisma db push`:** va a avisar "There might be data loss" por el índice único de `supplierId` y `supplierSku`, y a preguntar si sigue. **No se pierde nada:** las dos columnas son nuevas y están vacías (probado el 10/11 en una copia con productos: quedan intactos). Si el aviso es solo ese, responde `y`. Si en vez de preguntar dice "Use the --accept-data-loss flag", corre `npx prisma db push --accept-data-loss && bash scripts/deploy.sh`. Si el aviso nombra otra cosa (un DROP o un cambio de tipo), para y avísale a Claude.

**Pruebas** (unos 15 minutos; si al probar no ves un cambio, recarga la página):
1. **Productos:** arriba dice "N en el catálogo · N activos · N destacados" y abajo "Mostrando 1 a N de N". Los filtros (Todos, Activos, Borradores, Sin stock, Archivados y Por revisar) tienen sus números.
2. **El buscador:** escribe `teclado aoas` (en otro orden y en minúsculas) y aparece el teclado. Ordena por "Precio: menor a mayor".
3. **Un proveedor:** edita un producto físico → paso **Precios** → "Proveedor" → **+ Agregar proveedor…**, escribe el nombre de la ferretería, **Agregar**, pon su código en "Código en el proveedor" y guarda. En la lista, el producto dice el proveedor y el código bajo el SKU, y la columna Costo trae el margen. El filtro "Todos los proveedores" lo encuentra.
4. **Productos → Más → Lista del proveedor:** elige el proveedor (el de la ferretería), marca **"Su lista trae el IVA incluido"**, deja el descuento en 0 y sube su listado de existencia y su lista de precios (los dos `.xls`). Dice cuántos hay en su lista y cuántos con existencia, y en la vista previa la bomba Daewoo de 1/2 HP (R023127) dice costo $47,33 y precio sugerido $71,37. **No crees nada todavía:** primero C-199 y C-200 (sección 4).
5. **La ficha, en la computadora y en el teléfono:** abre el teclado AOAS. La descripción y las especificaciones van en una sola tarjeta, sin hueco; al lado de la descripción, Aoas, M-880, 30 días y Nuevo; las especificaciones en dos columnas, con "Tamaño" y "Tipo de LED" (no en mayúsculas) y sin "Switches: No especificado". En el teléfono, todo en una columna.
6. **Teléfono:** Productos se ve en tarjetas, sin scroll de lado, y abajo están las páginas.
7. **Exportar:** Más → Exportar todo (CSV) abre en Excel con los acentos bien y las columnas de costo y proveedor.

**Vuelta atrás:**
- El código: `git reset --hard v1.0.0-rc.23 && npm install && bash scripts/deploy.sh --sin-pull`. La tabla y las columnas nuevas no molestan al código anterior: se quedan.
- Si hace falta la base de antes (no debería): `~/respaldo-antes-rc25.dump`, con el guion de `OPERACION.md`.

## Entre el 07 y el 10/11 · C-195 (de rc.22 a `v1.0.0-rc.23`)
Subido después del 07/11 (no quedó anotado quién ni cuándo). Claude lo comprobó el 10/11 desde fuera: `/images/studio/chispa-3/senala.png`, que solo existe desde rc.23, responde 200.
- **C-195:** Chispa 3.0. Cambian sus 10 imágenes de ElectroStudio, que también usa el popup navideño: pulgares cortos, una silueta por mano y la mano de señalar nueva. Las imágenes van en otra carpeta, `/images/studio/chispa-3/`, porque la tienda guarda 30 días las imágenes optimizadas.

Sin SQL, sin variables nuevas y sin crons. El paso a paso fue `bash scripts/deploy.sh` y `git describe --tags` → `v1.0.0-rc.23`.

**Pruebas** (unos 5 minutos; siguen por confirmar en `SIGUIENTE.md`):
1. **Teléfono, en incógnito, con el tema navideño encendido:** el popup muestra a Chispa saludando con la mano nueva: los dedos abiertos y el pulgar corto.
2. **ElectroStudio → Nueva historia → Felicitación → Contenido:** en el selector de Chispa, "Pulgar arriba" tiene el pulgar corto y grueso, y "Señala", el pulgar cruzado. La historia muestra la misma pose.
3. **Una historia vieja con Chispa** se abre y lo muestra con las manos nuevas.

**Vuelta atrás:** `git reset --hard v1.0.0-rc.22 && bash scripts/deploy.sh --sin-pull`. Vuelven la carpeta y las imágenes de antes. Sin cambio de base.

## 06/11 · C-191 a C-194 (de rc.21 a `v1.0.0-rc.22`)
Subido el 06/11 por Andrés: los archivos nuevos tienen en el servidor la fecha de las 20:05, hora de Venezuela. Claude lo comprobó el 07/11, pidiendo las páginas como un visitante:
- `/registro` tiene la casilla "Quiero recibir ofertas y novedades por correo" (C-191).
- El inicio trae el popup navideño nuevo: "Electro Shop te desea", "De parte de todo el equipo" y Chispa con el gorro (C-194).
- `/servicios` tiene "Antes" y "Después" (C-192). `/ideas-para-regalar` responde 200.
- Las 10 imágenes de Chispa de ElectroStudio son las del repositorio (C-193).

Lo que necesita una cuenta (el panel, Mi panel y que se aplicó la columna nueva) quedó en `SIGUIENTE.md`, "Por confirmar de rc.22".

Producción está en `v1.0.0-rc.21`. Después de este deploy, `git describe --tags` en el servidor dice `v1.0.0-rc.22`.
- **C-191:** el permiso para las promociones (registro y Mi panel) y el desglose en Marketing.
- **C-192:** el ámbar solo para avisos, con la placa azul noche en los correos.
- **C-193:** ElectroStudio con Chispa, el toque navideño, los íconos del pack, el texto nuevo y las plantillas Regalos y Felicitación.
- **C-194:** el popup navideño con la felicitación.

**SQL total** (`prisma migrate diff` contra el esquema de `v1.0.0-rc.21`). Es aditivo:
```sql
ALTER TABLE "notification_preferences" ADD COLUMN "emailPromotionsAt" TIMESTAMP(3);
```
Sin variables nuevas y sin crons.

**Paso a paso.** En la terminal del servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb                       # v1.0.0-rc.21 y sin cambios
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc22.dump
bash scripts/deploy.sh                       # para y muestra el SQL de arriba (1 ADD COLUMN)
npx prisma db push && bash scripts/deploy.sh # si es solo eso; compila
git describe --tags                                                     # v1.0.0-rc.22
```

**Pruebas** (unos 15 minutos; si al probar no ves un cambio, recarga la página):
1. **Marketing → Campañas de correo:** dice "N de M clientes" (todos los clientes) y debajo cuántos no han decidido, cuántos dijeron que no y cuántos no verificaron el correo.
2. **Teléfono, en incógnito, `/registro`:** debajo de los términos, la casilla de las ofertas, sin marcar.
3. **Con una cuenta de cliente que nunca decidió:** Mi panel muestra "¿Te avisamos de las ofertas?". "Sí, por correo" la quita y en Marketing sube "aceptan".
4. **Marketing → Correos de la tienda:** "Certificado de curso", "Gift card" y "Código digital" llevan la placa azul noche; "Pago en revisión" ya no tiene la caja ámbar.
5. **Productos:** "Destacado" en azul. **Teléfono, `/servicios`:** "Antes" y "Después" se leen.
6. **ElectroStudio → Nueva historia → Regalos por presupuesto:** elige "De $20 a $50": salen solo productos de ese tramo. Con tres, la historia muestra las tarjetas y el QR.
7. **Nueva historia → Felicitación:** "¡Feliz Navidad!" con Chispa saludando con el gorro. En Diseño, el "Toque navideño" pone el gorro en el logo; en una historia de un producto físico, con las fechas cargadas, sale la franja del 24.
8. **Publicar → Escribir el texto:** trae el WhatsApp y unos 10 hashtags.
9. **Teléfono, en incógnito, con el tema navideño encendido:** al entrar sale el popup nuevo con Chispa. "Ver ideas para regalar" lleva a la página de regalos.

**Vuelta atrás:**
- El código: `git reset --hard v1.0.0-rc.21 && npm install && bash scripts/deploy.sh --sin-pull`. La columna no molesta al código anterior.
- Las historias de Regalos o Felicitación que se hayan creado se abrirían como "1 producto" con el código anterior: conviene borrarlas antes.

## 06/11 · C-189 y C-190 (de rc.20 a `v1.0.0-rc.21`)
Subido el 06/11 por Andrés. Claude comprobó desde fuera que `/ideas-para-regalar` responde 200.

Producción está en `v1.0.0-rc.20`, con el tema navideño ya encendido; ese bloque pasó a `HISTORIAL.md`. Después de este deploy, `git describe --tags` en el servidor dice `v1.0.0-rc.21`.
- **C-189:** el selector de íconos de categorías, cerrado al pack. El checkout baja de 6,3 a 1,3 MB de JS. Se quitan dos librerías: el `deploy.sh` reinstala las dependencias porque cambió el lockfile.
- **C-190:** la página Ideas para regalar, la franja "pide hasta el … para que llegue antes del 24" y los dos borradores de campaña.

**SQL total** (`prisma migrate diff` contra el esquema de `v1.0.0-rc.20`). Es aditivo:
```sql
ALTER TABLE "company_settings" ADD COLUMN "christmasCutoffLocal" DATE,
ADD COLUMN "christmasCutoffShipping" DATE;
```
Sin variables nuevas y sin crons.

**Paso a paso.** En la terminal del servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb                       # v1.0.0-rc.20 y sin cambios
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc21.dump
bash scripts/deploy.sh                       # para y muestra el SQL de arriba (2 ADD COLUMN)
npx prisma db push && bash scripts/deploy.sh # si es solo eso; instala las dependencias y compila
git describe --tags                                                     # v1.0.0-rc.21
npx tsx scripts/campanas-navidad.ts            # muestra lo que haría
npx tsx scripts/campanas-navidad.ts --aplicar  # crea los 2 borradores (otra vez: 0). Nunca envía
```

**En el panel** (Marketing → Navidad → "Para que llegue antes del 24"): el último día para pedir por ZOOM o MRW y el de delivery en Guanare, **confirmados con ZOOM, MRW y el delivery**. Sin fechas no sale ninguna franja.

**Pruebas** (unos 10 minutos; si al probar no ves un cambio, recarga la página):
1. **Teléfono, en incógnito:** `/ideas-para-regalar` abre con los tres presupuestos y el rótulo "Navidad". "Más de $50" lleva a su sección.
2. **Sin fechas cargadas:** la ficha de un físico y el carrito no dicen nada de "antes del 24".
3. **Con las fechas cargadas y guardadas:** sale la franja en la ficha de un físico, en el carrito con un físico y en Ideas para regalar. Una ficha digital no la lleva.
4. **La tarjeta navideña de la portada:** "Ver ideas para regalar" lleva a la página nueva. Si lleva a `/productos`, borra el campo "Enlace del botón" en Marketing → Navidad.
5. **Marketing → Campañas de correo:** los dos borradores, sin enviar. Mándate una prueba de cada uno antes de enviarlos en su fecha.
6. **Admin → Categorías → Consolas → Editar:** salen los 35 íconos del pack, dice "Seleccionado: Consolas" y ya no está el campo de importar.
7. **Checkout en el teléfono:** abre más rápido y siguen los logos de Binance, Zelle y PayPal.
8. **WhatsApp desde el teléfono:** comparte `https://electroshopve.com/ideas-para-regalar` y sale su imagen.

**Vuelta atrás:**
- La franja: borra las fechas o apaga el tema, sin deploy.
- Las campañas: borra los borradores.
- El código: `git reset --hard v1.0.0-rc.20 && npm install && bash scripts/deploy.sh --sin-pull`. Las columnas no molestan al código anterior.
- Una categoría guardada con un ícono del pack se vería como "Otros" con el código anterior, hasta volver a elegirlo.

**Decidido por Andrés (06/11, C-190):** las gift cards con varios montos salen en cada presupuesto donde tienen un monto, y la franja es solo para Navidad, sin versión de Reyes.

## 06/11 · C-186 y C-188 (de rc.19 a `v1.0.0-rc.20`)
Subido el 06/11 por Andrés. Claude lo comprobó desde fuera:
- los ajustes públicos dicen `gorroNavidad: "ajustado"`: Andrés ya encendió el tema;
- la portada trae los íconos propios, con la clase `iconos-marca`.

- **C-186 · Tema navideño:** el gorro de Santa en el logo, en dos versiones; la tarjeta navideña del popup; Marketing → Navidad con fechas y sin deploy. Tiene 9 columnas en `company_settings` (`estado/C-186.md`).
- **C-188 · Los íconos propios:** 156 íconos del pack en lugar de react-icons, en la tienda y el panel. El sello "Digital" va sin el rayito (`estado/C-188.md`).

Andrés decidió subir los dos juntos. C-188 no cambia la base: el SQL de abajo es solo el de C-186.

Producción está en `v1.0.0-rc.19`; el bloque de rc.19 pasó a `HISTORIAL.md`. Después de este deploy, `git describe --tags` en el servidor dice `v1.0.0-rc.20`. **Desde el deploy se ven los íconos nuevos. La Navidad, en cambio, no se ve hasta que se encienda en el panel.**

**SQL total** (`prisma migrate diff` contra el esquema de `v1.0.0-rc.19`). Es aditivo, todo en `company_settings`:
```sql
ALTER TABLE "company_settings" ADD COLUMN "christmasHat" TEXT NOT NULL DEFAULT 'ajustado',
ADD COLUMN "christmasPopup" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "christmasPopupButton" TEXT,
ADD COLUMN "christmasPopupLink" TEXT,
ADD COLUMN "christmasPopupText" TEXT,
ADD COLUMN "christmasPopupTitle" TEXT,
ADD COLUMN "christmasTheme" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "christmasThemeFrom" DATE,
ADD COLUMN "christmasThemeUntil" DATE;
```
Sin variables nuevas, sin crons y sin dependencias nuevas.

**Paso a paso.** En el servidor, en `/var/www/electroshopve`:
```bash
git describe --tags --abbrev=0 && git status -sb                       # v1.0.0-rc.19 y sin cambios
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc20.dump
bash scripts/deploy.sh                       # para y muestra el SQL de arriba (9 ADD COLUMN en company_settings)
npx prisma db push && bash scripts/deploy.sh # si es solo eso
git describe --tags                                                     # v1.0.0-rc.20
```

**Encenderlo (Admin → Marketing → Navidad):**
1. El gorro "Ajustado al sello" ya viene elegido. "Clásico" es la otra opción.
2. "Popup al entrar": "La tarjeta navideña" ya viene elegida. Elige "La imagen del popup" si prefieres una pieza tuya de ElectroStudio.
3. **Para verlo hoy:** enciéndelo sin fechas y guarda. **Para dejarlo listo:** toca "Del 1 de diciembre al 6 de enero de 2027", enciende y guarda. Queda "Programado" y se prende solo el 1/12.

**Pruebas** (unos 10 minutos):
1. **Antes de encender**, en incógnito: la portada y el popup de siempre ("Ofertas de bienvenida"), sin gorros.
2. **Encendido sin fechas**, en incógnito, en el teléfono y en la computadora:
   - el gorro en el logo de arriba y en el del pie;
   - a los 2 segundos y medio, la tarjeta: la pantalla del sello se enciende y el gorro cae y se mece;
   - "Ver ideas para regalar" lleva a los productos.
3. **Cambia al otro gorro** y guarda: la tienda cambia en la siguiente visita.
4. En la pestaña **"Popup del home"** sale el aviso de que se muestra la tarjeta en lugar de la imagen.
5. **Apaga y guarda:** la tienda vuelve a ser la de siempre. Después déjalo programado del 1/12 al 6/1.
6. **Íconos, inicio en la computadora:** "Compra por categoría" va en dos tonos, "Gift Cards y Recargas" muestra una tarjeta y no la cuadrícula, y los sellos "Digital" ya no tienen el rayito.
7. **Íconos, menú y ficha:**
   - el menú "Categorías" del encabezado muestra cada categoría con su dibujo;
   - en la ficha de un digital, "Recarga directa" o "Entrega digital" llevan la pantalla;
   - el corazón de favoritos se llena al tocarlo.
8. **Íconos, checkout:** los íconos de "Información de contacto", "Método de pago", "Notas" y "Resumen del pedido" se ven. Antes no.
9. **Íconos, panel:**
   - el menú de la izquierda;
   - la estrella de destacado llena en Productos;
   - en Categorías, el selector con los dibujos nuevos;
   - en Transacciones, "Salida" en lugar de "Retiro".
10. **Íconos, teléfono:** la barra inferior y el menú "Más".

**Vuelta atrás:**
- Del tema: apagarlo en el panel. Es inmediato y sin deploy.
- Del código: `git reset --hard v1.0.0-rc.19 && npm install && bash scripts/deploy.sh --sin-pull`. Las columnas nuevas no molestan al código anterior. La base está en `~/respaldo-antes-rc20.dump`.

## 06/11 · C-187, la limpieza de C-185 y los stickers (de rc.18 a `v1.0.0-rc.19`)
Subido el 06/11 por Andrés. Claude lo comprobó desde fuera: `/api/categories` ya cuenta solo lo publicado (Gift Cards y Recargas 6, Consolas 0, Misceláneos 1).
- **C-187 · Productos:**
  - Un producto con ventas que se borra para siempre queda **eliminado** (`products.eliminadoAt`), fuera de la lista, de la papelera y de la tienda, con su historia intacta.
  - Lo archivado va en su filtro y sin estrella.
  - Mejoras: "Por revisar", la vista que se recuerda, "Deshacer" al cambiar el estado, la estrella en la lista y el panel en el teléfono (`estado/C-187.md`).
- **C-185:** la limpieza del repositorio. Los 40 uploads versionados se respaldaron antes del pull y se devolvieron después.
- **Los stickers de Chispa de Luis** (`chispa/`).

**Diagnóstico de producción** (`docs/plan/scripts/diagnostico-c187.sql`, corrido por Andrés el 06/11):
- **Los 5 "Archivados" fuera de la papelera tienen órdenes**, por eso no se podían borrar:
  - con órdenes canceladas: STEAM CARD (SALDO) `W2313131` y MINI CONSOLA NINTENDO SUP-400 `INT6154`, los dos destacados, y CABLE HDMI 3 METROS REFORZADO `INT17552800001`;
  - con órdenes entregadas: "Producto Test" `TEST` (2) y "Test Digital" `TESTCARD` (1, con un código digital).
- **La bitácora muestra el ciclo del error:** el 05/11 cerca de las 22:30 (hora de Venezuela) los 5 se movieron a la papelera y se borraron para siempre. Cada uno volvió como "archivado".
- **`/api/categories` contaba de más** en Celulares y Tablets (1 contra 0), Consolas (3 contra 0), Gift Cards y Recargas (7 contra 6) y Misceláneos (2 contra 1).
- **2 archivados seguían destacados.**

El bloque de C-184 (rc.18), con el SQL, lo comprobado y su vuelta atrás, pasó a `HISTORIAL.md`. Después del deploy, `git describe --tags` en el servidor dice `v1.0.0-rc.19`.

**SQL total** (`prisma migrate diff` contra el esquema de `v1.0.0-rc.18`). Es aditivo:
```sql
ALTER TABLE "products" ADD COLUMN "eliminadoAt" TIMESTAMP(3);
```
Sin variables nuevas y sin crons nuevos. El cron de la papelera sigue igual; solo su registro cambia "archivados" por "conservados".

**Paso a paso (como se dio).** En el servidor, en `/var/www/electroshopve`:
```bash
# 0. Tu cuenta: en el panel, arriba a la derecha, debe decir "Super Admin" (recuperar un eliminado es solo del dueño)
# 1. Comprobar sin cambiar nada
git describe --tags --abbrev=0 && git status -sb                       # v1.0.0-rc.18 y sin cambios
crontab -l | grep papelera && tail -n 5 ~/cron-papelera.log            # "archivados" mayor que 0 = los zombis que devolvía el cron
# 2. Respaldo de la base (hay cambio de base)
DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc19.dump
# 3. Los 40 uploads de C-185, ANTES del pull (después git ya no los lista y el pull los borraría)
git ls-files public/uploads | tar czf ~/uploads-versionados-C185.tgz -T - && tar tzf ~/uploads-versionados-C185.tgz | wc -l   # 40
# 4. Deploy: para y muestra el SQL de arriba. Si es solo esa línea:
bash scripts/deploy.sh
npx prisma db push && bash scripts/deploy.sh
# 5. Devolver los uploads (quedan en disco, ignorados por git) y comprobar
tar xzf ~/uploads-versionados-C185.tgz && git status --short           # vacío
git describe --tags                                                     # v1.0.0-rc.19
# 6. Diagnóstico de los zombis (solo lee). Pasarle a Claude el archivo
psql "$DB" -f docs/plan/scripts/diagnostico-c187.sql > ~/diagnostico-c187.txt 2>&1
```

**Limpieza de los zombis, desde el panel y sin SQL** (después del deploy):
1. Productos → **Archivados** → la casilla de arriba → **A la papelera**.
2. **Papelera → Vaciar la papelera.** Lo que tiene ventas queda eliminado y oculto; lo que no, se borra.
3. Comprobar: "Archivados" dice 0, y la papelera dice "Eliminados que se conservan por sus ventas (N)".
4. Si quieres conservar uno archivado que estaba destacado y lo activas, vuelve destacado. Quítale la estrella en la lista.

**Pruebas** (unos 10 minutos):
1. **Teléfono:** Productos muestra enteras las pestañas Catálogo, SADES y Papelera, y "Todos" ya no trae los archivados.
2. **Mañana, después del cron de las 9:45:** lo eliminado no volvió.
3. **Sin sesión**, `https://electroshopve.com/api/categories`: Gift Cards y Recargas igual a sus publicados (6), Misceláneos 1 y Consolas 0.
4. **"Por revisar":** dice "Sin marca 4" y "Sin peso o medidas 1". Ponle la marca a uno y baja. El aviso del Dashboard lleva al filtro.
5. **La vista se recuerda:** filtra "Activos", busca algo, edita un producto y guarda: vuelves a la misma vista.
6. **Deshacer y la estrella:** cambia el estado de un producto y toca "Deshacer". Pon la estrella de Destacado en uno y quítala.

**Vuelta atrás:** `git reset --hard e3479bc && npm install && bash scripts/deploy.sh --sin-pull`.
- La columna se queda y no molesta.
- Lo eliminado reaparece en la papelera del código viejo (tiene `deletedAt`) y el cron viejo lo volvería a archivar. No se pierde nada.
- Los uploads están en `~/uploads-versionados-C185.tgz` y la base en `~/respaldo-antes-rc19.dump`.

**Lo decide Andrés:** `/categorias` muestra 8 de 15 categorías con "0 productos". C-187 propone esconderlas y no lo aplicó, porque es un dato visible de la tienda.


## 28/10 · C-184 (de rc.17 a `v1.0.0-rc.18`)
Subido el 28/10 con Claude conectado y la aprobación de Luis para este deploy (`estado/C-184.md`). La tienda no se cortó.
- **C-184 · El descuento del convenio y la mano de obra, a la vista:**
  - En las cotizaciones del convenio CCIET que arma Numen, los equipos y la mano de obra van en tablas separadas.
  - Cada equipo lleva su precio de lista tachado, y en los totales va el descuento en verde.
  - Igual en la página, la hoja impresa y el PDF.
- **Pasos que se dieron:**
  1. Respaldo `~/respaldo-antes-c184.dump` (1,1 MB, 72 tablas con datos).
  2. `git pull --ff-only` y `bash scripts/deploy.sh --sin-pull`: se detuvo y mostró el SQL, igual al del bloque.
  3. El SQL, a mano y en una transacción (`psql -v ON_ERROR_STOP=1 -1`).
  4. `bash scripts/deploy.sh --sin-pull` otra vez: compiló en `.next-b` y cambió.
- **SQL aplicado:**
  ```sql
  ALTER TABLE "quotes" ADD COLUMN "discountLabel" TEXT;
  ALTER TABLE "quote_items" ADD COLUMN "kind" TEXT, ADD COLUMN "listPriceUSD" DECIMAL(65,30);
  ```
- **Comprobado en producción:**
  - `v1.0.0-rc.18`, escuchando en `127.0.0.1:3000`.
  - Inicio, `/cotizacion` y `/productos` con `200`.
  - Dos cotizaciones de producción, una enviada y una aprobada, abren con `200` y su PDF da `200 application/pdf`. Se ven como antes, porque no traen precio de lista ni mano de obra.
  - La entrada de Numen sin clave da `401`.
  - Las columnas nuevas existen, y en las líneas que ya había están vacías.
  - En el registro de errores, solo el ruido conocido de los bots.
- **Vuelta atrás:** `git reset --hard v1.0.0-rc.17 && npm install && bash scripts/deploy.sh --sin-pull`. Las columnas nuevas no molestan al código anterior y no se quitan.
- **Después:** el mismo 28/10 se instaló Numen 0.3.5, que manda los campos nuevos.

## 18/10 · C-183 (de rc.16 a `v1.0.0-rc.17`)
Subido el 18/10 con Claude conectado y la aprobación de Luis para este deploy (`estado/C-183.md`). La tienda no se cortó.
- **C-183 · Las condiciones y las formas de pago, a lo ancho:**
  - Los totales quedan pegados a las partidas.
  - Las condiciones (dos columnas desde tres) y las formas de pago (una por línea) van debajo, a lo ancho.
  - Igual en la página, la hoja impresa y el PDF.
- **Pasos:** `git pull --ff-only` y `bash scripts/deploy.sh --sin-pull`: compiló 185 de 185 en `.next-a` y cambió.
- **Comprobado en producción:**
  - `v1.0.0-rc.17`, escuchando en `127.0.0.1:3000`.
  - Inicio y `/cotizacion` con `200`.
  - La cotización de producción (PRES-2026-0001) con las secciones nuevas. Su PDF da `200 application/pdf`, en una hoja, con los totales al lado de las partidas y las formas de pago una por línea.
  - En el registro de errores, solo el ruido conocido de los bots.
- **SQL:** ninguno. Sin variables ni crons.
- **Vuelta atrás:** `git reset --hard v1.0.0-rc.16 && npm install && bash scripts/deploy.sh --sin-pull`.

## 18/10 · C-182 (de rc.15 a `v1.0.0-rc.16`)
Subido el 18/10 con Claude conectado y la aprobación de Luis para este deploy (`estado/C-182.md`). La tienda no se cortó.
- **C-182 · El presupuesto con el estilo de la referencia, en blanco y negro y en PDF:**
  - El documento con la maqueta A que eligió Luis.
  - "Lo que no incluye" y el anexo técnico en el editor.
  - El botón "En blanco y negro".
  - "Descargar PDF" en el enlace del cliente (`/api/cotizaciones/<token>/pdf`), y el PDF para Numen (`/api/numen/cotizaciones/<id>/pdf`).
- **Pasos que se dieron:**
  1. Respaldo `~/respaldo-antes-c182.dump` (1,1 MB, 72 tablas).
  2. `git pull --ff-only` y `bash scripts/deploy.sh --sin-pull`: se detuvo y mostró el SQL, igual al del bloque.
  3. El SQL, a mano y en una transacción (`psql -v ON_ERROR_STOP=1 -1`): las 3 columnas quedaron como `text` y aceptan vacío.
  4. `bash scripts/deploy.sh --sin-pull` otra vez: compiló 185 de 185 en `.next-b` y cambió.
- **SQL aplicado:**
  ```sql
  ALTER TABLE "quotes" ADD COLUMN "annex" TEXT, ADD COLUMN "annexTitle" TEXT, ADD COLUMN "notice" TEXT;
  ```
- **Comprobado en producción:**
  - `v1.0.0-rc.16`, escuchando en `127.0.0.1:3000`.
  - Inicio, `/cotizacion` y los ajustes públicos con `200`.
  - El PDF con un token que no existe da `404`, y el de Numen sin clave, `503` (todavía no hay clave).
  - **La cotización de producción** (aprobada, del panel) abre con "Descargar PDF" y "En blanco y negro". Su PDF da `200 application/pdf`, una hoja, en color y en blanco y negro, con el sello dibujado, la aprobación y las formas de pago.
  - En el registro de errores, solo el ruido conocido de los bots.
- **Vuelta atrás:** `git reset --hard v1.0.0-rc.15 && npm install && bash scripts/deploy.sh --sin-pull`. Las columnas nuevas no molestan al código anterior y no se quitan.
- **Falta:** las pruebas del equipo (`SIGUIENTE.md` §2) y, del lado de Numen, mandar los campos nuevos y el PDF por watencion.

## 17/10 · C-181 (de rc.14 a `v1.0.0-rc.15`)
Subido el 17/10 con Claude conectado, con la aprobación de Luis para este deploy (`estado/C-181.md`). La tienda no se cortó.
- **C-181 · Cotizaciones desde Numen y la vista del cliente:**
  - La entrada de servidor a servidor para Numen (`/api/numen/cotizaciones`), que sin `NUMEN_API_KEY` responde 503.
  - Cuándo el cliente abre su cotización (no cuentan la vista previa de WhatsApp ni el equipo), visible en el detalle del panel.
  - Enviar, aprobar, cerrar y reabrir pasaron a `lib/cotizaciones/acciones.ts`.
- **Pasos que se dieron:**
  1. Respaldo `~/respaldo-antes-c181.dump` (1,1 MB).
  2. `git pull --ff-only` y `bash scripts/deploy.sh --sin-pull`: se detuvo y mostró el SQL, igual al del bloque.
  3. `npx prisma db push` pidió `--accept-data-loss` por el índice único: es un aviso genérico, y la columna es nueva y está toda en NULL. En vez de esa opción se aplicó **el mismo SQL a mano, en una transacción**, con `psql -v ON_ERROR_STOP=1`.
  4. `bash scripts/deploy.sh --sin-pull` otra vez: compiló en `.next-a` y cambió.
- **SQL aplicado:**
  ```sql
  ALTER TABLE "quotes" ADD COLUMN "externalRef" TEXT,
  ADD COLUMN "lastViewedAt" TIMESTAMP(3),
  ADD COLUMN "viewCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "viewedAt" TIMESTAMP(3);
  CREATE UNIQUE INDEX "quotes_externalRef_key" ON "quotes"("externalRef");
  ```
- **Comprobado en producción:**
  - `v1.0.0-rc.15`, escuchando en `127.0.0.1:3000`.
  - Inicio, productos, `/cotizacion`, los ajustes públicos y `/llms.txt` con `200`.
  - `POST /api/numen/cotizaciones` da `503` (todavía sin clave). La vista con un token que no existe da `404`. `/admin` sin sesión manda al login.
  - La única cotización de producción quedó igual (sin referencia y con 0 vistas). En el registro de errores, solo el ruido conocido de los bots.
- **Vuelta atrás:** `git reset --hard v1.0.0-rc.14 && npm install && bash scripts/deploy.sh --sin-pull`. Las columnas nuevas no molestan al código anterior y no se quitan.
- **Falta:**
  - La clave de Numen, cuando Numen esté instalado y con la confirmación de Andrés (`SIGUIENTE.md` §2).
  - Las pruebas del equipo en el panel y el teléfono (`SIGUIENTE.md` §2).

## 16/10 · C-178, ajuste (de rc.13 a `v1.0.0-rc.14`)
Subido el 16/10 con Claude conectado, después de que la portada se probó en WhatsApp (`estado/C-178.md`, "Ajuste del 16/10").
- La portada dice "Todo lo encuentras con nosotros." (lema en cian) y "Envíos a toda Venezuela."; las fotos del mosaico entran en la versión de la portada, el catálogo y las categorías.
- **Comprobado en producción:** `v1.0.0-rc.14`; la portada con la dirección nueva (`v=ec8d495830`, antes `ae2ec2b2e0`), `200` image/jpeg de 97 KB, con los 4 destacados y el lema; catálogo, categoría y producto con su imagen.
- **SQL:** ninguno. **Vuelta atrás:** `git reset --hard v1.0.0-rc.13 && npm install && bash scripts/deploy.sh --sin-pull`.

## 16/10 · C-178 (de rc.12 a `v1.0.0-rc.13`)
Subido el 16/10 con Claude conectado (`estado/C-178.md`). La tienda no se cortó.
- **C-178 · Imágenes para compartir:** cada enlace de la tienda lleva su imagen de 1200 × 630 (`/og/<tipo>/<clave>`). Productos en claro, con foto, condición y precio en USD; portada, categorías y páginas en oscuro. Configuración → SEO muestra la imagen generada.
- **Pasos:** `git pull --ff-only` y `bash scripts/deploy.sh`. Instaló dependencias (en `package-lock.json` solo cambió la versión), compiló 185 de 185 en `.next-a` y cambió.
- **Comprobado en producción:**
  - `v1.0.0-rc.13`, sin errores en el registro.
  - Inicio, Assassin's Creed (oferta), Steam (sin "(SALDO)", con "Desde"), la categoría Gift Cards, contacto y servicios, pedidos como los lectores de Facebook y WhatsApp: cada una con su `og:image` de ancho 1200, `200` image/jpeg de 35 a 100 KB y caché de un año.
  - Contacto con su propio título.
- **SQL:** ninguno. Sin crons ni variables.
- **Vuelta atrás:** `git reset --hard v1.0.0-rc.12 && npm install && bash scripts/deploy.sh --sin-pull`.
- **Pruebas de Andrés por confirmar:** en `SIGUIENTE.md` §2.

## 16/10 · C-177 (de rc.11 a `v1.0.0-rc.12`)
Subido el 16/10 con Claude conectado (`estado/C-177.md`). La tienda no se cortó.
- **C-177 · Dependencias seguras:** Next 16.3.8, sharp 0.35.5 y nodemailer 10.0.13. Fuera `@auth/prisma-adapter`. La tienda escucha solo en `127.0.0.1:3000` y nginx apunta ahí. `npm audit` pasa de 11 fallas (3 críticas) a 3 altas de Prisma 6 (solo su línea de comandos).
- **Pasos que se dieron:**
  1. nginx: `proxy_pass http://localhost:3000;` → `proxy_pass http://127.0.0.1:3000;` (`sudo sed -i … /etc/nginx/sites-available/electroshopve`, `nginx -t` y `reload`).
  2. Antes: `v1.0.0-rc.11`, sin archivos modificados.
  3. Respaldo `~/respaldo-antes-rc12.dump` (72 tablas).
  4. `git pull --ff-only` y `bash scripts/deploy.sh`: instaló dependencias, compiló 185 de 185 en `.next-b` y cambió.
- **Comprobado:** `v1.0.0-rc.12`; `ss -tln` muestra `127.0.0.1:3000` y el puerto no responde desde afuera; 10 páginas con `200`, el tiempo real, las fotos en WebP y `/admin` sin sesión manda al login; ninguna línea nueva en el registro de errores.
- **SQL:** ninguno. Sin crons ni variables.
- **Vuelta atrás:** `git reset --hard v1.0.0-rc.11 && npm install && bash scripts/deploy.sh --sin-pull`. nginx en `127.0.0.1` sirve igual a la versión anterior.
- **Pruebas de Andrés por confirmar:** en `SIGUIENTE.md` §2.


## 16/10 · Mantenimiento del servidor (C-176, sin código)
Hecho el 16/10 con Claude conectado al servidor y los pasos con `sudo` corridos a mano (`estado/C-176.md`). La tienda estuvo caída unos 10 segundos (el reinicio).
- Respaldo antes de empezar: `~/respaldo-antes-mantenimiento-16-10.dump` (72 tablas, se lee con `pg_restore --list`). Se borró después del deploy de rc.12, que dejó el suyo.
- Sistema al día (43 paquetes; los 3 que faltan los libera Ubuntu de a poco), **Node 20 → 24 LTS** (probado antes con la compilación de producción en un puerto aparte) y reinicio al kernel nuevo.
- fail2ban en SSH, SSH sin `root`, nginx con HTTP/2 y sin versión, registros del sistema con tope de 500 MB (de 3,6 GB a 462 MB) y rotación de los registros de PM2.
- Limpieza aprobada: 17 volcados viejos, 2 paquetes de fotos, el de firmas y la carpeta `.next` vieja (809 MB, sin uso). Quedan `respaldo-antes-rc7.dump`, `archivos-30-09.tgz` y el de hoy.
- **Comprobado después:** kernel nuevo, tienda en Node 24 sirviendo `.next-a`, 11 páginas con `200`, tiempo real, fotos optimizadas, `www` con `308`, HTTP/2, los servicios y los 6 crons.
- **Vuelta atrás de nginx:** `sudo cp /etc/nginx/electroshopve.bak-16-10 /etc/nginx/sites-available/electroshopve && sudo cp /etc/nginx/nginx.conf.bak-16-10 /etc/nginx/nginx.conf && sudo nginx -t && sudo systemctl reload nginx`.

## 16/10 · C-171, C-170, C-175 y C-172 (de rc.6 a `v1.0.0-rc.11`)
Subido por Andrés entre el 03 y el 16/10. Comprobado en el servidor el 16/10: `git describe --tags` dice `v1.0.0-rc.11` (`f47bb08`), sin archivos modificados. **Pruebas de Andrés sin confirmar** (en `SIGUIENTE.md` §2).

- **C-172 · Destacados que rotan** (`estado/C-172.md`): en el inicio, el destacado grande cambia cada día y, en la computadora, rota con el siguiente de la columna cada 7 segundos (una vuelta y se detiene; flechas, contador y pausa arriba a la derecha de la tarjeta). En el teléfono no gira. Sin cambio de base.
- **C-175 · Todos los correos rediseñados, con el logo largo** (`estado/C-175.md`): los 30 correos de la tienda llevan arriba el logo largo del encabezado de la tienda, el mismo título, el mismo botón, las mismas cajas y el mismo pie con redes y contacto. Sin cambio de base.
- **C-170 · Dos administradores sin pisarse, en el resto del panel** (`estado/C-170.md`): Promotores, Categorías, Ofertas y cupones, Cotizaciones y Campañas combinan los cambios, muestran quién más lo tiene abierto y preguntan antes de borrar lo que otra persona edita. Sin cambio de base.
- **C-171 · Dashboard a tu gusto** (`estado/C-171.md`), desde rc.7: editar, quitar, agregar, ordenar y cambiar el tamaño de las tarjetas; un diseño por administrador. Una tabla nueva (con rc.7).
- **Verificado entonces:** `tsc`, `npm run lint` (0 errores), `npm run build`, `check:modulos`, prueba de humo 59 de 59, 35 comprobaciones del Dashboard, 53 de C-170, 273 sobre 22 correos, 52 de la vista previa del panel y 31 de los Destacados. **No probado:** arrastrar con el dedo en un teléfono real, Chrome y Safari, los correos recibidos en Gmail, Outlook y el iPhone, y Lighthouse del inicio después de C-172.
- **SQL:** ninguno desde rc.7. Sin crons ni variables nuevas.
- **Vuelta atrás:** `git reset --hard v1.0.0-rc.10 && npm install && bash scripts/deploy.sh --sin-pull` (solo C-172).

## 03/10 · C-168, C-169, C-174 y C-173 (de rc.3 a `v1.0.0-rc.6`)
Subido por Andrés entre el 02 y el 03/10 (comprobado desde fuera el 03/10: responden `/api/analytics/presencia` y las rutas de la papelera). **Pruebas de Andrés sin confirmar** (las de abajo).

- **C-173 · Reportes en vivo** (`estado/C-173.md`): arriba de Reportes, **cuántas personas están conectadas a la tienda ahora, con cuenta y sin cuenta**, qué miran, de dónde llegaron, desde qué equipo y quién es cada una ("Carlos R.", "Visitante A3F"; nunca IP ni correo). Se actualiza cada 5 s; "Cobrado hoy" y las cifras del reporte se ponen al día solas con cada orden o pago. Sin cambio de base ni de cron.
- **C-174 · Marquesina del equipo** (`estado/C-174.md`): una franja bajo la barra de arriba, en todas las pantallas del panel, dice **quién del equipo está conectado y en qué sector**: "Luis está en Productos, editando «Teclado Redragon K552»". Corre sola si el texto no cabe y se detiene al pasar el ratón o al tocarla. Sin cambio de base ni de cron.
- **C-169 · Productos sin pérdidas** (`estado/C-169.md`), el caso de los 20 minutos perdidos: **"Eliminar" manda a la papelera** (pestaña nueva en Productos; 30 días; "Deshacer" al instante; solo el dueño borra para siempre antes), el editor **avisa en vivo** si otro administrador lo está editando, lo cambió o lo movió a la papelera, **combina solo** lo que cada uno cambió (pregunta solo por lo que los dos tocaron), guarda un **borrador en el navegador** y deja **historial** de quién cambió qué. Tres columnas nuevas en productos. **Un cron nuevo** (papelera).
- **C-168 · Versiones por módulo** (`estado/C-168.md`): cada módulo del panel (Productos, ElectroStudio, Cursos, Configuración…) tiene su versión, que se ve en la barra de arriba, y el pie del menú dice la del sistema. Página nueva **Administración → Versiones** con qué cambió en cada módulo. Si alguien tiene el panel abierto cuando subes una versión, le sale "El panel se actualizó" con el botón para recargar; y cada administrador ve una vez "Qué hay de nuevo".
- **C-167 · Promotores** (`estado/C-167.md`): cada promotor tiene un **código** que el cliente escribe en el carrito (descuento para el cliente; la compra cuenta para el promotor aunque el cliente ya tuviera cuenta). La comisión es sobre los **productos sin IVA ni envío**, en **Puntos ES**, y se **acredita sola 7 días después de la entrega**; quedan para tu revisión las que parecen autocompra, pasan de $50 o superan la ganancia de la venta. **Solicitud para ser promotor** desde la cuenta del cliente, con aprobación de un clic. La página del promotor ya no promete dinero, ni comisión por recargas, registros o cursos.
- **C-166 · Content-Security-Policy en modo "solo avisa"** (`estado/C-166.md`): no bloquea nada; los avisos se ven en Reportes → Seguridad.
- **Verificado (lote rc.4):** `tsc`, `npm run lint` (0 errores), `npm run build`, **prueba de humo 59 de 59**, C-168 con 20 comprobaciones y C-169 con 79 (dos administradores y un cliente contra un build de producción). Antes, en C-166 y C-167: `tsc`, `npm run lint` y `npm run build` sin avisos; C-167 con **80 comprobaciones con compras reales** y C-166 con un barrido de 65 pantallas; la prueba de humo, **59 de 59**. **No probado:** el correo de "Ya eres promotor" (simulado), el cron en el servidor, Chrome y Safari, y tráfico real de la política de contenido.
- **SQL total que va a mostrar `deploy.sh`** desde rc.3 (solo esto; puede salir en otro orden y en varias líneas). Nada borra ni cambia lo que ya existe:
  - `ALTER TABLE "users" ADD COLUMN "panelVersionVista" TEXT` (C-168).
  - `ALTER TABLE "products" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "deletedById" TEXT, ADD COLUMN "statusAntesDePapelera" "ProductStatus"` y `CREATE INDEX "products_deletedAt_idx"` (C-169).
  - **Lo de abajo ya lo aplicó rc.3**; solo saldría si la base estuviera en rc.1 (en ese caso avísale a Claude antes de seguir):
  - `CREATE TABLE "csp_violations"` con sus dos índices (C-166).
  - `CREATE TABLE "influencer_applications"` con sus dos índices y una llave a `users`.
  - `ALTER TABLE "orders" ADD COLUMN "referralInfluencerId" TEXT`
  - `ALTER TABLE "promotions" ADD COLUMN "influencerId" TEXT`, con un índice único y una llave a `influencers`.
  - `ALTER TABLE "influencers" ADD COLUMN "customerDiscountPercent" INTEGER NOT NULL DEFAULT 5`
  - `ALTER TABLE "referral_conversions" ADD COLUMN "baseAmount" DECIMAL(65,30), ADD COLUMN "heldReason" TEXT, ADD COLUMN "source" TEXT`

#### Pasos (en el servidor, `/var/www/electroshopve`)
1. **Qué hay ahora:** `git describe --tags` debe decir `v1.0.0-rc.3`. Si dice otra cosa, avisar a Claude.
2. **Respaldo antes de subir:** Admin → Configuración → **Respaldos** → "Respaldar ahora" y esperar las dos filas "Hecho". Si prefieres a mano:
   `DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-rc6.dump`
3. **Subir:** `git pull --ff-only` y `bash scripts/deploy.sh`. El guion para y muestra el SQL de arriba. Si coincide: `npx prisma db push` y `bash scripts/deploy.sh` otra vez. Si aparece un `DROP` o algo distinto, no seguir y avisar a Claude.
4. **Comprobar:** `git describe --tags --abbrev=0` debe decir `v1.0.0-rc.6` (y el pie del menú del panel, "Versión 1.0.0-rc.6"), y
   `curl -sI https://electroshopve.com/ | grep -ci content-security-policy-report-only` debe dar `1`.
5. **El cron de promotores** (una vez al día). **Si ya lo pusiste al subir rc.3, sáltate este paso** (`crontab -l` lo muestra):
   `cp /var/www/electroshopve/docs/plan/scripts/cron-promotores.sh ~/cron-promotores.sh && chmod +x ~/cron-promotores.sh && ~/cron-promotores.sh`
   Debe responder algo como `{"acreditadas":0,"rechazadas":0,"revisadas":0}`. Luego `crontab -e` y agregar:
   `30 9 * * * /home/luami/cron-promotores.sh >> /home/luami/cron-promotores.log 2>&1`
6. **El cron de la papelera** (una vez al día; borra lo que lleva más de 30 días en la papelera de productos):
   `cp /var/www/electroshopve/docs/plan/scripts/cron-papelera.sh ~/cron-papelera.sh && chmod +x ~/cron-papelera.sh && ~/cron-papelera.sh`
   Debe responder `{"revisados":0,"borrados":0,"archivados":0}`. Luego `crontab -e` y agregar:
   `45 9 * * * /home/luami/cron-papelera.sh >> /home/luami/cron-papelera.log 2>&1`

#### Pruebas después de subir (unos 20 minutos)
1. **Promotores que ya tengas** (Admin → Marketing → Promotores): cada uno muestra "gana X % · su código descuenta 5 %". Con el lápiz se cambia la comisión y el descuento. Las comisiones pendientes de antes salen **"por revisar"** (se calcularon sobre el total): apruébalas o recházalas a mano.
2. **Solicitud:** con una cuenta de cliente (correo verificado), menú **Promotores** → "Pide entrar al programa" → enviar. En el panel aparece "Solicitudes para ser promotor" → **Revisar** → Aprobar. El cliente recibe el aviso con su código y un correo.
3. **Compra con el código:** con **otra** cuenta, poner un producto físico nuevo en el carrito, escribir el código en "¿Tienes un cupón?": baja el precio. Pagar. En Marketing → Promotores → el ojo: la comisión aparece "Por acreditar", con la base (productos sin IVA) y "Se acredita sola 7 días después de la entrega".
4. **El promotor con su propio código:** en su carrito, su código responde "Este es tu código de promotor…" y no descuenta.
5. **Página del promotor** (teléfono y computadora): su código con "Copiar código", su enlace, "Tus últimas ventas" con el estado de cada una, y ningún texto que diga dinero, recargas o beneficios por nivel.
6. **Política de contenido (C-166):** navegar la tienda y el panel unos minutos; todo debe verse igual que antes. Reportes → Seguridad → abajo, "Política de contenido (CSP)": lo esperado es "Sin avisos". Dejarla una semana; si sigue limpia, se pasa a bloquear (C-166b).
7. **Versiones (C-168):** Administración → **Versiones**: arriba dice `1.0.0-rc.4`, la etiqueta de git, el commit y la hora del build; abajo, los 16 módulos. En cada pantalla del panel, la barra de arriba muestra el módulo y su versión ("Productos 1.0.0"). La primera vez que entra cada administrador sale "Qué hay de nuevo" con **Entendido**.
8. **Papelera y trabajo en equipo (C-169)** — con dos cuentas de administrador (tú y Luis), cada uno en su navegador:
   a. Tú abres un producto y cambias el nombre **sin guardar**. Luis, en Productos, ve "Andrés lo edita" junto al producto, lo manda a la papelera y le pregunta "Lo están editando ahora… ¿moverlo igual?". En tu pantalla sale **al instante** la franja roja "Luis movió este producto a la papelera", con **lo que escribiste intacto**. "Restaurar y seguir editando" lo devuelve y puedes guardar.
   b. Recarga la página en medio de una edición: sale "Tienes cambios sin guardar… Recuperar".
   c. Tú cambias el precio y Luis el stock del mismo producto: al guardar tú, **no pregunta nada** y quedan los dos cambios.
   d. Los dos cambian el nombre: sale el cuadro con las dos versiones para elegir.
   e. Productos → **Papelera**: el producto con quién lo movió y cuándo se borra solo. "Deshacer" a los pocos segundos de mandar algo a la papelera. Luis (Administrador) ve "Restaurar" pero **no** "Borrar para siempre" (solo tú).
   f. Al final de un producto: **Historial** con quién cambió qué.
9. **Marquesina del equipo (C-174)** — con dos cuentas de administrador abiertas a la vez: cada una ve, debajo de la barra de arriba, "<el otro> está en <sector>"; al abrir un producto en edición, "…, editando «nombre del producto»". Al cambiar de pantalla, cambia el sector. Con la otra pestaña cerrada (o la ventana en segundo plano) desaparece en un minuto; si no hay nadie más, la franja no existe. En el teléfono, con un nombre largo, el texto corre; tocarla lo detiene. Un cliente no la ve ni la recibe.
10. **Reportes en vivo (C-173)**: abre la tienda en el teléfono (sin iniciar sesión) y en la computadora (con una cuenta de cliente), y en otro navegador Admin → **Reportes**: arriba, "En vivo" debe mostrar **2 conectados, 1 con cuenta y 1 sin cuenta**, lo que cada uno está mirando y de dónde llegó. Agrega algo al carrito: "con productos en el carrito" sube. Cierra la pestaña de la tienda: baja en segundos. Con una compra o un pago nuevo, "Cobrado hoy" cambia solo. (Tú, como administrador navegando la tienda, **no** cuentas como visitante.)

**Vuelta atrás:** `git reset --hard v1.0.0-rc.3 && npm install && bash scripts/deploy.sh --sin-pull`. Las tablas y columnas nuevas no molestan al código anterior (no se quitan). Antes, quitar la línea de `cron-papelera.sh` de `crontab -e` (la de promotores se queda: rc.3 también la usa). Lo que esté en la papelera queda como producto archivado (no se ve en la tienda) y se puede reactivar desde la base. Los cupones de promotor que ya se crearon quedan como cupones normales: pausarlos en Ofertas si no se quieren.

## 02/10 · C-165, C-164 y C-159/C-160 (`2480457`, v1.0.0-rc.1)
Comprobado desde fuera el 02/10: sin `X-Powered-By` y `POST /api/cron/respaldos` responde 401. El servidor estaba en `d453809` antes de subir C-165. **Cambio de base: dos tablas nuevas** (C-165).
- **C-165 · Respaldos automáticos a Google Drive** (`estado/C-165.md`): Configuración → Respaldos, cifrado con clave pública (la privada se muestra una vez), Drive con permiso `drive.file`, verificación por MD5, retención, avisos y restauración con guion. Cron `5 * * * * ~/cron-respaldos.sh` (`docs/plan/scripts/cron-respaldos.sh`). Sin `X-Powered-By`. `CHANGELOG.md` y primera etiqueta.
  ```sql
  CREATE TABLE "backup_settings" (
      "id" TEXT NOT NULL DEFAULT 'default', "enabled" BOOLEAN NOT NULL DEFAULT false, "hour" INTEGER NOT NULL DEFAULT 3,
      "retentionDays" INTEGER NOT NULL DEFAULT 14, "includeFiles" BOOLEAN NOT NULL DEFAULT true, "publicKeyPem" TEXT, "keyFingerprint" TEXT,
      "keyCreatedAt" TIMESTAMP(3), "driveClientId" TEXT, "driveClientSecret" TEXT, "driveRefreshToken" TEXT, "driveEmail" TEXT,
      "driveFolderId" TEXT, "driveConnectedAt" TIMESTAMP(3), "driveError" TEXT, "updatedAt" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "backup_settings_pkey" PRIMARY KEY ("id"));
  CREATE TABLE "backup_runs" (
      "id" TEXT NOT NULL, "kind" TEXT NOT NULL, "trigger" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'RUNNING',
      "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "finishedAt" TIMESTAMP(3), "fileName" TEXT, "sizeBytes" BIGINT, "md5" TEXT,
      "driveFileId" TEXT, "items" INTEGER, "error" TEXT, "verifiedAt" TIMESTAMP(3), "verifiedOk" BOOLEAN, "deletedAt" TIMESTAMP(3),
      CONSTRAINT "backup_runs_pkey" PRIMARY KEY ("id"));
  CREATE INDEX "backup_runs_kind_startedAt_idx" ON "backup_runs"("kind", "startedAt");
  CREATE INDEX "backup_runs_status_idx" ON "backup_runs"("status");
  ```
- **C-164 · Los últimos menores de código** (`estado/C-164.md`): `balance/add` borrado, `seed.ts` sin contraseña por defecto, valoraciones con coma, `RechargeModalV2` sin `fetch`. Sin cambio de base.
- **C-159 y C-160** (`estado/C-159.md`, `estado/C-160.md`; ya estaban desde `2ccba36`, visto el 02/10 por `/terminos` "Versión 4"): cotizaciones con retención del IVA, correo y Mis cotizaciones, y los menores. C-159 trajo tres columnas en `quotes`:
  ```sql
  ALTER TABLE "quotes" ADD COLUMN "emailedAt" TIMESTAMP(3), ADD COLUMN "emailedTo" TEXT, ADD COLUMN "ivaRetentionPercent" INTEGER NOT NULL DEFAULT 0;
  ```
- Andrés confirmó el 02/10 ("sí a todo"): Google conectado, el primer respaldo bueno con sus dos archivos en Drive, el cron y la clave guardada. Sin confirmar: la restauración de prueba, el redondeo de C-96 y las pruebas de `SIGUIENTE.md`.

## 01/10 (noche) · C-157 y C-158 (`ba6055c`)
Comprobado desde fuera el 01/10: `POST /api/cron/resenas` responde 401 (la ruta existe y pide la clave) y `/productos?search=audifonos` ya encuentra los productos. **Cambio de base: una columna** (`orders.reviewRequestedAt`).
- **C-157 · Pedir la reseña por correo** (`estado/C-157.md`): un cron diario manda un correo por cliente, 5 días después de la entrega (2 si es solo digital), con hasta tres productos que no ha reseñado. Interruptor en Mi perfil → Notificaciones → "Tus reseñas".
  ```sql
  ALTER TABLE "orders" ADD COLUMN "reviewRequestedAt" TIMESTAMP(3);
  ```
  Pasos que llevaba: `docs/plan/scripts/marcar-resenas-c157.sql` (marcar las órdenes ya entregadas, antes del cron) y `~/cron-resenas.sh` copiado de `cron-favoritos.sh` con `0 15 * * *` en `crontab`.
- **C-158 · Buscador sin acentos** (`estado/C-158.md`): "audifonos" encuentra "Audífonos", plurales y errores de tecleo con aviso. Sin cambio de base.
- Sin confirmar con Andrés: que el SQL de marcado se corrió **antes** del cron, que la línea del cron está puesta (`crontab -l`) y las pruebas de `SIGUIENTE.md`.

## 01/10 (noche) · C-162 y C-163 (`71703ab`)
Sin cambio de base. Comprobado desde fuera el 01/10: `/categorias` ya muestra "Gift Cards y Recargas", "Videojuegos" y "Celulares y Tablets", o sea que el guion de C-163 también se corrió en el servidor.
- **C-162 · Tarjeta estrella del inicio y cinta ES sin corte** (`estado/C-162.md`).
- **C-163 · Guion para ordenar las categorías** (`estado/C-163.md`; `scripts/reorganizar-categorias.ts`, con `--aplicar --borrar-vacias`).
- Sin confirmar con Andrés: las pruebas visuales (la tarjeta estrella en la computadora y volver a subir las fotos de la tablet W&O, los audífonos Piston y GTA V) y el redondeo de C-96.

## 01/10 (noche) · C-161 y C-155 (`57840db`)
Sin cambio de base. Visto desde fuera: la tablet W&O tiene marca (campo de C-155) y la foto del Sonic Frontier está armada sin cinta (C-161).
- **C-161 · La foto de un producto usado, bien encuadrada** (`estado/C-161.md`).
- **C-155 · Buscar el producto en la web desde el asistente**, con Groq y el campo Marca (`estado/C-155.md`). Variable opcional `GROQ_API_KEY` en el `.env` del servidor.
- **C-156 · Orden de los documentos** (`estado/C-156.md`): no cambia la tienda.
- Sin confirmar con Andrés: si la búsqueda respondió bien desde el servidor y si se corrió el redondeo de C-96.

## 01/10 (noche) · C-153 y C-154 (`6aae5a6`)
Andrés los subió el mismo 01/10, antes de recibir el bloque que los juntaba con C-161 y C-155. Comprobado desde fuera: los ajustes públicos traen `packagingRules` y `freePackagingThresholdUSD`, y la ficha dice "Garantía … · Envío nacional".
- **C-153 · Embalaje según el paquete** (`estado/C-153.md`): 3 columnas nuevas. Apagado hasta que se encienda en Configuración → Envíos y retiro.
  ```sql
  ALTER TABLE "orders" ADD COLUMN "packagingPlan" TEXT;
  ALTER TABLE "company_settings" ADD COLUMN "freePackagingThresholdUSD" DECIMAL(65,30),
  ADD COLUMN "packagingRules" TEXT;
  ```
- **C-154 · Confianza antes de pagar** (`estado/C-154.md`): la garantía, el envío y el embalaje junto al botón de compra. Sin cambio de base.
- Las pruebas de las dos siguen en `SIGUIENTE.md` hasta que Andrés las confirme.

## 01/10 · Bloque C-149 a C-152 (`866afe5`)
Pedido de Andrés del 01/10: revisar todas las ramas y subir todo en un solo bloque. **Subido el 01/10** (comprobado desde fuera). Queda como registro de lo que entró y de sus pruebas.

**Cómo está todo (revisado el 01/10):**
- **Ramas:** las 154 ramas de trabajo están fusionadas en `main`, y `main` es igual a GitHub. La única sin fusionar es `chatgpt/product-fixes-main`, un borrador viejo de ChatGPT del 21/09 que Claude rehízo en C-95: no sube.
- **Producción antes del bloque: C-148b** (`3f2db8d`). Se ve desde fuera: tiene la hoja de impresión de los presupuestos, "IVA incluido" y los términos nuevos; no tiene `/llms.txt`.
- **Lo que sube:** 6 tareas, 71 archivos, **8 columnas nuevas** (todas aditivas). Sin dependencias nuevas ni variables de entorno nuevas.

| Tarea | Qué trae | Base |
|---|---|---|
| C-149 | Sitemap y `robots.txt` corregidos, `www` redirige, categorías con dirección y texto propios, datos estructurados, `/llms.txt`, feed para Meta, títulos propios | — |
| C-147 | "Datos de la factura" en el pago, facturación en el detalle de la orden, relación de ventas del mes | 7 columnas |
| C-150 | Menú del panel por secciones y Dashboard nuevo | — |
| C-146b | Precio sugerido desde el costo y margen real | — |
| C-147b | El embalaje con su nombre en los datos para facturar y en el recibo | — |
| C-151 | Los productos digitales no llevan IVA (interruptor apagado por defecto) | 1 columna |

**Verificado todo junto sobre `main`:** `tsc`, `npm run build` y la prueba de humo `scripts/e2e/humo.ts`: **59 de 59** (todas las páginas públicas, una compra mixta real, el panel con los dos roles y el teléfono). Cada tarea tiene además sus pruebas en su `estado/C-XX.md`.

### Pasos (en el servidor, `/var/www/electroshopve`)
1. **Qué hay ahora:** `git log -1 --oneline`. Debe empezar por `3f2db8d`. Si dice otra cosa, avisar a Claude antes de seguir.
2. **Respaldo:**
   `DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-bloque-01-10.dump`
3. **Código y primer intento:** `git pull --ff-only` y `bash scripts/deploy.sh`. El guion **para** y muestra el SQL. Tiene que ser exactamente esto (el orden puede variar):
   ```sql
   ALTER TABLE "profiles" ADD COLUMN "businessFiscalAddress" TEXT;
   ALTER TABLE "orders" ADD COLUMN "billingAddress" TEXT,
   ADD COLUMN "billingName" TEXT,
   ADD COLUMN "billingTaxId" TEXT,
   ADD COLUMN "billingType" TEXT,
   ADD COLUMN "invoiceNumber" TEXT,
   ADD COLUMN "invoicedAt" TIMESTAMP(3);
   ALTER TABLE "company_settings" ADD COLUMN "taxDigitalProducts" BOOLEAN NOT NULL DEFAULT false;
   ```
   - Solo `ADD COLUMN`. **Si aparece un `DROP`, un `ALTER ... TYPE` o una tabla que no está aquí: no seguir y avisar a Claude.**
   - Mientras tanto la tienda sigue igual, con la versión anterior.
4. **Aplicar y subir:** `npx prisma db push` y `bash scripts/deploy.sh` otra vez. Compila (unos minutos) y cambia a la versión nueva sin tumbar la tienda.
5. **Comprobar:** `git log -1 --oneline` muestra el último commit de `main`, y `curl -s -o /dev/null -w '%{http_code}\n' https://electroshopve.com/llms.txt` responde `200`.

### Pruebas después de subir (unos 15 minutos, en este orden)
**Desde el servidor:**
1. `curl -sI https://www.electroshopve.com/ | head -5` → `308` y `location: https://electroshopve.com/`. Si dice `200`, nginx no le pasa el dominio a la tienda: avisar a Claude (se arregla con un bloque `server` para `www` en nginx).

**En la tienda, con el teléfono:**
2. Un producto físico dice "IVA incluido"; uno digital, no.
3. Un carrito con uno de cada uno: "IVA incluido en los productos físicos".
4. En el pago aparece "Datos de la factura" a tu nombre y tu cédula. Hacer una compra barata.
5. Mis pedidos → "Detalle y recibo": dice "Factura a nombre de" y, si hubo envío, "Embalaje".
6. `https://electroshopve.com/sitemap.xml`: las categorías salen como `/categorias/accesorios-gaming`. `https://electroshopve.com/llms.txt` se lee.

**En el panel:**
7. El menú: "Dashboard" y seis secciones. En el teléfono cabe sin deslizar.
8. Dashboard: acciones rápidas arriba; "Ventas cobradas" de hoy incluye la compra de prueba; "Tu tienda: por completar" lista lo que falta.
9. Órdenes → la compra de prueba: bloque "Facturación", "Copiar datos para facturar" (pegarlo en un bloc de notas) y escribir un número en "N.º de la factura emitida". El cliente lo ve en su pedido.
10. Reportes → "Relación de ventas del mes" → Descargar: se abre en Excel, una fila por orden. Si las columnas salen todas juntas en una, avisar a Claude.
11. Productos → editar uno físico → "Precios": al escribir el costo aparece el precio sugerido.
12. Configuración → Precios → IVA: está el interruptor "Los productos digitales también llevan IVA", apagado.

### Si algo sale mal
`git reset --hard 3f2db8d && npm install && bash scripts/deploy.sh --sin-pull` vuelve a la versión de hoy. Las columnas nuevas no molestan al código anterior: no hay que quitarlas.

### Después de subir, sin prisa (sin código)
- Poner la **marca** a los productos físicos y subir la **imagen para compartir** (Configuración → SEO → Inicio, 1200 × 630). El Dashboard lo recuerda.
- **Google Search Console:** agregar el dominio y enviar el sitemap.
- **Para el contador:** las preguntas de `estado/C-151.md` (IVA de los digitales), `estado/C-147b.md` (embalaje) y `estado/C-120.md` §6.

## 01/10 · Menú del panel (C-150): cómo se agrupó
Hoy son 25 ítems en una lista. La propuesta no fusiona páginas ni cambia direcciones: las agrupa en secciones que se abren y se cierran, con la suma de sus avisos en el título.
| Sección | Lo que lleva |
|---|---|
| Inicio | Dashboard |
| Ventas | Órdenes, Cotizaciones, Transacciones, Garantías, Gift Cards |
| Catálogo | Productos, Categorías, Descuentos, Reseñas |
| Clientes | Clientes, Mensajes y Solicitudes |
| Marketing | Marketing y Contenido, ElectroStudio, Trabajos Realizados |
| Cursos | Cursos, Creadores |
| Administración | Reportes, Notificaciones, Documentos Legales, Métodos de Pago, Equipo, Configuración, Mi seguridad |
- Se abre sola la sección de la página en la que estás. En el teléfono, el menú cabe sin deslizar.
- **Por qué no meter todo dentro de Configuración:** Configuración, Métodos de Pago y Equipo son solo del dueño; Notificaciones y Documentos Legales también los usa el Administrador. Como sección del menú, cada quien ve lo suyo.

## 30/09 a 01/10 · Detalle por tarea (C-143 a C-151)

Orden real en que entraron a `main`: C-143 a C-148b (30/09 y 01/10) y, en el bloque del 01/10, C-149, C-147, C-150, C-146b, C-147b, C-151 y C-152.
- **C-151** (01/10, en producción, **una columna nueva**): los productos digitales no llevan IVA (`estado/C-151.md`). Decisión de Andrés del 01/10.
  - Interruptor en Configuración → Precios → IVA, **apagado por defecto**: no hay que tocar nada después del deploy.
  - SQL del deploy: `ALTER TABLE "company_settings" ADD COLUMN "taxDigitalProducts" BOOLEAN NOT NULL DEFAULT false;` (se suma al de C-147).
  - **Pruebas después del deploy (Andrés):** abrir un producto digital (no dice "IVA incluido") y uno físico (sí lo dice); un carrito con los dos dice "IVA incluido en los productos físicos".
  - **Para el contador:** las 4 preguntas del estado (la base es el art. 16 de la Ley del IVA, no que sean "de entretenimiento"; las recargas directas son el caso dudoso).
- **Pruebas de punta a punta:** el motor quedó en `scripts/e2e/lib.ts` (usuarios y sesiones de prueba, Firefox sin ventana) y la prueba de humo de todo junto, en `scripts/e2e/humo.ts`. Los guiones de cada tarea se escriben en `scripts/e2e/_tNNN.ts`, se corren con `npx tsx` y se borran: la carpeta temporal se vacía con cada desconexión.
- **C-147b** (01/10, en producción, sin cambio de base): cómo se factura el embalaje (`estado/C-147b.md`). Va en la misma factura, como renglón aparte y con IVA; el flete con cobro a destino lo factura ZOOM o MRW. "Copiar datos para facturar" y el recibo ya lo nombran "Embalaje" o "Delivery en Guanare", y la relación de ventas trae su columna. **Para el contador:** las 4 preguntas del estado.
- **C-146b** (01/10, en producción, **sin cambio de base**): precio sugerido desde el costo y margen real (`estado/C-146b.md`).
  - **Pruebas después del deploy (Andrés):**
    1. Productos → editar uno físico → paso "Precios": escribir el costo. Aparece "Precio sugerido" (costo + 30 % + IVA 16 %). "Usar este precio" lo pone en el precio; el margen queda en 30 %.
    2. Subir el precio a mano por encima: aparece el aviso del 30 % (solo lo ves tú).
    3. Editar un producto digital → "Montos y precios": cada monto dice su margen ya sin el IVA. Los que salgan en rojo se venden con pérdida si el IVA se paga.
  - **Resuelto el 01/10 (C-151):** los productos digitales no llevan IVA; su margen se calcula sin IVA.
- **C-150** (01/10, en producción, **sin cambio de base**): menú del panel por secciones y Dashboard de trabajo (`estado/C-150.md`). Aprobado por Andrés el 01/10 ("deja Dashboard como Dashboard").
  - **Pruebas después del deploy (Andrés):**
    1. En el teléfono, abrir el menú del panel: Dashboard y seis secciones, sin deslizar. Tocar "Ventas": se abren sus cinco páginas.
    2. Entrar a Configuración: "Administración" queda abierta y Configuración, marcada.
    3. Dashboard: las acciones rápidas arriba; "Ventas cobradas" de hoy y del mes deben parecerse a lo que sabes que cobraste (ahora solo cuenta lo pagado).
    4. "Tu tienda: por completar" lista lo que falta (marca de los productos, imagen para compartir…). Cada renglón desaparece al resolverlo.
- **Dicho por Andrés el 01/10:** ya puso 16 en el IVA (C-146). Los cursos se van a llenar: "Cursos" se queda en el menú. Las devoluciones de garantía quedan como en los términos (reparar, cambiar por uno igual y, si no hay, Puntos ES). No sabe si el deploy incluyó C-148b: se ve en Configuración → Negocio ("Sello y firma de los presupuestos").
- **C-147** (01/10, en producción, **siete columnas nuevas**): datos para la factura y relación de ventas del mes (`estado/C-147.md`).
  - En el pago: "¿A nombre de quién va la factura?" (la persona o su empresa verificada, con RIF y domicilio fiscal). La orden guarda la copia.
  - En el panel, detalle de la orden: "Copiar datos para facturar" y "N.º de la factura emitida". El cliente ve el número en su pedido.
  - Reportes: "Relación de ventas del mes" para el contador.
  - Cerrado: una empresa verificada podía cambiarse el nombre y el RIF desde su perfil.
  - **SQL del deploy** (el guion para y lo muestra; debe ser solo esto, más lo de C-148b si no se había desplegado):
    ```sql
    ALTER TABLE "orders" ADD COLUMN "billingAddress" TEXT, ADD COLUMN "billingName" TEXT, ADD COLUMN "billingTaxId" TEXT,
    ADD COLUMN "billingType" TEXT, ADD COLUMN "invoiceNumber" TEXT, ADD COLUMN "invoicedAt" TIMESTAMP(3);
    ALTER TABLE "profiles" ADD COLUMN "businessFiscalAddress" TEXT;
    ```
  - **Deploy (Andrés, en el servidor):**
    1. `DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-deploy-c147.dump`
    2. `git pull --ff-only` y `bash scripts/deploy.sh`. Para y muestra el SQL: si hay un `DROP` o un `ALTER ... TYPE`, avisar a Claude.
    3. `npx prisma db push` y `bash scripts/deploy.sh` otra vez.
  - **Pruebas después del deploy (Andrés):**
    1. Una compra barata con tu cuenta de cliente: en el pago aparece "Datos de la factura" a tu nombre y tu cédula.
    2. En el panel, Órdenes → esa orden: el bloque "Facturación" dice a nombre de quién va. "Copiar datos para facturar" y pegarlo en un bloc de notas: salen el cliente, los productos, la base, el IVA y el total.
    3. Escribir un número en "N.º de la factura emitida" y Guardar. En Mis pedidos del cliente, "Detalle y recibo" muestra "Factura n.º".
    4. Reportes → "Relación de ventas del mes" → Descargar: se abre en Excel con una fila por orden y los totales al final. Si las columnas salen todas juntas en una sola, avisar a Claude.
    5. Con una cuenta de empresa verificada (Verificaciones → aprobar una de prueba): el pago ofrece "A nombre de mi empresa" y pide el domicilio fiscal la primera vez.
- **C-149** (01/10, en producción, **sin cambio de base**): que Google, las redes y las IA encuentren el catálogo (`estado/C-149.md`). Incluye las seis correcciones técnicas del análisis externo que pasó Andrés.
  - Sitemap corregido (las 14 categorías daban "no encontrado") y regenerado cada hora; sin `/login` ni `/registro`.
  - `robots.txt` deja leer las fotos de los productos; `www` redirige al dominio principal.
  - Una dirección por categoría (`/categorias/<slug>`) con título y texto propios.
  - Datos estructurados completos: producto (código de barras, reseñas, oferta), tienda (RIF, dirección, horario) y catálogo.
  - Nuevos: `/llms.txt` y `/feed/productos.xml` (catálogo de Meta).
  - Título y descripción propios en contacto, términos, privacidad, gift cards, solicitar producto, servicios y cursos.
  - **Venezuela no está en la lista de países de Google Merchant Center:** el feed sirve hoy para Meta, no para Google Shopping.
  - **Deploy:** `git pull --ff-only` y `bash scripts/deploy.sh`. Sin SQL.
  - **Pruebas después del deploy (Andrés):**
    1. En el servidor: `curl -sI https://www.electroshopve.com/ | head -5`. Debe decir `308` y `location: https://electroshopve.com/`. Si dice `200`, nginx no le pasa el dominio a la tienda: avisar a Claude (se arregla con un bloque `server` para `www` en nginx que haga `return 301 https://electroshopve.com$request_uri;`).
    2. Abrir `https://electroshopve.com/sitemap.xml`: las categorías salen como `/categorias/accesorios-gaming` y no están `/login` ni `/registro`.
    3. Abrir `https://electroshopve.com/robots.txt`: tiene `Allow: /api/uploads/`.
    4. Abrir `https://electroshopve.com/llms.txt` y `https://electroshopve.com/feed/productos.xml`: se leen, con los productos y sus precios.
    5. En el navegador, la pestaña de Contacto dice "Contacto | Electro Shop" y la de Servicios, "Servicios | Electro Shop" (una sola vez).
    6. Pegar la dirección de un producto en https://search.google.com/test/rich-results : debe reconocer "Fragmentos de productos" sin errores.
  - **Tareas de Andrés (sin código):**
    1. **Marca en los productos físicos** (Productos → editar → Marca): hoy ninguno la tiene, y Meta y Google la piden.
    2. **Imagen para compartir:** Configuración → SEO → Inicio, una imagen de 1200 × 630 px (se puede hacer en ElectroStudio). Hoy sale el logo cuadrado.
    3. **Google Search Console** (gratis): agregar `electroshopve.com`, enviar `https://electroshopve.com/sitemap.xml` y revisar "Páginas" una semana después.
    4. **Catálogo de Meta** (cuando vaya a pagar anuncios): Administrador de ventas → Catálogo → Orígenes de datos → Lista de datos → URL programada, con `https://electroshopve.com/feed/productos.xml`, cada día, moneda USD.
    5. Opcional: escribir la descripción de cada categoría en Categorías (si no, la tienda arma el texto con las marcas).
  - **Decisiones abiertas para Andrés:** `PLAN.md` §7.
- **C-148b** (01/10, en producción, **tres columnas nuevas**): segunda parte de las cotizaciones (`estado/C-148b.md`).
  - Al aprobarse descuenta del inventario lo cotizado (y lo devuelve con "No se concretó"); "Marcar como aprobada" desde el panel.
  - El documento muestra los datos de los métodos de pago activos.
  - **Buscador de productos del editor rehecho:** en vivo, sin acentos, varias palabras, por código, marca o categoría, con lo disponible.
  - **Sello de la tienda** dibujado con el logo largo, el RIF, el teléfono y la ciudad; opcional, subir el sello firmado en Configuración → Negocio.
  - **Aprobación:** es digital (nombre, cédula o RIF, fecha y hora). La página lo explica, avisa al imprimir sin aprobar y la hoja sin aprobar trae un QR.
  - **Impresión:** márgenes propios, se acomoda a carta, A4 u oficio, y cabe en una hoja.
  - SQL del deploy: `ALTER TABLE "company_settings" ADD COLUMN "quoteStamp"` y, en `quote_items`, `stockDeducted` y `stockMissing` (dentro del `CREATE TABLE` si C-148 no se había desplegado).
  - **Pruebas después del deploy (Andrés):**
    1. Configuración → Negocio: que estén el logo, el RIF, el teléfono, la ciudad y el estado (salen en el sello).
    2. Cotizaciones → Nueva: escribir en "Agregar del catálogo" sin acentos y con dos palabras; agregar dos productos y pedir de uno más de lo que hay (debe avisar).
    3. Enviarla, abrir el enlace en el teléfono: el aviso de cómo se aprueba, el sello y "Pendiente de aprobación".
    4. "Imprimir o guardar en PDF" sin aprobar: avisa. Con "Imprimir así": una hoja, con márgenes, el sello y el QR.
    5. Aprobar con nombre y cédula: el inventario de esos productos baja, y el panel dice qué se descontó. Imprimir de nuevo: sale "Aprobado".
    6. En el panel, "No se concretó: devolver al inventario": el inventario vuelve.
  - **Pregunta abierta para Andrés:** si además quiere una firma dibujada con el dedo al aprobar (hoy no hace falta).
- **C-141 se desplegó el 30/09** (Andrés configuró sus dos pasos). C-139 y C-142 a C-148b entraron después: producción estaba en `3f2db8d` (C-148b) antes del bloque del 01/10.
- **Incidente del deploy (C-143):** la cuenta de Andrés era ADMIN, no SUPER_ADMIN, y quedó sin Configuración, Métodos de Pago ni Equipo. Arreglo: `npx tsx scripts/create-master-admin.ts <su correo>` en el servidor y volver a entrar. **Resuelto el 30/09 (10:46 p. m.):** Andrés mandó la captura de Equipo con su cuenta como Super admin, con dos pasos activos. Es la única cuenta del equipo en producción; va a invitar al resto desde ahí.
- **Decidido por Andrés (30/09, después del incidente):** él es el super admin y desde ahí da los roles y los usuarios en Equipo. El rol Administrador queda como está (sin Configuración, Métodos de Pago ni Equipo). El 01/10 confirmó que ya invitó al resto del equipo y que todo funciona.
- **C-144** (en producción): `/terminos` y los términos del pago ya no prometen bancos, Zelle ni "efectivo en tienda"; dicen "los métodos que la tienda muestra al pagar". **Tres afirmaciones de los términos por confirmar con Andrés** en `estado/C-144.md`.
- **Regla de Andrés (30/09): cuidado con los términos.** Ninguna promesa escrita a mano que la tienda no cumpla; ante la duda, preguntarle.
- **C-143** (en producción): el panel avisa cuando la tienda no tiene super admin, el guion cierra la sesión al promover, y el menú de la cuenta en la tienda trata al equipo como equipo (`estado/C-143.md`).
- Andrés dijo el 30/09 que las pruebas de los deploys del 30/09 salieron "excelentes", con algunos ajustes para más adelante. C-140 entró con C-141.
- **C-139** (Puntos ES): en producción, sin cambio de base (bloque de C-139, abajo).
- **C-142:** los términos de los Puntos ES que se firman ya traen la regla del cierre de cuenta (decisión de Andrés del 30/09). Se publican solos con el deploy y cada cliente los firma en su próxima recarga (`estado/C-142.md`).
- **C-120** (facturación, IVA y términos): investigación hecha y **rediseñada con las respuestas de Andrés del 30/09** (`estado/C-120.md`): la web no emite facturas (eso es de SADES y del talonario); la web prepara los datos. Se repartió en C-146, C-147 y C-148, las tres hechas.
- **C-148** (en producción, **con dos tablas nuevas**): **cotizaciones para empresas e instituciones**. El cliente la pide en `/cotizacion`, el equipo la arma en el panel y el cliente la abre con un enlace, la imprime (una hoja, con el logo largo en el membrete) y la aprueba. SQL y pruebas en `estado/C-148.md`.
- **C-146** (en producción): **"IVA incluido" con la base y el IVA** en ficha, carrito, pago, correo, recibo y panel; fuera "Impuestos (Exento)". El total no cambia. Andrés puso 16 en Configuración → Precios → IVA el 01/10 (`estado/C-146.md`).
- **C-145** (en producción): el embudo de compra ya se mide (carrito, pago, compra y registro). Para que llegue a Google Analytics y a Meta faltan `NEXT_PUBLIC_GA_ID` y `NEXT_PUBLIC_FB_PIXEL_ID` en el `.env` del servidor (`estado/C-145.md`).
- **Datos de Andrés (30/09):** tiene contador; puede invertir unos $200 al mes en anuncios; falta que configure Google Analytics y el píxel de Meta (Claude le dio los pasos).
- **Meta de Andrés (30/09):** la tienda como vitrina digital para todo el país, con SEO, anuncios y ventas a empresas e instituciones. Plan de crecimiento en `PLAN.md` §5.

## 30/09 · C-139 · Página de Puntos ES
Detalle y pruebas en `estado/C-139.md`. **Sin cambio de base.**
- **Puntos ES** (panel del cliente): historial completo con "Cargar más", recargas por confirmar y rechazadas claras (con el motivo), enlace al pedido en cada compra o devolución y "Cómo funcionan".
- **Eliminar la cuenta:** si el cliente tiene Puntos ES, el modal dice cuántos, que se pierden y le ofrece "Ver productos". Tiene que marcar que lo entiende. El equipo recibe el monto y la aceptación.
- **`/terminos`** (sección 3.1) dice que los Puntos ES se pierden al cerrar la cuenta.
- La API de movimientos ya no devuelve datos internos (antes salía `metadata`).

**Pruebas después del deploy:**
1. Puntos ES en el teléfono: el historial, "Cargar más" y los filtros. Tocar "Ver el pedido" en una compra.
2. Una recarga de prueba sin pagar: aparece "Por confirmar" y el aviso arriba. Rechazarla desde Transacciones con un motivo: el cliente ve "Rechazada" y el motivo.
3. Con una cuenta de prueba con Puntos ES: Mi perfil → Seguridad → "Eliminar". El modal dice cuántos tiene y no deja seguir sin marcar la casilla. En Mensajes y Solicitudes llega con "(aceptó que los pierde al cerrar la cuenta)". Después, "Cancelar el pedido".
4. Movimientos viejos (de antes del 30/09): deben decir "Puntos ES", nunca "saldo" ni "billetera". Si alguno se ve raro, avisar a Claude con el texto.

**Términos firmados (C-142, decisión de Andrés del 30/09):** la versión nueva, con la regla del cierre de cuenta en la sección 5, se publica sola con este mismo deploy.
5. Prueba: abrir "Recargar Puntos ES" con una cuenta de cliente pide firmar de nuevo, y Admin → Legal muestra una versión más como vigente.

## 30/09 · C-141 · Equipo, roles y verificación en dos pasos
Detalle, hallazgos y pruebas en `estado/C-141.md`.
- **Dos pasos obligatorios para todo el panel:** contraseña y un código de una app (Google Authenticator o Authy), con 10 códigos de respaldo.
- **Roles:** Super admin (todo) y Administrador (todo menos Configuración, Métodos de pago, canales de aviso, publicar documentos legales y Equipo).
- **Equipo** (menú nuevo, solo el super admin): invitar por correo, cambiar el rol, quitar y devolver el acceso, reiniciar los dos pasos y cerrar sesiones.
- **Mi seguridad** (menú nuevo, todos los admin): configurar los dos pasos y generar códigos de respaldo.
- **Arreglos de seguridad al pasar:** la API de clientes dejaba editar o borrar cuentas del equipo y devolvía el hash de la contraseña.

**Cambio de base (aditivo): una tabla nueva**, `segundo_factor` (SQL en `estado/C-141.md`). Ningún `DROP` ni `ALTER ... TYPE`.

**Antes del deploy (Andrés):**
- **Comprueba que tu cuenta es super admin.** Si tu cuenta es Administrador (el panel lo dice arriba a la derecha), después del deploy no verás Configuración, Métodos de Pago ni Equipo. Se arregla en el servidor con `npx tsx scripts/create-master-admin.ts <tu correo>` (no cambia tu contraseña) y volviendo a entrar.
- Instala **Google Authenticator** o **Authy** en tu teléfono.
- Ten a mano dónde guardar 10 códigos fuera del teléfono (papel, o un archivo en otra computadora).
- Hazlo cuando puedas terminar los pasos de una vez: entre el deploy y tu configuración, quien tenga tu contraseña podría registrar su propia app.

**Deploy siguiente (C-139, C-142 a C-148b; C-141 ya está en producción):** igual que abajo, con el respaldo como `~/respaldo-antes-deploy-c148.dump`. El guion para y muestra el SQL: debe ser solo `CREATE TABLE "quotes"`, `CREATE TABLE "quote_items"` (ya con `stockDeducted` y `stockMissing`), sus índices y su llave, y `ALTER TABLE "company_settings" ADD COLUMN "quoteStamp"` (`estado/C-148.md` y `estado/C-148b.md`). Si C-148 ya estaba desplegada, en vez de los `CREATE TABLE` salen dos `ADD COLUMN` en `quote_items`. Después: poner 16 en Configuración → Precios → IVA (C-146) y las pruebas de `estado/C-148.md` y de C-148b (arriba).

**Deploy (Andrés, en el servidor):**
1. `DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-deploy-c141.dump`
2. `git pull --ff-only` y `bash scripts/deploy.sh`. El guion para y muestra el SQL. Debe ser solo:
   - `CREATE TABLE "segundo_factor"` con su llave (`ADD CONSTRAINT ... FOREIGN KEY`).
   - Si el deploy de C-140 no se había hecho, también `CREATE TABLE "user_sessions"`, su índice y su llave.
   - Si aparece un `DROP` o un `ALTER ... TYPE`, parar y avisar a Claude.
3. `npx prisma db push` y `bash scripts/deploy.sh` otra vez.
4. **Enseguida, en el panel:** entra con tu correo y tu contraseña. Te lleva a **Mi seguridad**:
   1. "Ya tengo la app: seguir".
   2. Escanea el QR con la app (o "Abrir en la app de códigos" si estás en el teléfono).
   3. Escribe el código de 6 dígitos y "Activar la verificación".
   4. Guarda los 10 códigos (Copiar o Descargar .txt), marca la casilla y "Entrar al panel".
5. **Equipo:** revisa la lista. A cada cuenta que ya no se use, "Administrar" → "Quitar el acceso". Las demás salen como "Dos pasos sin configurar" hasta que cada persona entre y los configure: avísales.

**Si pierdes el teléfono y los códigos** (y no hay otro super admin), en el servidor:
`cd /var/www/electroshopve && npx tsx scripts/reset-dos-pasos.ts <tu correo>`. Después entra y configúralos de nuevo enseguida.

**Pruebas después del deploy:**
1. Cierra sesión y vuelve a entrar: después de la contraseña pide el código de la app. Con un código equivocado dice "El código no es correcto".
2. Entra una vez con "Usar un código de respaldo": en Mi seguridad baja a "Te quedan 9 códigos".
3. Mi seguridad → "Generar códigos nuevos" con un código de la app: muestra 10 nuevos.
4. Equipo → "Invitar" con un correo tuyo de prueba, como Administrador:
   - Llega el correo "Invitación al panel de Electro Shop". El enlace abre "Crea tu contraseña".
   - Entra con esa cuenta: configura sus dos pasos y su menú **no** tiene Configuración, Métodos de Pago ni Equipo.
   - Con tu cuenta: "Administrar" → "Quitar el acceso". Esa cuenta ya no entra.
5. Telegram y la campana: llega "Dos pasos activados" e "Invitación al panel". En Notificaciones → Qué avisar aparece **"Cambios en el equipo"**.
6. El build ya no muestra la advertencia "Dynamic filesystem access".

**Si algo sale mal:** `git reset --hard 86bc22d && npm install && bash scripts/deploy.sh --sin-pull` vuelve a C-140. La tabla nueva no molesta al código viejo.

## 30/09 · C-140 · Sesiones con nombre, una sola sesión de admin y "No fui yo"
- **C-140 · Sesiones con nombre, una sola sesión de admin y "No fui yo"**. Detalle y pruebas en `estado/C-140.md`.
  - **Clientes:** Mi perfil → Seguridad lista cada sesión (dispositivo, último uso) con "Cerrar" y "Cerrar las demás". Correo al entrar desde un dispositivo nuevo.
  - **Admin:** una sola sesión (la nueva cierra la anterior), 12 horas, y cierre tras 1 hora sin uso con aviso a los 55 min.
  - **"No fui yo":** el aviso de entrada al panel (Telegram y campana) trae un botón que cierra todas las sesiones de esa cuenta, bloquea la contraseña y manda al correo el enlace para crear una nueva.
- **Cambio de base (aditivo): una tabla nueva**, `user_sessions` (SQL en `estado/C-140.md`). Ningún `DROP` ni `ALTER ... TYPE`.
- **Deploy (Andrés, en el servidor):**
  1. `DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-deploy-c140.dump`
  2. `git pull --ff-only` y `bash scripts/deploy.sh`. El guion para y muestra el SQL: debe ser solo `CREATE TABLE "user_sessions"`, su índice y su llave.
  3. `npx prisma db push` y `bash scripts/deploy.sh` otra vez.
  4. **Después del deploy los admin tienen que volver a entrar una vez** (sus sesiones viejas no tienen nombre). Los clientes no.
- **Pruebas después del deploy:**
  1. Admin: entrar en la computadora y después en el teléfono → la computadora vuelve al login con el aviso.
  2. Telegram: llega "Inicio de sesión en el panel" con el botón "No fui yo". Abrirlo muestra la confirmación; **no confirmar** (bloquearía tu cuenta).
  3. Admin → Notificaciones: "Inicio de sesión en el panel" con Panel y Telegram activos (si la tabla ya estaba guardada, el valor nuevo por defecto no se aplica solo).
  4. Cliente: entrar desde el teléfono y la computadora; en Mi perfil → Seguridad aparecen las dos; "Cerrar" la otra.
- **C-141 · Equipo, roles y verificación en dos pasos:** hecha (bloque de C-141, abajo).

## 30/09 · C-138 · Mi perfil en pestañas y avisos de favoritos
- **C-138 · Mi perfil en pestañas y avisos de favoritos** (`claude/C-138`, sale de `main`). Detalle y pruebas en `estado/C-138.md`.
  - Perfil y Configuración en una página: **Datos personales · Seguridad · Notificaciones · Empresa**. `/customer/settings` redirige.
  - Solo lo que funciona (decisión de Andrés del 30/09): se quitaron 6 interruptores sin efecto, las estadísticas falsas y las promesas de la cuenta de empresa.
  - **Nuevo:** avisos cuando un favorito baja de precio, entra en oferta o vuelve a haber (en la tienda y por correo, con cron cada hora).
  - "Eliminar cuenta" ahora llega al equipo (Mensajes y Solicitudes + aviso) en vez de prometer un borrado que nadie hacía.
  - Actividad reciente, cambiar la contraseña cerrando las demás sesiones, y desactivar cierra también los otros dispositivos.
- **Hecho el 30/09:** merge y push (Claude, `64e8043`), deploy con el SQL (Andrés) y los crons (ver `OPERACION.md`).
- **Cambio de base (aditivo):**
  ```sql
  ALTER TABLE "notification_preferences" ADD COLUMN "inAppFavoritos" BOOLEAN NOT NULL DEFAULT true, ADD COLUMN "emailFavoritos" BOOLEAN NOT NULL DEFAULT true;
  ALTER TABLE "wishlist_items" ADD COLUMN "avisoPrecioUSD" DECIMAL(65,30), ADD COLUMN "avisoAgotado" BOOLEAN NOT NULL DEFAULT false;
  ```
- **Cron nuevo** (con `crontab -e` en el servidor; `CRON_SECRET` es la misma del cron de envíos de C-100):
  `0 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://electroshopve.com/api/cron/favoritos`
  La primera corrida solo anota los precios; los avisos empiezan con el primer cambio.
- **Pruebas en producción** (Andrés):
  1. Mi perfil en el teléfono: las 4 pestañas; cambiar el teléfono y guardar; tocar un interruptor de Notificaciones.
  2. Guardar un producto en Favoritos, bajarle el precio desde el admin y esperar la hora del cron (o correr el `curl` a mano): aviso en la campana y correo.
  3. Con una cuenta de prueba: "Eliminar" → llega a Mensajes y Solicitudes y como aviso; "Cancelar el pedido".
  4. Admin → Verificaciones: rechazar una empresa de prueba con motivo → el cliente recibe el aviso.
- **Decidido por Andrés el 30/09:** quien cierra su cuenta **pierde sus Puntos ES**: no son reembolsables. La tienda le sugiere gastarlos en productos antes de cerrarla. En la pantalla desde C-139 y en los términos firmados desde C-142.
- **Aprobado el 30/09 y hecho después:**
  - **C-140 · Sesiones con nombre.** Cliente: varias sesiones, cada una visible y con "Cerrar", y correo al entrar desde un dispositivo nuevo. Admin: una sola sesión (la nueva cierra la anterior), 12 h y cierre tras 1 h sin uso. Tabla de sesiones nueva (aditiva). Va en la pestaña Seguridad de C-138.
  - **C-139 · Página de Puntos ES:** historial completo con "Cargar más", recargas pendientes y rechazadas claras (con el motivo), "Cómo funcionan" con enlace a los términos y enlace al pedido en cada compra o devolución.

## 30/09 · C-130 a C-137 · Pago Móvil, Puntos ES, checkout, productos y panel del cliente
Pedidos de Andrés del 29 y 30/09.
- **Merge más simple: `git merge --no-ff claude/C-137`** trae todo (C-130 a C-137): C-137 sale de las dos cadenas. Probado: build, `tsc` y ESLint.
- Si se quiere subir solo lo de productos antes: `claude/C-136` (trae C-133, C-134 y C-136, sin cambio de base).
- **Dos cadenas independientes** (para saber qué trae cada una):
- **Cadena A (dinero):** `claude/C-130` → `claude/C-131` → `claude/C-132` → `claude/C-135`. Cada una sale de la anterior.
  - **C-130 · Teléfono y cédula del BDV:** el checkout mandaba `584121234567` y el banco decía "Formato de teléfono inválido". Arreglado en el checkout, la recarga, la verificación y "Consultar Pago Móvil".
  - **C-131 · "Puntos ES":** regla legal de Andrés, nunca "saldo" ni "billetera" en textos. 186 textos.
  - **C-132 · Checkout:** "¿Cómo deseas pagar?" con los métodos activos, Binance Pay y PayPal manuales con reserva de 2 h, pago mixto Puntos ES + Pago Móvil, reservas que apartan de verdad. **Lleva cambio de base (aditivo):**
    ```sql
    ALTER TABLE "orders" ADD COLUMN "paymentReference" TEXT, ADD COLUMN "pointsUSD" DECIMAL(65,30) NOT NULL DEFAULT 0;
    ALTER TABLE "stock_reservations" ADD COLUMN "orderId" TEXT;
    CREATE INDEX "stock_reservations_orderId_idx" ON "stock_reservations"("orderId");
    ```
  - **C-135 · "$12,50 Puntos ES":** el formato en todo lo que ve el cliente y la explicación en los términos. **Los términos "de los Puntos ES" se publican solos** con el deploy (Andrés pidió que lo hiciera Claude): la primera visita crea la versión siguiente si la vigente aún dice "saldo". Cada cliente la firma en su próxima recarga.
- **Cadena B (productos, se puede subir sola y ya):** `claude/C-133` → `claude/C-134` → `claude/C-136`. Sin cambio de base.
  - **C-133 · Cinta ES:** también con fondo blanco liso (la foto de los audífonos Piston del 30/09 no la tenía), la cinta en la esquina de la foto en la ficha, el catálogo y la vitrina, guardar sin la espera de 2,5 s, y al editar "Guardar cambios" en cada paso.
  - **C-134 · Asistente de productos:** menos espacio, sin redundancia, validaciones iguales en el formulario y el servidor.
  - **C-136 · Especificaciones:** sugerencias según la categoría (lo que ya usan sus productos y una lista base por tipo), valores con un toque, ninguna obligatoria.
- **C-137 · Panel del cliente** (sobre las dos cadenas):
  - Mis pedidos con fotos, estado en palabras, paso a paso, "Rastrear en" con logo y recibo imprimible (no fiscal).
  - Favoritos en grilla de 2 a 4 columnas, con precio en Bs., disponibilidad y "Mover al carrito".
  - Direcciones con agencias ZOOM y MRW elegidas de la lista real y quién recibe (con cédula). El checkout trae la agencia predeterminada ya elegida. Editar una dirección fallaba siempre: arreglado.
- **Probado junto:** rama temporal con C-130 a C-134 mezcladas: 0 conflictos, `tsc`, `build` y ESLint (0 errores). C-135 y C-136: `tsc` y ESLint. Pruebas de cada una en su `estado/C-13X.md`.
- **Después del deploy, en producción:**
  1. Una compra con Pago Móvil desde un perfil con teléfono `+58 …`: debe verificar al primer intento.
  2. Volver a subir la foto de los audífonos Piston (la de `~/Escritorio/AUDIFONOS-PISTON-con-cinta.png` o la original: ahora la cinta sale sola). Editar un producto cambiando solo el precio.
  3. Activar Binance Pay y PayPal en Métodos de pago (con su QR si hay) y hacer una compra de prueba con cada uno: queda "Por validar" y se confirma con "Marcar pagado".
  4. Una compra con pago mixto (algo de Puntos ES y el resto por Pago Móvil) y cancelarla: vuelven los Puntos ES.
  5. Admin → Legal: aparece "Términos y condiciones de los Puntos ES" como vigente después de la primera visita a una recarga.
  6. **Panel del cliente, en el teléfono:** Mis pedidos (tocar "Detalle y recibo" e imprimir), Favoritos ("Mover al carrito") y Direcciones: agregar tu agencia ZOOM de la lista como predeterminada y abrir el checkout: debe venir elegida.
  7. En producción hay un **"Producto Test" publicado** en Consolas y productos digitales con **"(SALDO)" en el nombre**: pasarlo a borrador y renombrarlos (ver `estado/C-136.md`).
- **Decidido por Andrés el 30/09:** "$12,50 Puntos ES" explicado en los términos (C-135); especificaciones sin mínimo y sugeridas por categoría (C-136); **el taller espera a SADES** (está caído; los datos de los equipos en reparación están ahí).
- **Del pedido del 29/09:** perfil en pestañas (C-138) y la página de Puntos ES (C-139), hechos. Queda el taller, cuando SADES vuelva.

## 29/09 · Deploy de C-118 a C-129
Subido entre el 29 y el 30/09 (el deploy de C-130 a C-137 del 30/09 salió encima). Merges de C-124 a C-129 hechos el 29/09 por pedido de Andrés.
- **Qué lleva:** lo del deploy anterior si todavía no se hizo (C-114 a C-123), más C-124 a C-129 (bloque siguiente).
- **Cambio de base: solo aditivo.**
  - Si el deploy de C-118 a C-123 ya se hizo, el SQL son exactamente 3 `ADD COLUMN`:
    - `reviews`: `rejectedAt` y `rejectionReason`.
    - `pago_movil_verificaciones`: `tasaVES`.
  - Si no se hizo, se suman los `CREATE TYPE` y `CREATE TABLE` de garantías y las columnas de C-119 y C-123.
  - **Ningún `DROP` ni `ALTER ... TYPE`**: si aparece alguno, parar y avisar a Claude.
- **Pasos en el servidor** (`/var/www/electroshopve`):
  1. `git log -1 --oneline` (para anotar qué había).
  2. Respaldo de la base: `DB=$(grep '^DATABASE_URL' .env | cut -d= -f2- | tr -d '"' | sed 's/?.*//') && pg_dump -Fc "$DB" -f ~/respaldo-antes-deploy-29-09c.dump`
  3. Respaldo de archivos: `tar czf ~/archivos-29-09c.tgz private-uploads public/uploads`
  4. `git pull --ff-only` y `bash scripts/deploy.sh`. El guion para y muestra el SQL.
  5. Si el SQL es como el de arriba: `npx prisma db push` y `bash scripts/deploy.sh` otra vez.
- **Después del deploy, en producción:**
  1. **Reseñas:** aprobar la de Luis Morandin. Sin 500; sale en la ficha del producto.
  2. **Pago Móvil:** una compra real, barata, copiando el monto con "Copiar monto". Si es de noche, mejor después de las 8 p. m. (el fallo de la fecha). Debe verificar al primer intento.
  3. **Transacciones → "Consultar Pago Móvil"** con los datos de ese pago: "El banco confirma" y "ya se usó en la tienda: orden …".
  4. **Tiempo real:** Admin → Órdenes en dos navegadores; avanzar una orden en uno y verla cambiar en el otro sin recargar. Si dice "Reconectando…" todo el tiempo, revisar nginx (`OPERACION.md`, "Tiempo real").
  5. **Órdenes:** abajo aparece "Cargar más órdenes (50 de N)" si hay más de 50, y "Cobrado" cuenta solo lo pagado.
  6. **Cliente, en el teléfono:** Inicio con saldo, compras activas y garantías, y los pedidos en curso con su stepper. Barra inferior: Inicio, Pedidos, Saldo, Favoritos y Más.
  7. Si el deploy anterior no se había hecho, también sus pruebas (en el historial de git de este archivo).
- **Si algo sale mal:** `git reset --hard 3267cfd && npm install && bash scripts/deploy.sh --sin-pull` vuelve a lo anterior. Las columnas nuevas no molestan al código viejo.

## 29/09 · C-124 a C-129 · Reseñas, Pago Móvil, detalle de la orden, tiempo real y panel del cliente
**Orden de merge obligatorio:** `claude/C-124` → `claude/C-125` → `claude/C-126` → `claude/C-127` → `claude/C-128` → `claude/C-129`.
- C-127 sale de C-126 y ya integra C-125. C-128 sale de C-127.
- Probado en una rama temporal con los cinco mezclados: 0 conflictos, `tsc` y `build` pasan, y las pruebas de punta a punta de reseñas, Pago Móvil (24/24) y tiempo real dan lo esperado.
- **C-124 · Reseñas:** el 500 al aprobar era la columna `isPublished`, que no existe. Ahora hay estado "rechazada" con motivo y un panel de moderación nuevo.
- **C-125 · Pago Móvil:** el 1010 venía de un céntimo de diferencia entre la pantalla y el banco (3,5 % de los totales) y de la fecha UTC después de las 8 p. m. Además:
  - Monto congelado con cotización firmada.
  - Pagos de más al saldo, pagos de menos se completan con otro Pago Móvil, diferencias de hasta Bs. 1 absorbidas.
  - Formulario nuevo: "Copiar todos los datos" y solo la referencia.
- **C-126 · Detalle de la orden:**
  - El pago en palabras ("Billetera Electro Shop", "Pago Móvil · Banesco · Ref.") y la facturación separada del envío.
  - "Copiar guía" y "Consultar ZOOM ahora". El enlace de ZOOM no toma la guía: se verificó.
  - **La lista de Órdenes mostraba solo las últimas 25.**
- **C-127 · Tiempo real (SSE):** órdenes, stock y pagos sin recargar, optimista en el panel y respaldo si se cae la conexión.
- **C-128 · Panel del cliente:** resumen (saldo, compras activas, garantías), pedidos en curso con stepper en vivo y barra inferior con Saldo. Arregla las misiones que marcaban 0 %.
- **C-129 · Pago Móvil, lo legal y la API** (sale de C-128):
  - Se quitó "billetera" de los textos: es la palabra de la sanción de SUDEBAN a Yummy.
  - Tolerancia de Bs. 14, la comisión mínima P2C que paga la tienda.
  - `reqCed` solo en pagos BDV a BDV (otra causa probable del 1010).
  - Duplicados por referencia y banco, y una verificación a la vez por referencia.
  - El `orderId` del navegador se ignora.
  - Nuevo "Consultar Pago Móvil" en Transacciones.
  - La investigación con fuentes está en `estado/C-129.md`.
- **Cambio de base (todo aditivo), SQL esperado en el deploy:**
  - `ALTER TABLE "reviews" ADD COLUMN "rejectedAt" TIMESTAMP(3), ADD COLUMN "rejectionReason" TEXT;`
  - `ALTER TABLE "pago_movil_verificaciones" ADD COLUMN "tasaVES" DECIMAL(65,30);`
- **Decidido por Andrés el 29/09:**
  - El sobrepago va al saldo.
  - Sin subir capturas: se usa la verificación con el BDV.
  - La barra inferior del cliente queda aprobada.
- **Decidido por Andrés (29 y 30/09):** el saldo se llama **"Puntos ES"** en toda la tienda; nunca "saldo" ni "billetera" (ley venezolana). Hecho en C-131. La versión nueva de los términos de recarga se publicó sola con el deploy de C-135, y la regla del cierre de cuenta, con C-142.
- Detalle y pruebas de cada una en su `estado/C-12X.md`.
