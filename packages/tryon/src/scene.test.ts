import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CANONICAL_FACE, frameGeometry } from './fit';
import { compose } from './mat4';
import { OCCLUDER, TryOnScene } from './scene';

function texture(width: number, height: number) {
  const t = new THREE.Texture();
  t.image = { width, height };
  return t;
}

const spec = { ancho_mm: 140, patilla_mm: 145, ajuste: { patilla_ancla_y: 0.25 } };

function build() {
  const tryon = new TryOnScene();
  const textures = { front: texture(1400, 600), temple: texture(1450, 160) };
  tryon.setFrame(spec, textures);
  const byName = (n: string) => tryon.glasses.getObjectByName(n) as THREE.Mesh<THREE.PlaneGeometry>;
  return { tryon, textures, byName };
}

const size = (mesh: THREE.Mesh) => {
  mesh.geometry.computeBoundingBox();
  return (mesh.geometry.boundingBox as THREE.Box3).getSize(new THREE.Vector3());
};

describe('TryOnScene', () => {
  it('usa la cámara que asume MediaPipe y arranca sin cara', () => {
    const { tryon } = build();
    expect(tryon.camera.fov).toBe(63);
    expect(tryon.head.visible).toBe(false);
    tryon.setAspect(16 / 9);
    expect(tryon.camera.aspect).toBeCloseTo(16 / 9);
  });

  it('el oclusor solo escribe profundidad y se dibuja antes que el armazón', () => {
    const { tryon, byName } = build();
    expect(tryon.occluder.material.colorWrite).toBe(false);
    expect(tryon.occluder.position.toArray()).toEqual(OCCLUDER.position);
    expect(tryon.occluder.renderOrder).toBeLessThan(byName('patilla-derecha').renderOrder);
    expect(byName('patilla-derecha').renderOrder).toBeLessThan(byName('frente').renderOrder);
  });

  it('arma el frente del ancho real, sobre la línea de los ojos, delante del puente nasal', () => {
    const { byName, textures } = build();
    const front = byName('frente');
    const s = size(front);
    expect(s.x).toBeCloseTo(14, 1);
    expect(s.y).toBeCloseTo((14 * 600) / 1400, 1);
    expect(front.position.x).toBeCloseTo(0);
    expect(front.position.y).toBeCloseTo(CANONICAL_FACE.eyeY); // ancla_y = 0,5
    expect(front.position.z).toBeGreaterThan(CANONICAL_FACE.bridge[2]);
    expect((front.material as THREE.MeshBasicMaterial).map).toBe(textures.front);
  });

  it('pone cada patilla en su bisagra y la orienta hacia su extremo', () => {
    const { byName } = build();
    const g = frameGeometry({ ...spec, aspect: 600 / 1400 });
    (['patilla-izquierda', 'patilla-derecha'] as const).forEach((name, i) => {
      const mesh = byName(name);
      expect(mesh.position.toArray()).toEqual(g.hinges[i]);
      // El extremo de la geometría (x = largo) cae en el extremo de la patilla.
      mesh.updateMatrix();
      const length = size(mesh).x;
      const tip = new THREE.Vector3(length, 0, 0).applyMatrix4(mesh.matrix).toArray();
      tip.forEach((v, k) => expect(v).toBeCloseTo((g.templeEnds[i] as number[])[k] as number, 5));
      // Queda vertical: su normal es casi horizontal.
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion);
      expect(Math.abs(normal.y)).toBeLessThan(1e-9);
      // Y su borde de arriba apunta hacia arriba (la imagen no queda dada vuelta).
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(mesh.quaternion).y).toBeGreaterThan(0.9);
      expect((mesh.material as THREE.MeshBasicMaterial).side).toBe(THREE.DoubleSide);
    });
  });

  it('respeta el eje de la imagen de la patilla', () => {
    const { byName } = build();
    const geo = byName('patilla-derecha').geometry;
    geo.computeBoundingBox();
    const box = geo.boundingBox as THREE.Box3;
    // patilla_ancla_y = 0,25: el eje queda a un cuarto desde arriba.
    expect(box.max.y / (box.max.y - box.min.y)).toBeCloseTo(0.25);
  });

  it('aplica y quita la pose', () => {
    const { tryon } = build();
    const m = compose({ position: [1, 2, -50], quaternion: [0, 0, 0, 1], scale: 1 });
    tryon.setPose(m);
    expect(tryon.head.visible).toBe(true);
    expect(tryon.head.matrix.elements[14]).toBe(-50);
    tryon.setPose(null);
    expect(tryon.head.visible).toBe(false);
  });

  it('al cambiar de armazón libera geometrías, materiales y texturas anteriores', () => {
    const { tryon, textures, byName } = build();
    const geo = vi.spyOn(byName('frente').geometry, 'dispose');
    const mat = vi.spyOn(byName('frente').material as THREE.Material, 'dispose');
    const tex = vi.spyOn(textures.front, 'dispose');
    tryon.setFrame(
      { ...spec, ancho_mm: 130 },
      { front: texture(1300, 600), temple: texture(1400, 160) },
    );
    expect(geo).toHaveBeenCalled();
    expect(mat).toHaveBeenCalled();
    expect(tex).toHaveBeenCalledOnce();
    expect(tryon.glasses.children).toHaveLength(3);
    expect(size(byName('frente')).x).toBeCloseTo(13, 1);
  });

  it('falla si la textura no tiene imagen cargada', () => {
    const tryon = new TryOnScene();
    expect(() =>
      tryon.setFrame(spec, { front: new THREE.Texture(), temple: texture(10, 1) }),
    ).toThrow('no tiene imagen');
  });
});
