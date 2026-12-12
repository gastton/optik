import { describe, expect, it, vi } from 'vitest';
import {
  CAMERA_CONSTRAINTS,
  CameraError,
  cameraErrorMessage,
  classifyCameraError,
  openCamera,
  stopCamera,
  type CameraEnv,
} from './camera';

function domError(name: string) {
  return Object.assign(new Error(name), { name });
}

function fakeStream() {
  const track = { stop: vi.fn() };
  return { stream: { getTracks: () => [track, track] } as unknown as MediaStream, track };
}

function fakeVideo(play: () => Promise<void> = async () => {}) {
  return {
    muted: false,
    playsInline: false,
    srcObject: null as MediaStream | null,
    attrs: {} as Record<string, string>,
    setAttribute(name: string, value: string) {
      this.attrs[name] = value;
    },
    play: vi.fn(play),
  };
}

function env(getUserMedia: MediaDevices['getUserMedia']): CameraEnv {
  return { isSecureContext: true, mediaDevices: { getUserMedia } };
}

describe('classifyCameraError', () => {
  it.each([
    ['NotAllowedError', 'denied'],
    ['PermissionDeniedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'not-found'],
    ['DevicesNotFoundError', 'not-found'],
    ['OverconstrainedError', 'not-found'],
    ['NotReadableError', 'in-use'],
    ['TrackStartError', 'in-use'],
    ['AbortError', 'in-use'],
    ['TypeError', 'unknown'],
  ])('%s → %s', (name, kind) => {
    expect(classifyCameraError(domError(name))).toBe(kind);
  });

  it('respeta un CameraError ya clasificado', () => {
    expect(classifyCameraError(new CameraError('insecure'))).toBe('insecure');
  });

  it('tolera valores que no son errores', () => {
    expect(classifyCameraError('x')).toBe('unknown');
    expect(classifyCameraError(null)).toBe('unknown');
  });
});

describe('cameraErrorMessage', () => {
  it('explica qué hacer cuando se niega el permiso', () => {
    expect(cameraErrorMessage('denied')).toMatch(/permiso/);
    expect(new CameraError('denied').message).toBe(cameraErrorMessage('denied'));
  });
});

describe('openCamera', () => {
  it('pide la cámara frontal y la conecta al video con playsinline y muted', async () => {
    const { stream } = fakeStream();
    const getUserMedia = vi.fn(async () => stream);
    const video = fakeVideo();
    const result = await openCamera(video as unknown as HTMLVideoElement, env(getUserMedia));

    expect(result).toBe(stream);
    expect(getUserMedia).toHaveBeenCalledWith(CAMERA_CONSTRAINTS);
    expect(video).toMatchObject({ muted: true, playsInline: true, srcObject: stream });
    expect(video.attrs).toEqual({ playsinline: '', muted: '' });
    expect(video.play).toHaveBeenCalled();
  });

  it('falla en contextos inseguros', async () => {
    await expect(
      openCamera(fakeVideo() as unknown as HTMLVideoElement, {
        isSecureContext: false,
        mediaDevices: undefined,
      }),
    ).rejects.toMatchObject({ kind: 'insecure' });
  });

  it('falla si el navegador no tiene getUserMedia', async () => {
    await expect(
      openCamera(fakeVideo() as unknown as HTMLVideoElement, {
        isSecureContext: true,
        mediaDevices: undefined,
      }),
    ).rejects.toMatchObject({ kind: 'unsupported' });
  });

  it('muestra un mensaje claro si el usuario niega la cámara', async () => {
    const denied = domError('NotAllowedError');
    const promise = openCamera(
      fakeVideo() as unknown as HTMLVideoElement,
      env(vi.fn(async () => Promise.reject(denied))),
    );
    await expect(promise).rejects.toBeInstanceOf(CameraError);
    await expect(promise).rejects.toMatchObject({
      kind: 'denied',
      cause: denied,
      message: cameraErrorMessage('denied'),
    });
  });

  it('libera la cámara si el video no puede reproducirse', async () => {
    const { stream, track } = fakeStream();
    const video = fakeVideo(async () => Promise.reject(domError('NotAllowedError')));
    await expect(
      openCamera(video as unknown as HTMLVideoElement, env(vi.fn(async () => stream))),
    ).rejects.toMatchObject({ kind: 'unknown' });
    expect(track.stop).toHaveBeenCalledTimes(2);
  });
});

describe('stopCamera', () => {
  it('detiene todas las pistas y tolera null', () => {
    const { stream, track } = fakeStream();
    stopCamera(stream);
    expect(track.stop).toHaveBeenCalledTimes(2);
    expect(() => stopCamera(null)).not.toThrow();
  });
});
