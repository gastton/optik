import { describe, expect, it } from 'vitest';
import {
  alignHemisphere,
  axisAngle,
  compose,
  decompose,
  normalizeQuat,
  quatFromRotation,
  rotateVector,
  transformPoint,
  type Quat,
  type Vec3,
} from './mat4';

function expectVec(actual: readonly number[], expected: readonly number[], digits = 6) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i] as number, digits));
}

/** Compara rotaciones sin importar el signo (q y -q son la misma). */
function expectSameRotation(a: Quat, b: Quat) {
  expectVec(alignHemisphere(a, b), b);
}

describe('compose / decompose', () => {
  it('ida y vuelta conserva posición, rotación y escala', () => {
    const t = { position: [1, -2, -50] as Vec3, quaternion: axisAngle([0, 1, 0], 0.4), scale: 1.2 };
    const back = decompose(compose(t));
    expectVec(back.position, t.position);
    expectSameRotation(back.quaternion, t.quaternion);
    expect(back.scale).toBeCloseTo(1.2, 9);
  });

  it.each([
    ['x', [1, 0, 0]],
    ['y', [0, 1, 0]],
    ['z', [0, 0, 1]],
  ] as const)(
    'recupera giros grandes alrededor de %s (todas las ramas de Shepperd)',
    (_n, axis) => {
      for (const angle of [0.3, 2.5, Math.PI - 0.01]) {
        const q = axisAngle(axis as Vec3, angle);
        expectSameRotation(
          decompose(compose({ position: [0, 0, 0], quaternion: q, scale: 1 })).quaternion,
          q,
        );
      }
    },
  );

  it('la identidad es la identidad', () => {
    const m = compose({ position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: 1 });
    expect(m).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  });

  it('rechaza matrices inválidas', () => {
    expect(() => decompose([1, 2, 3])).toThrow(RangeError);
    expect(() => decompose(new Array(16).fill(0))).toThrow(RangeError);
  });
});

describe('quatFromRotation', () => {
  it('convierte la matriz identidad', () => {
    expect(
      quatFromRotation([
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ]),
    ).toEqual([0, 0, 0, 1]);
  });
});

describe('normalizeQuat', () => {
  it('normaliza y cae a la identidad con ceros', () => {
    expectVec(normalizeQuat([0, 0, 0, 2]), [0, 0, 0, 1]);
    expect(normalizeQuat([0, 0, 0, 0])).toEqual([0, 0, 0, 1]);
    expect(normalizeQuat([])).toEqual([0, 0, 0, 1]);
  });
});

describe('alignHemisphere', () => {
  it('invierte el signo si el cuaternión quedó del otro lado', () => {
    const q: Quat = [0, 0.1, 0, 0.99];
    expect(alignHemisphere([0, -0.1, 0, -0.99], q)).toEqual([-0, 0.1, -0, 0.99]);
    expect(alignHemisphere(q, q)).toBe(q);
    expect(alignHemisphere(q, null)).toBe(q);
  });
});

describe('transformPoint / rotateVector', () => {
  it('rota, escala y traslada un punto', () => {
    const m = compose({
      position: [10, 0, -40],
      quaternion: axisAngle([0, 0, 1], Math.PI / 2),
      scale: 2,
    });
    expectVec(transformPoint(m, [1, 0, 0]), [10, 2, -40]);
  });

  it('rota un vector con el cuaternión', () => {
    expectVec(rotateVector(axisAngle([0, 1, 0], Math.PI / 2), [0, 0, 1]), [1, 0, 0]);
  });
});
