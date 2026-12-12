import { describe, expect, it, vi } from 'vitest';
import type { Detection, FromWorker, ToWorker } from './protocol';
import { FaceTracker, type WorkerLike } from './tracker';

const assets = { wasmPath: '/wasm', modelPath: '/model.task' };

class FakeWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<FromWorker>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  sent: { message: ToWorker; transfer: Transferable[] }[] = [];
  terminate = vi.fn();

  postMessage(message: ToWorker, transfer: Transferable[]) {
    this.sent.push({ message, transfer });
  }

  reply(data: FromWorker) {
    this.onmessage?.({ data } as MessageEvent<FromWorker>);
  }

  fail(event: object = {}) {
    this.onerror?.(event as Event);
  }
}

function fakeBitmap() {
  return { width: 1, height: 1, close: vi.fn() } as unknown as ImageBitmap & {
    close: ReturnType<typeof vi.fn>;
  };
}

const detection: Detection = {
  found: false,
  landmarks: null,
  matrix: null,
  width: 1,
  height: 1,
  ms: 3,
  still: false,
};

describe('FaceTracker', () => {
  it('inicia el worker una sola vez y resuelve con el delegado', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    const a = tracker.start(assets);
    const b = tracker.start(assets);
    expect(a).toBe(b);
    expect(worker.sent).toEqual([
      { message: { type: 'init', delegate: 'GPU', ...assets }, transfer: [] },
    ]);
    worker.reply({ type: 'ready', delegate: 'CPU' });
    await expect(a).resolves.toBe('CPU');
  });

  it('rechaza el inicio con el error del worker y permite reintentar', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    const first = tracker.start(assets, 'CPU');
    worker.reply({ type: 'error', message: 'sin modelo' });
    await expect(first).rejects.toThrow('sin modelo');
    expect(tracker.start(assets)).not.toBe(first);
  });

  it('transfiere el cuadro y resuelve con la detección', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    const bitmap = fakeBitmap();
    const result = tracker.detectFrame(bitmap, 42);
    expect(tracker.busy).toBe(true);
    expect(worker.sent[0]).toEqual({
      message: { type: 'frame', bitmap, ts: 42 },
      transfer: [bitmap],
    });
    worker.reply({ type: 'result', ...detection });
    await expect(result).resolves.toEqual(detection);
    expect(tracker.busy).toBe(false);
  });

  it('descarta cuadros mientras hay uno en curso', () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    void tracker.detectFrame(fakeBitmap(), 1);
    const dropped = fakeBitmap();
    expect(tracker.detectImage(dropped)).toBeNull();
    expect(dropped.close).toHaveBeenCalled();
    expect(worker.sent).toHaveLength(1);
  });

  it('manda imágenes fijas', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    const bitmap = fakeBitmap();
    const result = tracker.detectImage(bitmap);
    expect(worker.sent[0]?.message).toEqual({ type: 'image', bitmap });
    worker.reply({ type: 'result', ...detection, still: true });
    await expect(result).resolves.toMatchObject({ still: true });
  });

  it('rechaza la detección en curso si el worker falla', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    const result = tracker.detectFrame(fakeBitmap(), 1);
    worker.reply({ type: 'error', message: 'se cayó' });
    await expect(result).rejects.toThrow('se cayó');
    expect(tracker.busy).toBe(false);
  });

  it('ignora mensajes sin pedido pendiente', () => {
    const worker = new FakeWorker();
    new FaceTracker(worker);
    expect(() => {
      worker.reply({ type: 'result', ...detection });
      worker.reply({ type: 'ready', delegate: 'GPU' });
      worker.reply({ type: 'error', message: 'x' });
    }).not.toThrow();
  });

  it('al detenerse termina el worker y rechaza lo pendiente', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    const ready = tracker.start(assets);
    const result = tracker.detectFrame(fakeBitmap(), 1);
    tracker.stop();
    expect(worker.terminate).toHaveBeenCalled();
    await expect(ready).rejects.toThrow('se detuvo');
    await expect(result).rejects.toThrow('se detuvo');
    expect(tracker.busy).toBe(false);
  });

  it('si el script del worker no carga, rechaza el inicio en vez de quedar colgado', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    const ready = tracker.start(assets);
    worker.fail();
    await expect(ready).rejects.toThrow(/^No se pudo cargar el seguimiento facial$/);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('incluye el mensaje del ErrorEvent y rechaza la detección en curso', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    const result = tracker.detectFrame(fakeBitmap(), 1);
    worker.fail({ message: 'Uncaught SyntaxError' });
    await expect(result).rejects.toThrow(
      'No se pudo cargar el seguimiento facial: Uncaught SyntaxError',
    );
    expect(tracker.busy).toBe(false);
  });

  it('una vez caído no se puede reusar', async () => {
    const worker = new FakeWorker();
    const tracker = new FaceTracker(worker);
    worker.fail();
    worker.fail();
    tracker.stop();
    expect(worker.terminate).toHaveBeenCalledOnce();
    await expect(tracker.start(assets)).rejects.toThrow('No se pudo cargar');
    const bitmap = fakeBitmap();
    await expect(tracker.detectImage(bitmap)).rejects.toThrow('No se pudo cargar');
    expect(bitmap.close).toHaveBeenCalled();
    expect(worker.sent).toEqual([]);
  });
});
