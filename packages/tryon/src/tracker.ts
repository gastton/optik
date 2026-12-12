// Cliente del worker de seguimiento desde el hilo principal.
// Manda un cuadro por vez: si el worker está ocupado, el cuadro se descarta en vez de encolarse.
import type { Delegate, Detection, FromWorker, ToWorker, TrackerAssets } from './protocol';

/** Lo mínimo que usamos de `Worker`, para poder testear sin navegador. */
export interface WorkerLike {
  postMessage(message: ToWorker, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent<FromWorker>) => void) | null;
  /** El navegador lo emite si el script del worker no carga o lanza sin capturar. */
  onerror: ((event: Event) => void) | null;
  terminate(): void;
}

export function createTrackerWorker(): WorkerLike {
  return new Worker(new URL('./tracker.worker.ts', import.meta.url), {
    type: 'module',
  }) as WorkerLike;
}

export class FaceTracker {
  #worker: WorkerLike;
  #ready: Promise<Delegate> | null = null;
  #pending: { resolve(d: Detection): void; reject(e: Error): void } | null = null;
  #onReady: { resolve(d: Delegate): void; reject(e: Error): void } | null = null;
  /** Motivo por el que el worker ya no se puede usar (caído o detenido). */
  #dead: Error | null = null;

  constructor(worker: WorkerLike) {
    this.#worker = worker;
    this.#worker.onmessage = ({ data }) => this.#receive(data);
    this.#worker.onerror = (event) => {
      // ErrorEvent trae un mensaje; un Event simple (por ejemplo, 404 del script) no.
      const msg = 'message' in event && typeof event.message === 'string' ? event.message : '';
      const detail = msg ? `: ${msg}` : '';
      this.#shutdown(new Error(`No se pudo cargar el seguimiento facial${detail}`));
    };
  }

  /** Carga el modelo. Intenta con GPU y el worker cae a CPU si no puede. */
  start(assets: TrackerAssets, delegate: Delegate = 'GPU'): Promise<Delegate> {
    if (this.#dead) return Promise.reject(this.#dead);
    this.#ready ??= new Promise<Delegate>((resolve, reject) => {
      this.#onReady = { resolve, reject };
      this.#worker.postMessage({ type: 'init', delegate, ...assets }, []);
    });
    return this.#ready;
  }

  get busy(): boolean {
    return this.#pending !== null;
  }

  /** Detecta en un cuadro de video. Devuelve `null` (y cierra el bitmap) si hay uno en curso. */
  detectFrame(bitmap: ImageBitmap, ts: number): Promise<Detection> | null {
    return this.#send({ type: 'frame', bitmap, ts }, bitmap);
  }

  /** Detecta en una imagen fija (modo foto). */
  detectImage(bitmap: ImageBitmap): Promise<Detection> | null {
    return this.#send({ type: 'image', bitmap }, bitmap);
  }

  stop(): void {
    this.#shutdown(new Error('El seguimiento facial se detuvo'));
  }

  /** Termina el worker y rechaza todo lo pendiente; después de esto el tracker no se reusa. */
  #shutdown(err: Error) {
    if (this.#dead) return;
    this.#dead = err;
    this.#worker.terminate();
    this.#pending?.reject(err);
    this.#onReady?.reject(err);
    this.#pending = null;
    this.#onReady = null;
  }

  #send(message: ToWorker, bitmap: ImageBitmap): Promise<Detection> | null {
    if (this.#dead) {
      bitmap.close();
      return Promise.reject(this.#dead);
    }
    if (this.#pending) {
      bitmap.close();
      return null;
    }
    return new Promise<Detection>((resolve, reject) => {
      this.#pending = { resolve, reject };
      this.#worker.postMessage(message, [bitmap]);
    });
  }

  #receive(data: FromWorker) {
    if (data.type === 'ready') {
      this.#onReady?.resolve(data.delegate);
      this.#onReady = null;
      return;
    }
    if (data.type === 'error') {
      const err = new Error(data.message);
      if (this.#onReady) {
        this.#onReady.reject(err);
        this.#onReady = null;
        this.#ready = null;
      }
      this.#pending?.reject(err);
      this.#pending = null;
      return;
    }
    const pending = this.#pending;
    this.#pending = null;
    pending?.resolve({
      found: data.found,
      landmarks: data.landmarks,
      matrix: data.matrix,
      width: data.width,
      height: data.height,
      ms: data.ms,
      still: data.still,
    });
  }
}
