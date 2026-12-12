import { describe, expect, it, vi } from 'vitest';
import { drawLandmarks, type Ctx2D } from './overlay';
import { LANDMARK_COUNT } from './protocol';

function fakeCtx() {
  return {
    fillStyle: '' as Ctx2D['fillStyle'],
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    fill: vi.fn(),
  };
}

describe('drawLandmarks', () => {
  it('dibuja los 478 puntos escalados al tamaño del canvas', () => {
    const ctx = fakeCtx();
    const lm = new Float32Array(LANDMARK_COUNT * 3);
    lm.set([0.5, 0.25, 0], 0);
    const n = drawLandmarks(ctx, lm, 200, 100, { color: 'red', size: 4 });

    expect(n).toBe(LANDMARK_COUNT);
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 200, 100);
    expect(ctx.rect).toHaveBeenCalledTimes(LANDMARK_COUNT);
    expect(ctx.rect).toHaveBeenNthCalledWith(1, 98, 23, 4, 4);
    expect(ctx.fillStyle).toBe('red');
    expect(ctx.fill).toHaveBeenCalledOnce();
  });

  it('solo limpia si no hay cara', () => {
    const ctx = fakeCtx();
    expect(drawLandmarks(ctx, null, 10, 10)).toBe(0);
    expect(ctx.clearRect).toHaveBeenCalled();
    expect(ctx.fill).not.toHaveBeenCalled();
  });

  it('usa valores por defecto y no pasa de 478 puntos', () => {
    const ctx = fakeCtx();
    expect(drawLandmarks(ctx, new Float32Array((LANDMARK_COUNT + 5) * 3), 10, 10)).toBe(
      LANDMARK_COUNT,
    );
    expect(ctx.fillStyle).toBe('#3ee6c4');
    expect(ctx.rect).toHaveBeenNthCalledWith(1, -1, -1, 2, 2);
  });
});
