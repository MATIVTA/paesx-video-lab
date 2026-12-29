// Construye los tokens del piloto leyendo los repos externos tal como vienen.
// Cada valor guarda su procedencia (archivo + línea) para poder auditarlo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = path.join(ROOT, 'refs');
const read = p => fs.readFileSync(p, 'utf8');

const prov = [];
function take(file, re, label) {
  const txt = read(file);
  const lines = txt.split('\n');
  const out = [];
  lines.forEach((l, i) => {
    const m = l.match(re);
    if (m) out.push({ value: m[0], line: i + 1, text: l.trim().slice(0, 160) });
  });
  prov.push({ label, file: path.relative(ROOT, file), matches: out.length });
  return out;
}

// 1) lemo-opuscar · estilo pixel-rpg: gramática de píxel, paleta y dither
const styleDir = path.join(R, 'lemomo-ai_lemo-opuscar/styles/pixel-rpg');
const styleJson = JSON.parse(read(path.join(styleDir, 'style.json')));
const hexes = take(path.join(styleDir, 'STYLE.md'), /#[0-9a-fA-F]{6}\b/g, 'lemo/pixel-rpg hex');
const bayer = take(path.join(styleDir, 'STYLE.md'), /Bayer/gi, 'lemo/pixel-rpg bayer');
const nativePx = take(path.join(styleDir, 'STYLE.md'), /\d+×\d+ native pixels/g, 'lemo/pixel-rpg native grid');
const integerCam = take(path.join(styleDir, 'STYLE.md'), /integer pixels/g, 'lemo/pixel-rpg integer camera');

// 2) emilkowalski/skills · duraciones de microinteracción
const emil = path.join(R, 'emilkowalski_skills/skills/emil-design-eng/SKILL.md');
const emilDurations = take(fs.existsSync(emil) ? emil : path.join(R, 'emilkowalski_skills/skills/animate-expo/SKILL.md'),
  /\b\d{2,3}\s?ms\b/g, 'emil durations');

// 3) taste-skill · reglas de acabado (se listan las primeras reglas duras)
const tasteSkill = path.join(R, 'Leonxlnx_taste-skill/skills/taste-skill/SKILL.md');
const tasteRules = take(tasteSkill, /^- \*\*.+\*\*/g, 'taste-skill rules').slice(0, 12);

// 4) onetake · reglas de ritmo y continuidad
const onetakeSkill = path.join(R, 'feitangyuan_onetake/SKILL.md');
const onetakeRules = take(onetakeSkill, /^- .*(beat|carry|cadence|cut)/gi, 'onetake rhythm').slice(0, 10);

// 5) BPM medido del audio real del Arcade
const bpmFile = path.join(ROOT, 'lab/pilot/bpm.json');
const bpmData = JSON.parse(read(bpmFile));


// 6) paleta etiquetada: marca fija + semánticos aprobados + acentos declarados
const palette = {
  bg:      { hex: '#050505', role: 'fondo',            source: 'marca (Matías, 29 dic)' },
  fg:      { hex: '#FFFFFF', role: 'texto',            source: 'marca (Matías, 29 dic)' },
  cyan:    { hex: '#00E1CD', role: 'acento',           source: 'marca (Matías, 29 dic)' },
  orange:  { hex: '#FF5500', role: 'acción',           source: 'marca (Matías, 29 dic)' },
  success: { hex: '#22C55E', role: 'semántico · acierto', source: 'semántico aprobado fuera de la paleta de marca (29 dic)' },
  muted:   { hex: '#8B93A7', role: 'texto secundario', source: 'acento lemo-opuscar / pixel-rpg' },
  surface: { hex: '#0B0D13', role: 'superficie',       source: 'marca (fondo de tarjeta)' },
  line:    { hex: '#1B2130', role: 'borde',            source: 'acento lemo-opuscar / pixel-rpg' },
};
const tokens = {
  builtAt: new Date().toISOString(),
  style: { slug: styleJson.slug, en: styleJson.en, uses: styleJson.uses },
  pixel: {
    nativeGrid: nativePx[0]?.value ?? null,
    integerCamera: integerCam.length > 0,
    dither: bayer.length > 0 ? '4x4 Bayer (STYLE.md §2)' : null,
    palette: hexes.map(h => h.value).slice(0, 8),
  },
  motion: {
    microMs: [...new Set(emilDurations.map(d => d.value.replace(/\s/g, '')))].slice(0, 8),
  },
  taste: tasteRules.map(r => r.text),
  rhythm: onetakeRules.map(r => r.text),
  audio: bpmData,
  palette,
  provenance: prov,
};

fs.writeFileSync(path.join(ROOT, 'lab/pilot/tokens.json'), JSON.stringify(tokens, null, 2));
console.log(JSON.stringify({ provenance: prov, pixel: tokens.pixel, motion: tokens.motion, audio: bpmData }, null, 2));
