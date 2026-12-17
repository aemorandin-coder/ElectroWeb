# 7. Historial: cada video, qué pidió Andrés y qué se corrigió

Las fechas son de 2026. Los MP4 los tiene Andrés; aquí quedan las fuentes.

## "El pana que sabe de tecnología" (referidos y Puntos ES)
- `videos/referidos.html`, reel de 27 s. Publicado en Instagram el 02/10.
- El primero de la serie. Explica el programa de referidos con "Puntos ES" (nunca "saldo").

## "¿Y si es estafa?" (confianza)
- `videos/sin-miedo.src.html`, reel de 30,6 s, v3 (02/10).
- Muestra una empresa real, el pago con Pago Móvil, el seguimiento del pedido, la garantía y el WhatsApp. El vendedor estafador es inventado.
- **Su final es el cierre de la serie** (`assets/cierre.mp4` y `assets/cierre.png`). Andrés lo eligió para todos los reels.

## Taller (14 años, con ingeniero)
- `videos/taller.src.html`, reel v2. Usa clips reales del taller: hay que poner los clips y correr `herramientas/cuadros.sh` antes de grabar.

## L2 Control (Abby Kingdom)
- `videos/l2control.src.html`, reel de 45 s, v1. Muestra las pantallas reales del sistema, la comanda y el recibo (`assets/ticket-*.html`). También usa clips.

## "La ficha de Electro Shop" (Chispa con voz)
- `videos/ficha.src.html`, reel de 89 s, v2 (09/10). Voz: `chispa-ficha`.
- Qué dice: no somos solo una tienda. **Vendemos** (con energía: UPS e inversores, y los instalamos), **reparamos** (taller con ingeniero) y **desarrollamos** (L2 Control, que usa Abby Kingdom). Cierra con Pista Rides "muy pronto".
- Correcciones:
  - En v1, del segundo 16 al 22, lo que decía Chispa no coincidía con lo que se veía: los tiempos se habían calculado. Se rehízo con la transcripción de ElevenLabs.
  - Faltaba "Energía, UPS e Inversores" en lo que vendemos ("necesidad importante en el país, también lo instalamos"). Se grabó el bloque "Vendemos" aparte.
  - Íconos en lugar de fotos sueltas ("Usa íconos").
  - "Cuida los subtítulos y la coherencia."

## "La ficha" para YouTube
- `videos/ficha-yt.src.html`, 16:9, 1:38. Entregada el 10/10.
- Miniatura `piezas/miniatura-ficha.html`. Banner del canal en 3 medidas, `piezas/banner-youtube.html`.
- Lleva 12 s más al final para la pantalla final de YouTube. Capítulos de 10 s o más.

## Chispa 2.0 (10/10)
- `mascota/chispa.js`. Andrés pidió "pulir a Chispa, mejorar sus gráficas y movimientos, pero manteniendo ese estilo".
- Qué cambió: muñeco articulado con transiciones suaves, boca por vocales, parpadeo, respiración, pelo con inercia, giro de frente a espalda y poses de espalda.
- Correcciones de Andrés:
  - sin la franja azul de la muñeca ("rompe las manos");
  - pulgares en los puños;
  - "celebra" con los pulgares a la altura del pecho, no tan altos.
- Demos: `videos/chispa-demo.src.html` y `videos/chispa-giro.html`.

## "El nuevo del equipo" (Andrés real en Google Flow + Chispa)
- Reel de 55 s, v4 publicada (11/10). Guion: `guiones/guion-andres-chispa.md`. Receta: `herramientas/montaje-andres-chispa.sh`. Portada: `piezas/portada-andres-chispa.html`.
- Cómo llegó a v4:
  1. **v1 (24 s):** los dos clips de Flow con la voz de Chispa reemplazada por Diego y la capa de textos. Andrés: "hace falta contexto, es muy agresivo los dos videos de una".
  2. **v2:** Chispa entra solo y se presenta antes del clip real (`chispa-entrada`). Andrés pidió ser "mucho más directo" en software: "Licencias de Windows original, Microsoft 365, planes para IA, ¡todo lo encuentras con nosotros!".
  3. **v3:** una escena animada entre los dos clips para que el corte no se note forzado: los Cursos que vienen pronto en la web (`chispa-medio`).
  4. **v4:**
     - en el segundo 50 se colaba una pantalla del teléfono: se arregló con `-ss 0.2` en el cierre;
     - en el 28, Chispa hablaba de cursos mientras el teléfono mostraba productos: ahora muestra la sección de Cursos;
     - los pulgares de "celebra" quedaron más bajos.
- Regla nueva que salió de aquí: **cada reel se entrega con su portada**.

## Portadas de historias destacadas (11/10)
- `piezas/destacada.html`: diez portadas con Chispa y un ícono, "sin sobrecargar" (lista en `06-piezas-y-medidas.md`).

## Stickers de WhatsApp para atender clientes (12/10)
- `piezas/sticker.html` + `herramientas/sticker.mjs`. Seis stickers animados de 512 x 512, 2,4 s en bucle a 15 fps, de 88 a 231 KB: ¡Hola!, ¡Gracias!, ¡Pago recibido!, Déjame revisar…, Nuestra dirección es: y Aún en reparación. Más el ícono de bandeja.
- Chispa sale de su círculo azul como de una insignia, con globo de texto y borde blanco recortado.
- Empezó con "¡Hola!" como prueba. Su primera versión pesó 1,7 MB, porque se movían la cabeza, el cuerpo y el globo. Ahora se mueve solo una zona chica (ver `06-piezas-y-medidas.md`).
- Se pensó en poner la dirección dentro del sticker. Quedó sin ella: se manda el sticker y después la ubicación.
- Segunda versión, por pedido: "mejorar las manos, en algunos stickers están amontonadas" y "ser más gesticular".
  - Reparación: Chispa aprieta con una llave la tuerca de un control, detrás de un mostrador (antes: palmas juntas en el pecho).
  - Pago recibido: detrás de una miniimpresora que saca el recibo con el cheque, y pulgar arriba (antes: dos pulgares pegados al pecho).
  - Déjame revisar: lupa frente al ojo (antes: puño pegado al cuello).
  - Gracias: el pulgar sube al lado de la cara.
  - Para esto, `chispa.js` ganó `objeto`, `espejo` y `entre` (ver `02-chispa-el-personaje.md`). Los videos de antes salen igual.

## Chispa en ElectroStudio (06/11, C-193)
- Cinco poses (saluda, señala, pulgar, celebra, explica), con y sin el gorro de Santa, en `public/images/studio/chispa/` de la web: salen de `chispa.js` con Chrome (600 × 735) y van en las historias de ElectroStudio y en el popup navideño de la tienda (C-194).
- **Corrección de Andrés:** en "celebra" la mano izquierda era la derecha copiada ("se repite"). Ahora esa mano va con `espejo: true` (el pulgar hacia el centro) en celebra, explica y hombros. Los videos que se vuelvan a grabar salen corregidos.
- Pidió "muchísimas mejoras a Chispa en movimiento y detalles": manos y dedos, movimiento natural, cara y expresiones (C-195 en la web).

## Chispa 3.0 (06/11, C-195)
- Andrés eligió manos y dedos, movimiento natural, y cara y expresiones. El giro de tres cuartos quedó para después.
- **Movimiento:**
  - un impulso antes de cada gesto;
  - la mano en curva, con rebote al llegar;
  - la muñeca con retraso;
  - el cuerpo y la cabeza acompañan, y parpadea al cambiar de gesto.
- **Cara:** ocho expresiones y miradas por nombre.
- **Poses nuevas:** `ok`, `victoria`, `telefono` y `presenta`.
- **Las manos se corrigieron tres veces el mismo día:**
  1. "Revisa bien las manos": un corte donde el pulgar se junta con la palma (teléfono) y una mancha en la unión del OK. Ahora cada mano es una sola silueta.
  2. "Los pulgares son muy largos y se perciben como índice": ahora son cortos y gruesos, con la uña.
  3. "El círculo debe ser más pequeño, dale más enfoque": el aro del OK es chico y va junto a la cara, sobre el fondo azul.
- **Pidió buscar una skill para diseñar manos "como los productores de juegos".** No hay ninguna que enseñe a dibujarlas. Las reglas de la animación y la prueba de silueta quedaron en `02-chispa-el-personaje.md`, «Las manos».
- **En la web:**
  - las imágenes de ElectroStudio y del popup salieron de nuevo, en `public/images/studio/chispa-3/`;
  - la dirección está en `lib/studio/chispa.ts`;
  - un dibujo nuevo va en otra carpeta, porque el optimizador de imágenes de la tienda guarda 30 días y no se puede vaciar.
- Los stickers y los reels ya grabados no cambian: toman las manos nuevas cuando se vuelven a grabar. Los seis stickers se probaron con la versión nueva y la lupa y la llave siguen agarradas.

## Chispa 3.1 (18/11, C-296)
- El equipo pidió ver sus emociones «para ver cómo está su estructura» y mejorarlo. Hubo una página con 5 emociones y su anatomía, y otra con las variantes de cada mejora.
- **Lo elegido** (Claude recomendó; el equipo pidió la 2B en sorpresa):
  - tristes: el párpado caído y el brillo de lágrima (1B);
  - sorpresa: el ojo blanco con la pupila chica (2B);
  - la mirada: el doble y la cabeza que acompaña (3B);
  - la cabeza y los hombros de la emoción (4B);
  - «piensa»: el puño en la barbilla (5A);
  - la cara «serio», para avisos;
  - el logo oficial en la camisa, a color y más grande (8B; resuelve que la manga tapaba la placa).
- **La mano del OK:** «el pómulo del pulgar abajo es muy exagerado», «son los dedos del pulgar y el índice».
  - Se investigó cómo lo resuelven los animadores (Blair, Kricfalusi, Williams, animadores japoneses) y quedó la skill `.claude/skills/manos-de-caricatura`.
  - El aro ahora son dos dedos curvos que se tocan.
- **Los brazos cruzados:** «esas manos están mal», eran dos puños de perfil que salían por los costados. Con la skill, la mano de arriba agarra el brazo del otro lado y de la otra asoman las puntas (10B, la elegida).
- **Con la skill, las manos quietas se mecen apenas** en los videos (`vida()`): Williams dice que una mano quieta pierde la vida.
- **En la web:**
  - las 10 imágenes de ElectroStudio y del popup salieron de nuevo en `public/images/studio/chispa-31/`;
  - las de los correos, en `public/images/correo/`, con `?v=3`;
  - el guion que las hace quedó en `herramientas/poses-web.mjs`: el de C-193 no se había guardado y se rearmó midiendo las de chispa-3.
- Los reels y los stickers ya grabados no cambian: toman a Chispa 3.1 cuando se vuelven a grabar.

## "Más boletos para la PS4" (sorteo, 18/11, C-300): en guion
- Pedido del equipo: "que es importante que los amigos que refieras activen su cuenta", con capturas reales del teléfono, y "por las compras tenemos muchas más oportunidades".
- El guion está en `guiones/sorteo-amigos-y-compras.md`: unos 55 s, 9 bloques, las 9 capturas y las poses de Chispa 3.1.
- **Se graba después de subir rc.111**, que trae la regla nueva de las compras ($5 → 2, $50 → 5, el producto estrella +10 y las reseñas +1). Antes, la tienda dice "1 boleto por compra".

## "Faltan 3 días — ¡Aún tienes chance!" (sorteo PS4, 17/12, G-80)
- **Dirección visual elegida (Propuesta A · PlayStation Studio):** se presentaron 3 variantes reales en maqueta antes de renderizar; el equipo eligió la A (azul noche cinematográfico con luz radial de marca, producto protagonista con bordes fundidos y tarjetas Double-Bezel limpias).
- **Correcciones aprendidas y documentadas** (`.claude/skills/videos-con-capturas/SKILL.md`, `01-reglas-de-marca.md`, `06-piezas-y-medidas.md` y regla global de diseño):
  - cero pills amarillos y cero carnaval de colores;
  - jerarquía estricta de 3 niveles en una sola familia sans-serif;
  - logos oficiales a color y centrados para TikTok e Instagram;
  - **píldoras siempre de colores sólidos opacos** (nunca translúcidas ni lavadas sobre azul: `#dc2626` rojo sólido con blanco para `SORTEO EN VIVO` / `Últimas horas`, `#2a63cd` azul sólido o `#ffffff` blanco sólido).
- **Producción:** voz Diego (`eleven_v4`, `chispa-sorteo-3-dias.mp3`), SFX sincronizados (`sonido-sorteo-3-dias.py`), capturas 4x con spotlight, `cierre.mp4` unido y masterizado a `-14 LUFS` (`50,9 s`, 1080p + 720p + portada `portada-sorteo-3-dias.png` + descripciones en `guiones/sorteo-3-dias.md`).

## Ideas pendientes (Andrés no las ha pedido todavía)
- Plantilla de historias "Domingo de web".
- Calendario de contenido de dos semanas.
- Chispa en la tienda web (C-179, antes C-176): aprobado como plan, sin código.
