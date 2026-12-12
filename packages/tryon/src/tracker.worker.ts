// Web Worker: corre MediaPipe Face Landmarker fuera del hilo principal.
// Solo conecta MediaPipe con `createTrackerCore`; la lógica está en worker-core.ts.
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { ToWorker } from './protocol';
import { createTrackerCore } from './worker-core';

const core = createTrackerCore({
  async createLandmarker({ wasmPath, modelPath, delegate }) {
    // `true`: variante ES module del runtime WASM, la que funciona en module workers.
    const fileset = await FilesetResolver.forVisionTasks(wasmPath, true);
    return FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: modelPath, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: false,
    });
  },
  now: () => performance.now(),
  warn: (message, error) => console.warn(`[tracker] ${message}`, error),
});

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  const { message, transfer } = await core.handle(data);
  self.postMessage(message, { transfer });
};
