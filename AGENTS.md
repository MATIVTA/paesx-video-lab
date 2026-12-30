# AGENTS.md — paesx-video-lab

Reglas permanentes del repositorio. Se aplican a cualquier agente, en cualquier tanda, sin necesidad de que se repitan en cada pedido.

## 1. Formato de los pilotos

- **Todo piloto, prueba o iteración se renderiza en 540x960 a 30 fps.** No se renderiza en 1080x1920 para probar, comparar ni mostrar.
- **1080x1920 queda reservado para el master final**, y solo después de que el piloto esté aprobado por el usuario.
- El layout es uno solo: el encuadre se compone para 1080x1920 y el piloto sale de escalarlo por CSS (`#stage` con `transform: scale(window.innerWidth / 1080)`), nunca de una composición distinta para el tamaño chico.
- Si al escalar el contenido se ve blando, se sube el `deviceScaleFactor` del render antes que agrandar tipografías o rediseñar.
- No hay tope de peso. Se prioriza que el movimiento y los detalles se vean nítidos; no se baja el bitrate para achicar el archivo.

## 2. Movimiento

- Ningún tramo de composición quieta: el piloto se mide, no se estima.
- Medición obligatoria, sin grano: `ffmpeg -i video.mp4 -vf "scale=108:192,gblur=sigma=2" -pix_fmt rgb24 -f rawvideo out.rgb` y contar los píxeles que cambian más de 4 entre frames consecutivos.
- Pasa si la **mediana supera el 2 %** y **no hay ninguna ventana de más de 4 frames seguidos bajo el 0,5 %**.
- `scripts/motion-struct.mjs <mp4>` corre exactamente esa medición y falla con código 3 si no pasa.

## 3. Color

- Todo color sale de `tokens.json` con su etiqueta. No hay literales en el film, ni en los `rgba` de halos y viñetas: se derivan del hex declarado.
- Marca: `#050505`, `#FFFFFF`, `#00E1CD`, `#FF5500`. `#22C55E` es semántico de acierto y se declara aparte, nunca como marca.

## 4. Layout

- Las piezas se miden en el DOM, no con coordenadas escritas a mano: la fila correcta se toma del propio mockup (`li.alt.correct`) y el anillo se dibuja con ese rect.
- `scripts/layout-probe.mjs` vuelca los rects en los tiempos de muestra para verificar encuadre, márgenes y coincidencia del anillo con la fila.

## 5. Entrega

- Se entrega `tira.png` con el tiempo estampado en cada cuadro, el `audit_bundle.md` como archivo y el enlace al Action en verde. Nada más.
- Los números del bundle salen de la corrida real. Si el bundle no sale de la corrida, no cuenta.

## 6. /brag

- `/brag` se corre entero, con Hyperframes. `npm run brag:install` deja la skill y sus dependencias; no se recorta a `/brag-slim` salvo que el usuario lo pida.
- Lo que muestre la app se captura del build local servido en localhost. La app publicada está tras llave y el preview no está arriba.
- El build del Arcade no se versiona (`brag-arcade/`): el completo lleva preguntas premium y este repo es público.
- Un video de /brag es un piloto: se entrega `brag.mp4`, la tira de contacto y `share-copy.txt`. El master en 1080x1920 se renderiza cuando el usuario aprueba el piloto.
