// Pose de la cabeza a partir de la matriz de MediaPipe, suavizada con One Euro.
import {
  alignHemisphere,
  compose,
  decompose,
  normalizeQuat,
  rotateVector,
  type Mat4,
  type Quat,
  type Transform,
  type Vec3,
} from './mat4';
import { OneEuro, OneEuroVec, type OneEuroParams } from './one-euro';

export interface HeadAngles {
  /** Giro a los costados en radianes; positivo hacia +x de la cámara. */
  yaw: number;
  /** Cabeceo en radianes; positivo mirando hacia arriba. */
  pitch: number;
  /** Inclinación lateral en radianes. */
  roll: number;
}

/**
 * Ángulos de la cabeza a partir de su rotación. La cara canónica mira hacia +z (la cámara),
 * con +y hacia arriba: se miden la dirección de la nariz y la del eje vertical de la cara.
 */
export function headAngles(q: Quat): HeadAngles {
  const [fx, fy, fz] = rotateVector(q, [0, 0, 1]);
  const [ux, uy] = rotateVector(q, [0, 1, 0]);
  return {
    yaw: Math.atan2(fx, fz),
    pitch: Math.atan2(fy, Math.hypot(fx, fz)),
    roll: Math.atan2(-ux, uy),
  };
}

export interface PoseSmootherOptions {
  position?: OneEuroParams;
  rotation?: OneEuroParams;
  scale?: OneEuroParams;
  /** Si pasa más que esto sin cara, se arranca de cero en vez de "deslizar" desde la pose vieja. */
  maxGapSeconds?: number;
}

export interface SmoothedPose extends Transform {
  matrix: Mat4;
}

// Valores del spike, ajustados a ojo con cámara real (posición en cm, rotación en cuaternión).
export const DEFAULT_SMOOTHING = {
  // beta alto + dCutoff 1,5: en movimiento el filtro se abre enseguida (unos 25 ms de retraso a
  // 60°/s, antes unos 70 ms) y quieto sigue filtrando el temblor (menos de 1 mm).
  position: { minCutoff: 1, beta: 0.5, dCutoff: 1.5 },
  rotation: { minCutoff: 1.5, beta: 5, dCutoff: 1.5 },
  scale: { minCutoff: 0.5, beta: 0 },
} as const satisfies Record<string, OneEuroParams>;

export class PoseSmoother {
  readonly #pos: OneEuroVec;
  readonly #rot: OneEuroVec;
  readonly #scale: OneEuro;
  readonly #maxGap: number;
  #lastQ: Quat | null = null;
  #lastT: number | null = null;

  constructor({
    position = DEFAULT_SMOOTHING.position,
    rotation = DEFAULT_SMOOTHING.rotation,
    scale = DEFAULT_SMOOTHING.scale,
    maxGapSeconds = 0.5,
  }: PoseSmootherOptions = {}) {
    this.#pos = new OneEuroVec(3, position);
    this.#rot = new OneEuroVec(4, rotation);
    this.#scale = new OneEuro(scale);
    this.#maxGap = maxGapSeconds;
  }

  reset(): void {
    this.#pos.reset();
    this.#rot.reset();
    this.#scale.reset();
    this.#lastQ = null;
    this.#lastT = null;
  }

  /** Suaviza la matriz de MediaPipe medida en `tSeconds`. */
  update(matrix: readonly number[], tSeconds: number): SmoothedPose {
    if (this.#lastT !== null && tSeconds - this.#lastT > this.#maxGap) this.reset();
    this.#lastT = tSeconds;

    const raw = decompose(matrix);
    const q = alignHemisphere(raw.quaternion, this.#lastQ);
    const position = this.#pos.filter(raw.position, tSeconds) as Vec3;
    const quaternion = normalizeQuat(this.#rot.filter(q, tSeconds));
    const scale = this.#scale.filter(raw.scale, tSeconds);
    this.#lastQ = quaternion;
    return { position, quaternion, scale, matrix: compose({ position, quaternion, scale }) };
  }
}
