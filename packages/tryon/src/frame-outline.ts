// Contorno del armazón proyectado sobre la imagen. Sirve para verificar pose, escala y suavizado
// antes de tener el render 2.5D (OPK-13), y queda como vista de depuración.
import type { FrameGeometry } from './fit';
import { projectToImage } from './fit';
import { transformPoint, type Vec3 } from './mat4';

export type Point2D = [number, number];

export interface ProjectedFrame {
  front: [Point2D, Point2D, Point2D, Point2D];
  center: Point2D;
  temples: [[Point2D, Point2D], [Point2D, Point2D]];
}

/**
 * Lleva la geometría del armazón (cara canónica) a la imagen con la matriz de pose.
 * Devuelve coordenadas normalizadas 0..1, o `null` si algún punto queda detrás de la cámara.
 */
export function projectFrame(
  geometry: FrameGeometry,
  poseMatrix: readonly number[],
  aspect: number,
): ProjectedFrame | null {
  const p = (v: Vec3) => projectToImage(transformPoint(poseMatrix, v), aspect);
  const [f0, f1, f2, f3] = geometry.front;
  const tl = p(f0);
  const tr = p(f1);
  const br = p(f2);
  const bl = p(f3);
  const center = p(geometry.center);
  const h0 = p(geometry.hinges[0]);
  const h1 = p(geometry.hinges[1]);
  const e0 = p(geometry.templeEnds[0]);
  const e1 = p(geometry.templeEnds[1]);
  if (!tl || !tr || !br || !bl || !center || !h0 || !h1 || !e0 || !e1) return null;
  return {
    front: [tl, tr, br, bl],
    center,
    temples: [
      [h0, e0],
      [h1, e1],
    ],
  };
}

export type OutlineCtx = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'stroke' | 'strokeStyle' | 'lineWidth'
>;

export interface OutlineOptions {
  color?: string;
  lineWidth?: number;
}

/** Dibuja el frente y las patillas proyectados sobre un canvas de `width` × `height`. */
export function drawFrameOutline(
  ctx: OutlineCtx,
  frame: ProjectedFrame,
  width: number,
  height: number,
  { color = '#ff5a36', lineWidth = 3 }: OutlineOptions = {},
): void {
  // Sin arrays intermedios: esto corre en cada cuadro.
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  const [tl, tr, br, bl] = frame.front;
  ctx.moveTo(tl[0] * width, tl[1] * height);
  ctx.lineTo(tr[0] * width, tr[1] * height);
  ctx.lineTo(br[0] * width, br[1] * height);
  ctx.lineTo(bl[0] * width, bl[1] * height);
  ctx.closePath();
  for (const [from, to] of frame.temples) {
    ctx.moveTo(from[0] * width, from[1] * height);
    ctx.lineTo(to[0] * width, to[1] * height);
  }
  // Cruz chica en el centro de la línea de los ojos.
  const cx = frame.center[0] * width;
  const cy = frame.center[1] * height;
  ctx.moveTo(cx - 6, cy);
  ctx.lineTo(cx + 6, cy);
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx, cy + 6);
  ctx.stroke();
}
