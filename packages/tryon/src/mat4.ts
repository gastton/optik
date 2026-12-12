// Álgebra mínima de matrices 4x4 en column-major (el formato de MediaPipe y de WebGL/Three.js):
// el elemento de la fila r y la columna c está en m[c * 4 + r].

export type Vec3 = [number, number, number];
/** Cuaternión unitario como [x, y, z, w]. */
export type Quat = [number, number, number, number];
export type Mat4 = number[];

export interface Transform {
  position: Vec3;
  quaternion: Quat;
  /** Escala uniforme (la de MediaPipe lo es; si no, se promedia). */
  scale: number;
}

const at = (m: readonly number[], i: number) => m[i] as number;

/** Separa una matriz afín en traslación, rotación y escala uniforme. */
export function decompose(m: readonly number[]): Transform {
  if (m.length !== 16) throw new RangeError('La matriz tiene que tener 16 elementos');
  const sx = Math.hypot(at(m, 0), at(m, 1), at(m, 2));
  const sy = Math.hypot(at(m, 4), at(m, 5), at(m, 6));
  const sz = Math.hypot(at(m, 8), at(m, 9), at(m, 10));
  if (!(sx > 0 && sy > 0 && sz > 0)) throw new RangeError('La matriz no tiene escala válida');
  const r = [
    [at(m, 0) / sx, at(m, 4) / sy, at(m, 8) / sz],
    [at(m, 1) / sx, at(m, 5) / sy, at(m, 9) / sz],
    [at(m, 2) / sx, at(m, 6) / sy, at(m, 10) / sz],
  ] as const;
  return {
    position: [at(m, 12), at(m, 13), at(m, 14)],
    quaternion: quatFromRotation(r),
    scale: (sx + sy + sz) / 3,
  };
}

type Row = readonly [number, number, number];

/** Cuaternión a partir de una matriz de rotación 3x3 (método de Shepperd). */
export function quatFromRotation(r: readonly [Row, Row, Row]): Quat {
  const [[m00, m01, m02], [m10, m11, m12], [m20, m21, m22]] = r;
  const trace = m00 + m11 + m22;
  let q: Quat;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s];
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
  }
  return normalizeQuat(q);
}

export function normalizeQuat(q: readonly number[]): Quat {
  const [x = 0, y = 0, z = 0, w = 1] = q;
  const n = Math.hypot(x, y, z, w);
  if (!(n > 0)) return [0, 0, 0, 1];
  return [x / n, y / n, z / n, w / n];
}

/**
 * q y -q son la misma rotación. Para filtrar componente a componente hay que mantener
 * el mismo hemisferio que la muestra anterior; si no, el filtro "pasa por el medio" y salta.
 */
export function alignHemisphere(q: Quat, reference: Quat | null): Quat {
  if (!reference) return q;
  const dot = q[0] * reference[0] + q[1] * reference[1] + q[2] * reference[2] + q[3] * reference[3];
  return dot < 0 ? [-q[0], -q[1], -q[2], -q[3]] : q;
}

/** Cuaternión de un giro de `angle` radianes alrededor de un eje unitario. */
export function axisAngle([x, y, z]: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
}

/** Arma la matriz column-major de traslación · rotación · escala uniforme. */
export function compose({ position, quaternion, scale }: Transform): Mat4 {
  const [x, y, z, w] = normalizeQuat(quaternion);
  const [x2, y2, z2] = [x + x, y + y, z + z];
  const [xx, xy, xz] = [x * x2, x * y2, x * z2];
  const [yy, yz, zz] = [y * y2, y * z2, z * z2];
  const [wx, wy, wz] = [w * x2, w * y2, w * z2];
  const s = scale;
  return [
    (1 - (yy + zz)) * s,
    (xy + wz) * s,
    (xz - wy) * s,
    0,
    (xy - wz) * s,
    (1 - (xx + zz)) * s,
    (yz + wx) * s,
    0,
    (xz + wy) * s,
    (yz - wx) * s,
    (1 - (xx + yy)) * s,
    0,
    position[0],
    position[1],
    position[2],
    1,
  ];
}

/** Aplica la matriz a un punto (w = 1). */
export function transformPoint(m: readonly number[], [x, y, z]: Vec3): Vec3 {
  return [
    at(m, 0) * x + at(m, 4) * y + at(m, 8) * z + at(m, 12),
    at(m, 1) * x + at(m, 5) * y + at(m, 9) * z + at(m, 13),
    at(m, 2) * x + at(m, 6) * y + at(m, 10) * z + at(m, 14),
  ];
}

/** Rota un vector (sin traslación ni escala) con un cuaternión unitario. */
export function rotateVector([x, y, z, w]: Quat, [vx, vy, vz]: Vec3): Vec3 {
  // v' = v + 2w(q×v) + 2q×(q×v)
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}
