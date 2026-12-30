# Correr `/brag` en este repo (guía para el agente que hace los videos)

Todo lo que hay que saber para hacer un video de lanzamiento del Arcade sin preguntar nada.
La corrida de referencia completa está descrita al final.

## 1. Instalar (una vez)

```bash
npm run brag:install
```

Eso clona `latent-spaces/brag` completo en `refs/latent-spaces_brag` (commit fijado), deja las skills
`brag` y `brag-slim` descubribles en `.agents/skills/`, `.claude/skills/` y `.opencode/skills/` por symlink,
e instala las skills de Hyperframes. Es idempotente: si ya está, no baja nada de nuevo.

Comprobar el entorno antes de renderizar:

```bash
npx hyperframes doctor     # Node 22, ffmpeg, Chrome. En este sandbox: los tres en verde.
```

### La versión de Hyperframes está fijada (y cómo se sube)

Hyperframes se instala por versión exacta, nunca `@latest`: la probada hoy es **0.10.82**. En CI lo fija
`HYPERFRAMES_VERSION` en `.github/workflows/brag.yml`, y `scripts/install-brag.sh` usa el mismo número por
defecto. Una corrida tiene que poder repetirse con la misma versión; con `@latest` un día el gate pasa y
al otro no, sin que nadie haya tocado el repo.

Para subirla, en un solo commit:

1. Cambiar el número en los **dos** lugares: `env.HYPERFRAMES_VERSION` de `.github/workflows/brag.yml` y
   el valor por defecto de `HYPERFRAMES_VERSION` en `scripts/install-brag.sh`.
2. Correr `npm run brag:install` en local y después `npx hyperframes@<versión nueva> doctor`.
3. Verificar que el workflow `brag` quede en verde en ese commit. Si el `doctor` nuevo pide algo que el
   runner no tiene, el workflow se pone en rojo ahí y no en el render.

## 2. Servir el build del Arcade en localhost

El video se arma con la app corriendo de verdad, no con mockups. El build del Arcade **no se versiona**
(`brag-arcade/` está en `.gitignore`: el completo lleva preguntas premium y este repo es público).

1. Pedirle al agente del repo `MATIVTA/paes-x-arcade` los dos HTML del build (`arcade-completo-local.html`,
   `arcade-gratis-local.html`) y `servir-arcade.mjs`. Vienen como adjuntos por `agent_message`.
2. Dejarlos en `brag-arcade/` con esos nombres exactos.
3. Levantar el servidor **en el mismo proceso de bash donde se captura**, porque el sandbox mata los
   procesos que quedan colgando al terminar el comando:

```bash
cd brag-arcade && node servir-arcade.mjs 4173 & SRV=$!
sleep 1.5
# ... capturas o render ...
kill $SRV
```

- **Puerto: 4173** → `http://127.0.0.1:4173/` (completo) y `http://127.0.0.1:4173/gratis` (gratis).
- El servidor responde `/api/*` con `{}`. **Lo único que no anda en local son las rondas oficiales**
  (piden `/api/ronda` y `/api/corregir`): abren pero no traen preguntas. Home, las 19 simulaciones, los
  3 laboratorios y los 13 minijuegos funcionan enteros. No grabes una ronda: no hay qué mostrar.

## 3. Capturar la app

`brag-arcade/` tiene los scripts de captura que se usaron (no se versionan):

- `capture.mjs <url> <salida.png>`: pantalla simple a 390x844 CSS con `deviceScaleFactor` 3.
- `fullshots.mjs`: capturas de página completa (Home, Simulaciones, Minijuegos, menú de laboratorio),
  que son las que sirven para animar un scroll real dentro del marco del teléfono.
- `explore4.mjs` / `explore5.mjs`: navegación por texto (`click('Simulaciones')`) para llegar a cada pantalla.

Regla: **todo lo que se muestre de la app sale de estas capturas**, nunca de una recreación a mano.

## 4. Formato y resolución

- **Master: vertical 1080x1920 a 30 fps** (TikTok/Reels). Es el formato en el que se compone.
- **Piloto: 540x960**, según `AGENTS.md` §1: el piloto sale de escalar el master, no de componer otro layout.
- Texto dentro del área segura: `x` 132–948, `y` 300–1248 (el borde inferior de TikTok se come los últimos
  672 px). El `check` de Hyperframes lo verifica y avisa si algo se sale.
- El video dura 15–25 s. La corrida de referencia: 19,5 s.

## 5. Correr `/brag`

Dentro del repo, `/brag` (o `/brag-slim` si el agente lo pide). Deja en `brag-output/`:

```
brag-plan.md            el plan creativo y el storyboard
composition-brief.md    el brief que recibe Hyperframes
composition/            la composición (index.html + compositions/*.html + assets/)
brag.mp4                el video
brag.jpg                el póster (cuadro 0 del video)
share-copy.txt          la frase para publicar
```

`brag-output/` no se versiona.

El único gate antes de renderizar es:

```bash
cd brag-output/composition && npx hyperframes check
```

Render (si tarda más que un comando de bash, en segundo plano):

```bash
npx hyperframes render --background -q delivery -o ../brag.mp4 .
```

## 6. Qué archivos del repo se usan y cuáles no

**Se usan**

| Archivo | Para qué |
|---|---|
| `assets/logo-paesx-arcade.svg` | el logo pixel-art del Arcade, en el hook y en el cierre |
| `assets/cta-juega-ahora.svg` | CTA de la marca (relleno oscuro: sirve sobre fondo claro, no sobre el negro) |
| `assets/chiptune-16bit.m4a` | música real del Arcade; se recorta a 20 s y se normaliza a −16 LUFS |
| `vendor/gsap.min.js` | el runtime de animación que usa la composición (copiado a `composition/assets/vendor/`) |
| `refs/latent-spaces_brag/skills/brag/assets/sfx/` | los SFX de brag (`ui/`, `interface/`) |

**No se usan para esto**

- `lab/pilot*`, `lab/bench-ae`, `lab/reel-ww1`: pilotos del laboratorio, con su propio renderer
  (`refs/Vincentwei1021_mg-styles-15/harness/render.mjs`). `/brag` no los toca ni los necesita.
- `scripts/audit-render.mjs`, `scripts/safe-area-probe.mjs`, `scripts/motion-struct.mjs`: gates del
  laboratorio, no de brag.
- `bpm.py`, `bpm2.py`: medición de tempo de los pilotos viejos.


## 7. Qué sale de la máquina (leer antes de grabar el producto)

El render de `/brag` con Hyperframes es **local**: Chrome headless y ffmpeg corren en la máquina y el MP4
se escribe en disco. En ese camino **ni los cuadros ni el HTML se suben a ningún lado**. Verificado en la
corrida del 29 de diciembre sobre el build del Arcade: el comando fue `hyperframes render`, que usa
`puppeteer-core` + `chrome-headless-shell` + `ffmpeg` locales. La subida a la nube es otro comando
(`hyperframes cloud`), que no se usó.

Lo que sí sale a internet en una corrida normal:

| Qué | A dónde | Qué manda |
|---|---|---|
| Telemetría de Hyperframes | `us.i.posthog.com` | nombre del comando, versión del CLI, SO, arquitectura, CPU, memoria, duración, resultado del gate y un hash de la composición. **No** manda HTML, cuadros, rutas ni texto de la composición (los errores se redactan antes de enviarse). |
| `chrome-headless-shell` | CDN de Google/HeyGen | solo descarga, la primera vez |
| Fuentes | Google Fonts | solo descarga de las familias que usa la composición |
| Chequeo de versión | `static.heygen.ai` | solo consulta |

**Reglas para el próximo agente:**

1. Telemetría apagada siempre: `npx hyperframes telemetry disable`, o `HYPERFRAMES_NO_TELEMETRY=1` en el
   entorno. `npm run brag:install` ya la deja apagada.
2. **Nunca** `hyperframes cloud`, `hyperframes share` ni `hyperframes publish` con builds del producto:
   esos tres sí suben la composición y el video a la nube de HeyGen (`api.heygen.com`).
3. Si se quiere tráfico cero, `/brag-slim` no usa Hyperframes en absoluto: el agente arma el video con
   Chrome y ffmpeg. Cuesta más trabajo y no tiene el gate `check`.

## 8. La corrida de referencia (29 de diciembre, 2026)

- Build: `c95bfde` del Arcade, servida en `http://127.0.0.1:4173/`.
- Video: 19,5 s, 1080x1920, 30 fps, 585 cuadros. Música: `chiptune-16bit` recortado, −16 LUFS.
- Escenas: hook (180 desafíos, contador) → Home con scroll real → simulación de pH → minijuegos → cierre
  con logo y URL.
- `npx hyperframes check`: verde.
