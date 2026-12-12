import { describe, expect, it } from 'vitest';
import { FpsMeter } from './fps';

describe('FpsMeter', () => {
  it('cuenta los cuadros del último segundo', () => {
    const fps = new FpsMeter();
    for (let t = 0; t < 1000; t += 1000 / 30) fps.tick(t);
    expect(fps.value(999)).toBe(30);
  });

  it('descarta los cuadros viejos', () => {
    const fps = new FpsMeter(1000);
    fps.tick(0);
    fps.tick(500);
    fps.tick(1200);
    expect(fps.value(1200)).toBe(2);
    expect(fps.value(5000)).toBe(0);
  });

  it('escala según la ventana', () => {
    const fps = new FpsMeter(500);
    fps.tick(100);
    fps.tick(200);
    expect(fps.value(300)).toBe(4);
  });

  it('se puede reiniciar', () => {
    const fps = new FpsMeter();
    fps.tick(1);
    fps.reset();
    expect(fps.value(2)).toBe(0);
  });

  it('no acepta ventanas inválidas', () => {
    expect(() => new FpsMeter(0)).toThrow(RangeError);
    expect(() => new FpsMeter(Number.NaN)).toThrow(RangeError);
  });
});
