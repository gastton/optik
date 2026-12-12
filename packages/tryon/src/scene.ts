// Escena Three.js del probador: cámara de MediaPipe, oclusor de cabeza y armazón 2.5D
// (frente y dos patillas como planos con textura).
//
// Todo lo que cuelga de `head` está en el espacio de la cara canónica (cm). La matriz de pose
// suavizada lo lleva al espacio de la cámara; el armazón se arma una vez con frameGeometry.
// No toca el DOM ni WebGL: el render y la carga de texturas están en renderer.browser.ts.
import * as THREE from 'three';
import { DEFAULT_FIT, MEDIAPIPE_FOV_Y_DEG, frameGeometry, type FrameSpec } from './fit';
import type { Vec3 } from './mat4';

export interface FrameTextures {
  front: THREE.Texture;
  temple: THREE.Texture;
}

interface Sized {
  width: number;
  height: number;
}

function imageSize(texture: THREE.Texture): Sized {
  const img = texture.image as Partial<Sized> | null | undefined;
  if (!img?.width || !img.height) throw new Error('La textura todavía no tiene imagen');
  return { width: img.width, height: img.height };
}

/** Elipsoide del tamaño de una cabeza, en la cara canónica: frente en z ≈ 4,5 y nuca en ≈ -14,5. */
export const OCCLUDER = {
  position: [0, 1, -5] as Vec3,
  radii: [7.8, 11, 9.5] as Vec3,
};

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Orientación de una patilla: su largo (x) sigue `dir` y el plano queda vertical, con la normal
 * horizontal. Un giro mínimo de x a `dir` la dejaría torcida sobre su propio eje.
 */
export function templeBasis(dir: THREE.Vector3): THREE.Matrix4 {
  const normal = new THREE.Vector3().crossVectors(dir, UP).normalize();
  const up = new THREE.Vector3().crossVectors(normal, dir).normalize();
  return new THREE.Matrix4().makeBasis(dir, up, normal);
}

export class TryOnScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(MEDIAPIPE_FOV_Y_DEG, 4 / 3, 1, 10000);
  readonly head = new THREE.Group();
  readonly glasses = new THREE.Group();
  readonly occluder: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    this.head.matrixAutoUpdate = false;
    this.head.visible = false;
    this.scene.add(this.head);

    // Solo escribe profundidad: tapa la patilla del lado lejano sin dibujarse.
    this.occluder = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 24),
      new THREE.MeshBasicMaterial({ colorWrite: false }),
    );
    this.occluder.position.set(...OCCLUDER.position);
    this.occluder.scale.set(...OCCLUDER.radii);
    this.occluder.renderOrder = 0;
    this.head.add(this.occluder);
    this.head.add(this.glasses);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Aplica la matriz de pose (column-major) o esconde el armazón si no hay cara. */
  setPose(matrix: readonly number[] | null): void {
    if (!matrix) {
      this.head.visible = false;
      return;
    }
    this.head.matrix.fromArray(matrix as number[]);
    this.head.matrixWorldNeedsUpdate = true;
    this.head.visible = true;
  }

  /** Reemplaza el armazón. Las texturas anteriores se liberan. */
  setFrame(spec: Omit<FrameSpec, 'aspect'>, textures: FrameTextures): void {
    const front = imageSize(textures.front);
    const temple = imageSize(textures.temple);
    const fit = { ...DEFAULT_FIT, ...spec.ajuste };
    const g = frameGeometry({ ...spec, aspect: front.height / front.width });
    this.clearFrame();

    // Frente: un plano del ancho real, centrado en el rectángulo que calcula frameGeometry.
    const [tl, tr, br] = g.front;
    const w = tr[0] - tl[0];
    const h = tl[1] - br[1];
    const frontMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      material(textures.front, THREE.FrontSide),
    );
    frontMesh.name = 'frente';
    frontMesh.position.set((tl[0] + tr[0]) / 2, (tl[1] + br[1]) / 2, tl[2]);
    frontMesh.renderOrder = 2;
    this.glasses.add(frontMesh);

    // Patillas: planos desde cada bisagra hacia su extremo. La imagen tiene la bisagra a la
    // izquierda y su eje a `patilla_ancla_y` desde arriba.
    g.hinges.forEach((hinge, i) => {
      const end = g.templeEnds[i] as Vec3;
      const dir = new THREE.Vector3(end[0] - hinge[0], end[1] - hinge[1], end[2] - hinge[2]);
      const length = dir.length();
      const height = length * (temple.height / temple.width);
      const geo = new THREE.PlaneGeometry(length, height);
      geo.translate(length / 2, height * fit.patilla_ancla_y - height / 2, 0);
      const mesh = new THREE.Mesh(geo, material(textures.temple, THREE.DoubleSide));
      mesh.name = i === 0 ? 'patilla-izquierda' : 'patilla-derecha';
      mesh.position.set(...hinge);
      mesh.quaternion.setFromRotationMatrix(templeBasis(dir.normalize()));
      mesh.renderOrder = 1;
      this.glasses.add(mesh);
    });
  }

  clearFrame(): void {
    const textures = new Set<THREE.Texture>();
    for (const child of [...this.glasses.children]) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mat = child.material as THREE.MeshBasicMaterial;
        if (mat.map) textures.add(mat.map);
        mat.dispose();
      }
      this.glasses.remove(child);
    }
    for (const t of textures) t.dispose();
  }
}

function material(map: THREE.Texture, side: THREE.Side) {
  return new THREE.MeshBasicMaterial({ map, side, transparent: true, alphaTest: 0.01 });
}
