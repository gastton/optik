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
  const front = geometry.front.map(p);
  const center = p(geometry.center);
  const hinges = geometry.hinges.map(p);
  const ends = geometry.templeEnds.map(p);
  const all = [...front, center, ...hinges, ...ends];
  if (all.some((pt) => pt === null)) return null;
  const [h0, h1] = hinges as [Point2D, Point2D];
  const [e0, e1] = ends as [Point2D, Point2D];
  return {
    front: front as ProjectedFrame['front'],
    center: center as Point2D,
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
  const px = ([x, y]: Point2D): Point2D => [x * width, y * height];
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  frame.front.forEach((pt, i) => {
    const [x, y] = px(pt);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  for (const [from, to] of frame.temples) {
    ctx.moveTo(...px(from));
    ctx.lineTo(...px(to));
  }
  // Cruz chica en el centro de la línea de los ojos.
  const [cx, cy] = px(frame.center);
  ctx.moveTo(cx - 6, cy);
  ctx.lineTo(cx + 6, cy);
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx, cy + 6);
  ctx.stroke();
}
