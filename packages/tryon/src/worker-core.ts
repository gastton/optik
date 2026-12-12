// Lógica del worker de seguimiento, separada de MediaPipe para poder testearla.
import { LANDMARK_COUNT, type Delegate, type FromWorker, type ToWorker } from './protocol';

export type RunningMode = 'VIDEO' | 'IMAGE';

interface Point {
  x: number;
  y: number;
  z: number;
}

export interface LandmarkerResult {
  faceLandmarks?: Point[][];
  facialTransformationMatrixes?: { data: number[] }[];
}

/** Lo mínimo que usamos de `FaceLandmarker`. */
export interface Landmarker {
  detectForVideo(image: ImageBitmap, timestamp: number): LandmarkerResult;
  detect(image: ImageBitmap): LandmarkerResult;
  setOptions(options: { runningMode: RunningMode }): Promise<void>;
}

export interface CoreDeps {
  createLandmarker(options: {
    wasmPath: string;
    modelPath: string;
    delegate: Delegate;
  }): Promise<Landmarker>;
  now(): number;
  warn?(message: string, error: unknown): void;
}

export interface Reply {
  message: FromWorker;
  transfer: Transferable[];
}

export function packLandmarks(points: Point[]): Float32Array {
  const out = new Float32Array(LANDMARK_COUNT * 3);
  const n = Math.min(points.length, LANDMARK_COUNT);
  for (let i = 0; i < n; i++) {
    const p = points[i] as Point;
    out[i * 3] = p.x;
    out[i * 3 + 1] = p.y;
    out[i * 3 + 2] = p.z;
  }
  return out;
}

export function createTrackerCore(deps: CoreDeps) {
  let landmarker: Landmarker | null = null;
  let mode: RunningMode = 'VIDEO';
  let lastTs = 0;

  async function init(msg: Extract<ToWorker, { type: 'init' }>): Promise<Delegate> {
    const { wasmPath, modelPath, delegate } = msg;
    try {
      landmarker = await deps.createLandmarker({ wasmPath, modelPath, delegate });
      return delegate;
    } catch (err) {
      if (delegate !== 'GPU') throw err;
      // Hay equipos (y navegadores) sin WebGL en workers: se reintenta en CPU.
      deps.warn?.('GPU no disponible en el worker, uso CPU', err);
      landmarker = await deps.createLandmarker({ wasmPath, modelPath, delegate: 'CPU' });
      return 'CPU';
    }
  }

  async function setMode(lm: Landmarker, next: RunningMode) {
    if (next === mode) return;
    await lm.setOptions({ runningMode: next });
    mode = next;
  }

  function detect(lm: Landmarker, bitmap: ImageBitmap, ts: number, still: boolean): Reply {
    const t0 = deps.now();
    let result: LandmarkerResult;
    if (still) {
      result = lm.detect(bitmap);
    } else {
      // MediaPipe exige timestamps estrictamente crecientes en modo video.
      lastTs = Math.max(lastTs + 1, Math.round(ts));
      result = lm.detectForVideo(bitmap, lastTs);
    }
    const { width, height } = bitmap;
    bitmap.close();

    const points = result.faceLandmarks?.[0];
    const matrix = result.facialTransformationMatrixes?.[0]?.data;
    const ms = deps.now() - t0;
    if (!points || points.length === 0) {
      return {
        message: {
          type: 'result',
          found: false,
          landmarks: null,
          matrix: null,
          width,
          height,
          ms,
          still,
        },
        transfer: [],
      };
    }
    const landmarks = packLandmarks(points);
    return {
      message: {
        type: 'result',
        found: true,
        landmarks,
        matrix: matrix ? Array.from(matrix) : null,
        width,
        height,
        ms,
        still,
      },
      transfer: [landmarks.buffer],
    };
  }

  async function handle(msg: ToWorker): Promise<Reply> {
    try {
      if (msg.type === 'init') {
        const delegate = await init(msg);
        return { message: { type: 'ready', delegate }, transfer: [] };
      }
      if (!landmarker) throw new Error('El seguimiento facial todavía no está listo');
      const still = msg.type === 'image';
      await setMode(landmarker, still ? 'IMAGE' : 'VIDEO');
      return detect(landmarker, msg.bitmap, msg.type === 'frame' ? msg.ts : 0, still);
    } catch (err) {
      if (msg.type !== 'init') msg.bitmap.close();
      const message = err instanceof Error ? err.message : String(err);
      return { message: { type: 'error', message }, transfer: [] };
    }
  }

  return { handle };
}
