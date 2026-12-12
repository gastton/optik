import { describe, expect, it } from 'vitest';
import { OneEuro, OneEuroVec, smoothingFactor } from './one-euro';

/** Ruido pseudoaleatorio determinístico en [-1, 1]. */
function noise(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2 ** 31;
    return (s / 2 ** 31) * 2 - 1;
  };
}

const meanStep = (xs: number[]) =>
  xs.slice(1).reduce((acc, x, i) => acc + Math.abs(x - (xs[i] as number)), 0) / (xs.length - 1);

describe('smoothingFactor', () => {
  it('sube con el corte y con el intervalo', () => {
    expect(smoothingFactor(1, 1 / 30)).toBeLessThan(smoothingFactor(10, 1 / 30));
    expect(smoothingFactor(1, 1 / 60)).toBeLessThan(smoothingFactor(1, 1 / 30));
    expect(smoothingFactor(1, 1 / 30)).toBeGreaterThan(0);
    expect(smoothingFactor(1, 1 / 30)).toBeLessThan(1);
  });
});

describe('OneEuro', () => {
  it('devuelve la primera muestra tal cual', () => {
    expect(new OneEuro().filter(42, 0)).toBe(42);
  });

  it('reduce mucho el temblor de una señal quieta', () => {
    const f = new OneEuro({ minCutoff: 1, beta: 0.05 });
    const rnd = noise(7);
    const raw: number[] = [];
    const out: number[] = [];
    for (let i = 0; i < 120; i++) {
      const v = 10 + rnd() * 0.5;
      raw.push(v);
      out.push(f.filter(v, i / 30));
    }
    // El temblor que se ve es el salto entre cuadros consecutivos.
    expect(meanStep(out.slice(30))).toBeLessThan(meanStep(raw.slice(30)) / 4);
    expect(Math.abs((out.at(-1) as number) - 10)).toBeLessThan(0.25);
  });

  it('sigue un movimiento rápido sin quedarse atrás', () => {
    const slow = new OneEuro({ minCutoff: 1, beta: 0 });
    const fast = new OneEuro({ minCutoff: 1, beta: 0.5 });
    let lastSlow = 0;
    let lastFast = 0;
    for (let i = 0; i <= 15; i++) {
      const v = i * 2; // 60 unidades por segundo
      lastSlow = slow.filter(v, i / 30);
      lastFast = fast.filter(v, i / 30);
    }
    expect(30 - lastFast).toBeLessThan(30 - lastSlow);
    expect(30 - lastFast).toBeLessThan(3);
  });

  it('tolera timestamps repetidos y se puede reiniciar', () => {
    const f = new OneEuro();
    f.filter(0, 1);
    expect(Number.isFinite(f.filter(10, 1))).toBe(true);
    f.reset();
    expect(f.filter(5, 2)).toBe(5);
  });

  it('rechaza parámetros inválidos', () => {
    expect(() => new OneEuro({ minCutoff: 0 })).toThrow(RangeError);
    expect(() => new OneEuro({ dCutoff: -1 })).toThrow(RangeError);
    expect(() => new OneEuro({ beta: -0.1 })).toThrow(RangeError);
  });
});

describe('OneEuroVec', () => {
  it('filtra cada componente por separado', () => {
    const f = new OneEuroVec(2, { minCutoff: 1, beta: 0 });
    expect(f.filter([1, 100], 0)).toEqual([1, 100]);
    const [a, b] = f.filter([2, 200], 1 / 30);
    expect(a).toBeGreaterThan(1);
    expect(a).toBeLessThan(2);
    expect(b).toBeGreaterThan(100);
    expect(b).toBeLessThan(200);
    f.reset();
    expect(f.filter([3, 4], 1)).toEqual([3, 4]);
  });

  it('exige la cantidad de componentes correcta', () => {
    expect(() => new OneEuroVec(3).filter([1, 2], 0)).toThrow(RangeError);
  });
});
