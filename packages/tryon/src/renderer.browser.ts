// Parte del render que necesita WebGL y el DOM. Se prueba en el navegador (E2E y a mano);
// la lógica de la escena está en scene.ts, con tests unitarios.
import * as THREE from 'three';
import type { FrameTextures, TryOnScene } from './scene';

export interface TryOnRenderer {
  resize(width: number, height: number): void;
  render(scene: TryOnScene): void;
  loadTextures(frontUrl: string, templeUrl: string): Promise<FrameTextures>;
  dispose(): void;
}

export function createTryOnRenderer(canvas: HTMLCanvasElement): TryOnRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const loader = new THREE.TextureLoader();
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  async function load(url: string) {
    const texture = await loader.loadAsync(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return texture;
  }

  return {
    resize(width, height) {
      renderer.setSize(width, height, false);
    },
    render(tryon) {
      renderer.render(tryon.scene, tryon.camera);
    },
    async loadTextures(frontUrl, templeUrl) {
      const [front, temple] = await Promise.all([load(frontUrl), load(templeUrl)]);
      return { front, temple };
    },
    dispose() {
      renderer.dispose();
    },
  };
}
