import { describe, expect, it, vi } from 'vitest';
import {
  AVERAGE_IPD_MM,
  CANONICAL_FACE,
  frameGeometry,
  mmToCanonicalCm,
  projectToImage,
  type FrameSpec,
} from './fit';
import { drawFrameOutline, projectFrame, type Point2D, type ProjectedFrame } from './frame-outline';
import { axisAngle, compose, type Vec3 } from './mat4';

const spec: FrameSpec = { ancho_mm: 140, patilla_mm: 145, aspect: 600 / 1400 };

describe('mmToCanonicalCm', () => {
  it('con la distancia entre pupilas promedio, 1 mm es casi exactamente 0,1 cm', () => {
    expect(CANONICAL_FACE.ipdMm).toBeCloseTo(AVERAGE_IPD_MM, 0);
    expect(mmToCanonicalCm()).toBeCloseTo(0.1, 3);
  });

  it('agranda el armazón si la persona tiene los ojos más juntos', () => {
    expect(mmToCanonicalCm(58)).toBeGreaterThan(mmToCanonicalCm(68));
    expect(() => mmToCanonicalCm(0)).toThrow(RangeError);
  });
});

describe('frameGeometry', () => {
  const g = frameGeometry(spec);

  it('tiene el ancho real del armazón, centrado en el puente nasal', () => {
    const [tl, tr, br, bl] = g.front;
    expect(tr[0] - tl[0]).toBeCloseTo(14, 1);
    expect(g.widthCm).toBeCloseTo(14, 1);
    expect((tl[0] + tr[0]) / 2).toBeCloseTo(CANONICAL_FACE.bridge[0]);
    expect(tl[1] - bl[1]).toBeCloseTo(14 * spec.aspect, 1);
    expect(br[2]).toBeGreaterThan(CANONICAL_FACE.bridge[2]); // delante del puente
  });

  it('pone la línea de los ojos del armazón sobre la de la cara', () => {
    expect(g.center[1]).toBeCloseTo(CANONICAL_FACE.eyeY);
    const [tl, , , bl] = g.front;
    expect((tl[1] + bl[1]) / 2).toBeCloseTo(CANONICAL_FACE.eyeY); // ancla_y = 0,5
  });

  it('las patillas miden lo que dice el catálogo y van hacia atrás por fuera de la cara', () => {
    g.hinges.forEach((hinge, i) => {
      const end = g.templeEnds[i] as Vec3;
      expect(Math.hypot(end[0] - hinge[0], end[1] - hinge[1], end[2] - hinge[2])).toBeCloseTo(
        14.5,
        1,
      );
      expect(end[2]).toBeLessThan(hinge[2]);
      expect(Math.abs(end[0])).toBeGreaterThan(CANONICAL_FACE.earRoot[0]);
    });
  });

  it('las patillas apoyan sobre la raíz de la oreja, cerca de la línea de los ojos', () => {
    g.templeRests.forEach((rest, i) => {
      const hinge = g.hinges[i] as Vec3;
      const end = g.templeEnds[i] as Vec3;
      // La raíz de la oreja queda a menos de 5 mm de la línea de los ojos.
      expect(Math.abs(rest[1] - CANONICAL_FACE.eyeY)).toBeLessThan(0.5);
      expect(rest[2]).toBeCloseTo(CANONICAL_FACE.earRoot[2]);
      // La patilla pasa por el punto de apoyo: está alineado con la bisagra y el extremo.
      const toRest = rest.map((v, k) => v - (hinge[k] as number));
      const toEnd = end.map((v, k) => v - (hinge[k] as number));
      const cross = [
        (toRest[1] as number) * (toEnd[2] as number) - (toRest[2] as number) * (toEnd[1] as number),
        (toRest[2] as number) * (toEnd[0] as number) - (toRest[0] as number) * (toEnd[2] as number),
        (toRest[0] as number) * (toEnd[1] as number) - (toRest[1] as number) * (toEnd[0] as number),
      ];
      expect(Math.hypot(...cross)).toBeCloseTo(0, 6);
      // Casi horizontal: baja menos de 20° (antes apuntaba al pómulo y caía mucho más).
      const drop = Math.atan2(
        hinge[1] - rest[1],
        Math.hypot(toRest[0] as number, toRest[2] as number),
      );
      expect(drop).toBeGreaterThanOrEqual(0);
      expect(drop).toBeLessThan((20 * Math.PI) / 180);
    });
  });

  it('el ajuste de caída baja o sube las patillas', () => {
    const lower = frameGeometry({ ...spec, ajuste: { patilla_caida_cm: 0.8 } });
    expect(g.templeRests[0][1] - lower.templeRests[0][1]).toBeCloseTo(0.8);
    expect(lower.templeEnds[1][1]).toBeLessThan(g.templeEnds[1][1]);
  });

  it('respeta el ajuste por armazón', () => {
    const up = frameGeometry({ ...spec, ajuste: { y_cm: 0.5 } });
    expect(up.center[1] - g.center[1]).toBeCloseTo(0.5);
  });

  it('rechaza medidas inválidas', () => {
    expect(() => frameGeometry({ ...spec, ancho_mm: 0 })).toThrow(RangeError);
    expect(() => frameGeometry({ ...spec, aspect: -1 })).toThrow(RangeError);
  });
});

describe('projectToImage', () => {
  it('el eje óptico cae en el centro de la imagen', () => {
    expect(projectToImage([0, 0, -50], 4 / 3)).toEqual([0.5, 0.5]);
  });

  it('+x va a la derecha y +y hacia arriba de la imagen', () => {
    const [u, v] = projectToImage([5, 5, -50], 4 / 3) as Point2D;
    expect(u).toBeGreaterThan(0.5);
    expect(v).toBeLessThan(0.5);
  });

  it('un punto al borde del campo visual cae en el borde de la imagen', () => {
    const y = 50 * Math.tan((31.5 * Math.PI) / 180);
    expect((projectToImage([0, y, -50], 1) as Point2D)[1]).toBeCloseTo(0, 6);
  });

  it('ignora puntos detrás de la cámara', () => {
    expect(projectToImage([0, 0, 10], 1)).toBeNull();
  });
});

describe('projectFrame', () => {
  const g = frameGeometry(spec);

  it('de frente, el armazón queda centrado y simétrico', () => {
    const pose = compose({ position: [0, -3, -50], quaternion: [0, 0, 0, 1], scale: 1 });
    const p = projectFrame(g, pose, 4 / 3) as ProjectedFrame;
    expect(p.center[0]).toBeCloseTo(0.5);
    const [tl, tr] = p.front;
    expect(tl[0] + tr[0]).toBeCloseTo(1);
  });

  it('al girar la cabeza, el frente se ve más angosto', () => {
    const front = projectFrame(
      g,
      compose({ position: [0, 0, -50], quaternion: [0, 0, 0, 1], scale: 1 }),
      1,
    ) as ProjectedFrame;
    const turned = projectFrame(
      g,
      compose({ position: [0, 0, -50], quaternion: axisAngle([0, 1, 0], 0.6), scale: 1 }),
      1,
    ) as ProjectedFrame;
    const width = (f: typeof front) => f.front[1][0] - f.front[0][0];
    expect(width(turned)).toBeLessThan(width(front) * 0.9);
  });

  it('devuelve null si el armazón queda detrás de la cámara', () => {
    expect(
      projectFrame(g, compose({ position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: 1 }), 1),
    ).toBeNull();
  });
});

describe('drawFrameOutline', () => {
  it('dibuja el frente cerrado, las dos patillas y la cruz del centro', () => {
    const ctx = {
      strokeStyle: '' as CanvasRenderingContext2D['strokeStyle'],
      lineWidth: 0,
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
    };
    const frame = projectFrame(
      frameGeometry(spec),
      compose({ position: [0, 0, -50], quaternion: [0, 0, 0, 1], scale: 1 }),
      1,
    ) as ProjectedFrame;
    drawFrameOutline(ctx, frame, 100, 100, { color: 'blue', lineWidth: 2 });
    expect(ctx.strokeStyle).toBe('blue');
    expect(ctx.lineWidth).toBe(2);
    expect(ctx.closePath).toHaveBeenCalledOnce();
    expect(ctx.moveTo).toHaveBeenCalledTimes(1 + 2 + 2);
    expect(ctx.lineTo).toHaveBeenCalledTimes(3 + 2 + 2);
    expect(ctx.stroke).toHaveBeenCalledOnce();
    expect(ctx.moveTo.mock.calls[0]).toEqual([frame.front[0][0] * 100, frame.front[0][1] * 100]);

    drawFrameOutline(ctx, frame, 10, 10);
    expect(ctx.strokeStyle).toBe('#ff5a36');
  });
});
