// Mensajes entre el hilo principal y el worker de seguimiento facial.

/** Cantidad de puntos de la malla de MediaPipe Face Landmarker (468 de la cara + 10 del iris). */
export const LANDMARK_COUNT = 478;

export type Delegate = 'GPU' | 'CPU';

/** Rutas absolutas a los archivos de MediaPipe, servidos desde el mismo origen. */
export interface TrackerAssets {
  /** Carpeta con `vision_wasm_module_internal.{js,wasm}`. */
  wasmPath: string;
  /** Archivo `face_landmarker.task`. */
  modelPath: string;
}

export type ToWorker =
  | ({ type: 'init'; delegate: Delegate } & TrackerAssets)
  | { type: 'frame'; bitmap: ImageBitmap; ts: number }
  | { type: 'image'; bitmap: ImageBitmap };

export interface Detection {
  found: boolean;
  /** `LANDMARK_COUNT` puntos como x, y, z intercalados; x e y normalizados a 0..1. */
  landmarks: Float32Array | null;
  /** Matriz 4x4 (column-major) de la cara canónica, en cm, al espacio de la cámara. */
  matrix: number[] | null;
  width: number;
  height: number;
  /** Tiempo de inferencia en milisegundos. */
  ms: number;
  /** `true` si vino de una imagen fija (modo foto). */
  still: boolean;
}

export type FromWorker =
  | { type: 'ready'; delegate: Delegate }
  | ({ type: 'result' } & Detection)
  | { type: 'error'; message: string };
