// Copia el runtime WASM de MediaPipe y descarga el modelo Face Landmarker a la carpeta pública
// de la app (por defecto apps/web/public/mediapipe). Así todo se sirve desde el mismo origen
// y se carga recién al abrir el probador.
//
// Uso: node packages/tryon/scripts/setup-assets.mjs [carpeta-destino]
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, '../../../apps/web/public/mediapipe'));
const require = createRequire(import.meta.url);

// Modelo fijado por hash: si Google lo cambia, el build falla en vez de usar otro sin avisar.
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const MODEL_SHA256 = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff';
const modelPath = join(out, 'face_landmarker.task');

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// Solo la variante "module" del runtime: es la que usa el worker (module worker).
mkdirSync(join(out, 'wasm'), { recursive: true });
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  copyFileSync(require.resolve(`@mediapipe/tasks-vision/${f}`), join(out, 'wasm', f));
}

if (existsSync(modelPath) && sha256(readFileSync(modelPath)) !== MODEL_SHA256) {
  console.warn(
    '[mediapipe] El modelo local no coincide con el hash esperado; se descarga de nuevo.',
  );
  rmSync(modelPath);
}

if (!existsSync(modelPath)) {
  console.log('[mediapipe] Descargando el modelo Face Landmarker…');
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`No se pudo descargar el modelo: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const hash = sha256(buf);
  if (hash !== MODEL_SHA256)
    throw new Error(`El modelo descargado no coincide con el hash esperado (${hash}).`);
  writeFileSync(`${modelPath}.tmp`, buf);
  renameSync(`${modelPath}.tmp`, modelPath);
}

console.log(`[mediapipe] Archivos listos en ${out}`);
