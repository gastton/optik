// Ubicación del armazón sobre la cara, en el espacio de la "cara canónica" de MediaPipe.
//
// Ese espacio está en centímetros: x hacia la derecha de la imagen, y hacia arriba y z hacia
// la cámara. La matriz de pose del Face Landmarker lo lleva al espacio de la cámara, así que
// el armazón se modela una sola vez con sus medidas reales y la matriz hace el resto.
import type { Vec3 } from './mat4';

/**
 * Puntos de canonical_face_model.obj (mediapipe/modules/face_geometry/data), en cm.
 * Los ojos son el promedio de sus comisuras (33/133 y 263/362).
 */
export const CANONICAL_FACE = {
  /** Punto 168: puente nasal, entre los ojos. Ancla del armazón. */
  bridge: [0, 3.271027, 5.236015] as Vec3,
  eyeY: 2.624618,
  eyeZ: 3.465663,
  /** Puntos 234/454: costados de la cara, por donde pasan las patillas. */
  temple: [7.664182, 0.673132, -2.435867] as Vec3,
  /** Distancia entre los centros de los ojos de la cara canónica. */
  ipdMm: 63.02291,
} as const;

/** Distancia entre pupilas promedio de un adulto. */
export const AVERAGE_IPD_MM = 63;

/** Ajuste fino por armazón; los valores por defecto sirven para la mayoría. */
export interface FrameFit {
  /** Fracción desde arriba de la imagen del frente donde cae la línea de los ojos. */
  ancla_y: number;
  /** Fracción desde arriba de la imagen del frente donde está la bisagra. */
  bisagra_y: number;
  /** Distancia del frente por delante del puente nasal, en cm. */
  z_cm: number;
  /** Corrimiento vertical extra, en cm. */
  y_cm: number;
}

export const DEFAULT_FIT: FrameFit = { ancla_y: 0.5, bisagra_y: 0.3, z_cm: 0.76, y_cm: 0 };

export interface FrameSpec {
  ancho_mm: number;
  patilla_mm: number;
  /** Alto / ancho de la imagen del frente. */
  aspect: number;
  ajuste?: Partial<FrameFit>;
}

export interface FrameGeometry {
  /** Esquinas del frente: arriba-izq, arriba-der, abajo-der, abajo-izq. */
  front: [Vec3, Vec3, Vec3, Vec3];
  /** Centro de la línea de los ojos sobre el frente. */
  center: Vec3;
  hinges: [Vec3, Vec3];
  templeEnds: [Vec3, Vec3];
  /** Ancho del frente en cm de la cara canónica. */
  widthCm: number;
}

/**
 * Factor para pasar mm del armazón a cm de la cara canónica.
 * Con la distancia entre pupilas promedio (63 mm) es casi exactamente 0,1; si se conoce la
 * distancia real de la persona, el armazón se agranda o achica en proporción.
 */
export function mmToCanonicalCm(ipdMm = AVERAGE_IPD_MM): number {
  if (!(ipdMm > 0)) throw new RangeError('La distancia entre pupilas tiene que ser positiva');
  return CANONICAL_FACE.ipdMm / ipdMm / 10;
}

/** Geometría del armazón en la cara canónica, anclada en el puente nasal. */
export function frameGeometry(spec: FrameSpec, ipdMm = AVERAGE_IPD_MM): FrameGeometry {
  if (!(spec.ancho_mm > 0 && spec.patilla_mm > 0 && spec.aspect > 0)) {
    throw new RangeError('Las medidas del armazón tienen que ser positivas');
  }
  const fit = { ...DEFAULT_FIT, ...spec.ajuste };
  const k = mmToCanonicalCm(ipdMm);
  const w = spec.ancho_mm * k;
  const h = w * spec.aspect;
  const [bx, , bz] = CANONICAL_FACE.bridge;

  const z = bz + fit.z_cm;
  const eyeY = CANONICAL_FACE.eyeY + fit.y_cm;
  const top = eyeY + h * fit.ancla_y;
  const bottom = top - h;
  const left = bx - w / 2;
  const right = bx + w / 2;

  // Bisagras un poco hacia adentro del borde; patillas hacia los costados de la cara.
  const hingeX = w / 2 - 0.15;
  const hingeY = top - h * fit.bisagra_y;
  const length = spec.patilla_mm * k;
  const [tx, ty, tz] = CANONICAL_FACE.temple;
  const hinges: [Vec3, Vec3] = [
    [bx - hingeX, hingeY, z],
    [bx + hingeX, hingeY, z],
  ];
  const templeEnds = hinges.map(([hx, hy, hz], i) => {
    const side = i === 0 ? -1 : 1;
    // Pasan 3 mm por fuera de la cara a la altura de la sien.
    const d: Vec3 = [bx + side * (tx + 0.3) - hx, ty - hy, tz - hz];
    const n = Math.hypot(...d);
    return [hx + (d[0] / n) * length, hy + (d[1] / n) * length, hz + (d[2] / n) * length];
  }) as [Vec3, Vec3];

  return {
    front: [
      [left, top, z],
      [right, top, z],
      [right, bottom, z],
      [left, bottom, z],
    ],
    center: [bx, eyeY, z],
    hinges,
    templeEnds,
    widthCm: w,
  };
}

/** Campo visual vertical de la cámara que asume la geometría facial de MediaPipe. */
export const MEDIAPIPE_FOV_Y_DEG = 63;

/**
 * Proyecta un punto del espacio de la cámara (cm, la cámara mira hacia -z) a coordenadas de
 * imagen normalizadas: (0, 0) arriba a la izquierda y (1, 1) abajo a la derecha.
 * Devuelve `null` si el punto queda detrás de la cámara.
 */
export function projectToImage(
  [x, y, z]: Vec3,
  aspect: number,
  fovYDeg = MEDIAPIPE_FOV_Y_DEG,
): [number, number] | null {
  if (z >= 0) return null;
  const f = 1 / Math.tan((fovYDeg * Math.PI) / 360);
  const ndcX = ((f / aspect) * x) / -z;
  const ndcY = (f * y) / -z;
  return [(ndcX + 1) / 2, (1 - ndcY) / 2];
}
