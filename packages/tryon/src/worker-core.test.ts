import { describe, expect, it, vi } from 'vitest';
import { LANDMARK_COUNT, type ToWorker } from './protocol';
import {
  createTrackerCore,
  packLandmarks,
  type CoreDeps,
  type Landmarker,
  type LandmarkerResult,
} from './worker-core';

const assets = { wasmPath: '/wasm', modelPath: '/model.task' };

function fakeBitmap(width = 640, height = 480) {
  return { width, height, close: vi.fn() } as unknown as ImageBitmap & {
    close: ReturnType<typeof vi.fn>;
  };
}

function face(n = LANDMARK_COUNT) {
  return Array.from({ length: n }, (_, i) => ({ x: i / n, y: 0.5, z: -i }));
}

function fakeLandmarker(result: LandmarkerResult = {}) {
  return {
    detectForVideo: vi.fn<Landmarker['detectForVideo']>(() => result),
    detect: vi.fn<Landmarker['detect']>(() => result),
    setOptions: vi.fn(async () => {}),
  } satisfies Landmarker;
}

function setup(
  lm: Landmarker = fakeLandmarker(),
  createLandmarker: CoreDeps['createLandmarker'] = vi.fn(async () => lm),
) {
  let t = 0;
  const warn = vi.fn();
  const core = createTrackerCore({ createLandmarker, now: () => (t += 5), warn });
  return { core, createLandmarker, warn };
}

const init: ToWorker = { type: 'init', delegate: 'GPU', ...assets };

describe('packLandmarks', () => {
  it('intercala x, y, z en un Float32Array de 478 puntos', () => {
    const out = packLandmarks([
      { x: 0.25, y: 0.5, z: 1 },
      { x: 0.75, y: 0.125, z: -2 },
    ]);
    expect(out).toHaveLength(LANDMARK_COUNT * 3);
    expect(Array.from(out.slice(0, 6))).toEqual([0.25, 0.5, 1, 0.75, 0.125, -2]);
  });

  it('ignora puntos de más', () => {
    expect(packLandmarks(face(LANDMARK_COUNT + 10))).toHaveLength(LANDMARK_COUNT * 3);
  });
});

describe('createTrackerCore', () => {
  it('inicia con el delegado pedido', async () => {
    const { core, createLandmarker } = setup();
    const reply = await core.handle(init);
    expect(reply.message).toEqual({ type: 'ready', delegate: 'GPU' });
    expect(createLandmarker).toHaveBeenCalledWith({ ...assets, delegate: 'GPU' });
  });

  it('cae a CPU si la GPU falla', async () => {
    const lm = fakeLandmarker();
    const createLandmarker = vi.fn(async ({ delegate }: { delegate: string }) => {
      if (delegate === 'GPU') throw new Error('sin WebGL');
      return lm;
    });
    const { core, warn } = setup(lm, createLandmarker);
    const reply = await core.handle(init);
    expect(reply.message).toEqual({ type: 'ready', delegate: 'CPU' });
    expect(warn).toHaveBeenCalledOnce();
  });

  it('informa el error si tampoco anda en CPU', async () => {
    const { core } = setup(
      fakeLandmarker(),
      vi.fn(async () => {
        throw new Error('modelo roto');
      }),
    );
    const reply = await core.handle({ ...init, delegate: 'CPU' });
    expect(reply.message).toEqual({ type: 'error', message: 'modelo roto' });
  });

  it('rechaza cuadros antes de iniciar y libera el bitmap', async () => {
    const { core } = setup();
    const bitmap = fakeBitmap();
    const reply = await core.handle({ type: 'frame', bitmap, ts: 1 });
    expect(reply.message).toMatchObject({ type: 'error' });
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('devuelve los 478 puntos y la matriz cuando encuentra una cara', async () => {
    const matrix = Array.from({ length: 16 }, (_, i) => i);
    const lm = fakeLandmarker({
      faceLandmarks: [face()],
      facialTransformationMatrixes: [{ data: matrix }],
    });
    const { core } = setup(lm);
    await core.handle(init);
    const bitmap = fakeBitmap(320, 240);
    const reply = await core.handle({ type: 'frame', bitmap, ts: 1000.4 });

    expect(reply.message).toMatchObject({
      type: 'result',
      found: true,
      matrix,
      width: 320,
      height: 240,
      ms: 5,
      still: false,
    });
    const msg = reply.message as { landmarks: Float32Array };
    expect(msg.landmarks).toHaveLength(LANDMARK_COUNT * 3);
    expect(reply.transfer).toEqual([msg.landmarks.buffer]);
    expect(bitmap.close).toHaveBeenCalled();
    expect(lm.detectForVideo).toHaveBeenCalledWith(bitmap, 1000);
  });

  it('mantiene los timestamps de video estrictamente crecientes', async () => {
    const lm = fakeLandmarker();
    const { core } = setup(lm);
    await core.handle(init);
    await core.handle({ type: 'frame', bitmap: fakeBitmap(), ts: 50 });
    await core.handle({ type: 'frame', bitmap: fakeBitmap(), ts: 50 });
    await core.handle({ type: 'frame', bitmap: fakeBitmap(), ts: 10 });
    expect(lm.detectForVideo.mock.calls.map((c) => c[1])).toEqual([50, 51, 52]);
  });

  it('informa que no hay cara', async () => {
    const { core } = setup(fakeLandmarker({ faceLandmarks: [] }));
    await core.handle(init);
    const reply = await core.handle({ type: 'frame', bitmap: fakeBitmap(), ts: 1 });
    expect(reply.message).toMatchObject({
      type: 'result',
      found: false,
      landmarks: null,
      matrix: null,
    });
    expect(reply.transfer).toEqual([]);
  });

  it('acepta resultados sin matriz', async () => {
    const { core } = setup(fakeLandmarker({ faceLandmarks: [face()] }));
    await core.handle(init);
    const reply = await core.handle({ type: 'frame', bitmap: fakeBitmap(), ts: 1 });
    expect(reply.message).toMatchObject({ found: true, matrix: null });
  });

  it('cambia a modo imagen para fotos y vuelve a video', async () => {
    const lm = fakeLandmarker({ faceLandmarks: [face()] });
    const { core } = setup(lm);
    await core.handle(init);

    const photo = await core.handle({ type: 'image', bitmap: fakeBitmap() });
    expect(photo.message).toMatchObject({ still: true, found: true });
    expect(lm.detect).toHaveBeenCalledOnce();

    await core.handle({ type: 'image', bitmap: fakeBitmap() });
    await core.handle({ type: 'frame', bitmap: fakeBitmap(), ts: 1 });
    expect(lm.setOptions.mock.calls).toEqual([
      [{ runningMode: 'IMAGE' }],
      [{ runningMode: 'VIDEO' }],
    ]);
  });

  it('convierte en mensaje los errores de detección', async () => {
    const lm = fakeLandmarker();
    lm.detectForVideo.mockImplementation(() => {
      throw 'falló';
    });
    const { core } = setup(lm);
    await core.handle(init);
    const bitmap = fakeBitmap();
    const reply = await core.handle({ type: 'frame', bitmap, ts: 1 });
    expect(reply.message).toEqual({ type: 'error', message: 'falló' });
    expect(bitmap.close).toHaveBeenCalled();
  });
});
