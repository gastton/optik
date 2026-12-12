// Apertura de la cámara frontal y mensajes claros cuando falla.

export type CameraErrorKind =
  'denied' | 'not-found' | 'in-use' | 'insecure' | 'unsupported' | 'unknown';

export class CameraError extends Error {
  readonly kind: CameraErrorKind;

  constructor(kind: CameraErrorKind, cause?: unknown) {
    super(cameraErrorMessage(kind), { cause });
    this.name = 'CameraError';
    this.kind = kind;
  }
}

const MESSAGES: Record<CameraErrorKind, string> = {
  denied:
    'No tenemos permiso para usar la cámara. Habilitala desde el candado de la barra de direcciones y volvé a intentar.',
  'not-found': 'No encontramos una cámara en este dispositivo.',
  'in-use': 'La cámara está siendo usada por otra aplicación. Cerrala y volvé a intentar.',
  insecure: 'La cámara solo funciona en una conexión segura (https).',
  unsupported: 'Este navegador no permite usar la cámara. Probá con Chrome o Safari actualizados.',
  unknown: 'No pudimos abrir la cámara. Volvé a intentar.',
};

export function cameraErrorMessage(kind: CameraErrorKind): string {
  return MESSAGES[kind];
}

/** Traduce los errores de `getUserMedia` (DOMException) a un caso que el usuario entienda. */
export function classifyCameraError(err: unknown): CameraErrorKind {
  if (err instanceof CameraError) return err.kind;
  const name = typeof err === 'object' && err !== null && 'name' in err ? String(err.name) : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'not-found';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'in-use';
    default:
      return 'unknown';
  }
}

export interface CameraEnv {
  mediaDevices?: Pick<MediaDevices, 'getUserMedia'> | undefined;
  isSecureContext: boolean;
}

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
};

/**
 * Abre la cámara frontal y la conecta al `<video>`.
 * `playsinline` y `muted` son necesarios para que iOS reproduzca el video dentro de la página.
 */
export async function openCamera(
  video: HTMLVideoElement,
  env: CameraEnv = {
    mediaDevices: navigator.mediaDevices,
    isSecureContext: globalThis.isSecureContext,
  },
): Promise<MediaStream> {
  if (!env.isSecureContext) throw new CameraError('insecure');
  if (!env.mediaDevices?.getUserMedia) throw new CameraError('unsupported');

  let stream: MediaStream;
  try {
    stream = await env.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
  } catch (err) {
    throw new CameraError(classifyCameraError(err), err);
  }

  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  video.srcObject = stream;
  try {
    await video.play();
  } catch (err) {
    stopCamera(stream);
    throw new CameraError('unknown', err);
  }
  return stream;
}

export function stopCamera(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((track) => track.stop());
}
