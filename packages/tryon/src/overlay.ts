// Dibuja los puntos de la cara sobre un canvas del mismo tamaño que el video.
import { LANDMARK_COUNT } from './protocol';

/** Lo mínimo que usamos de `CanvasRenderingContext2D`. */
export type Ctx2D = Pick<
  CanvasRenderingContext2D,
  'clearRect' | 'beginPath' | 'rect' | 'fill' | 'fillStyle'
>;

export interface OverlayOptions {
  color?: string;
  /** Lado de cada punto en píxeles. */
  size?: number;
}

/** Dibuja los puntos (x, y normalizados a 0..1) y devuelve cuántos dibujó. */
export function drawLandmarks(
  ctx: Ctx2D,
  landmarks: Float32Array | null,
  width: number,
  height: number,
  { color = '#3ee6c4', size = 2 }: OverlayOptions = {},
): number {
  ctx.clearRect(0, 0, width, height);
  if (!landmarks) return 0;
  const n = Math.min(Math.floor(landmarks.length / 3), LANDMARK_COUNT);
  const half = size / 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = (landmarks[i * 3] as number) * width;
    const y = (landmarks[i * 3 + 1] as number) * height;
    ctx.rect(x - half, y - half, size, size);
  }
  ctx.fill();
  return n;
}
