import { describe, expect, it } from 'vitest';
import { axisAngle, compose, type Quat, type Vec3 } from './mat4';
import { PoseSmoother, headAngles } from './pose';

const deg = (d: number) => (d * Math.PI) / 180;

function headMatrix(q: Quat, position: Vec3 = [0, 0, -50], scale = 1) {
  return compose({ position, quaternion: q, scale });
}

describe('headAngles', () => {
  it('es cero mirando de frente', () => {
    const a = headAngles([0, 0, 0, 1]);
    expect(a.yaw).toBeCloseTo(0);
    expect(a.pitch).toBeCloseTo(0);
    expect(a.roll).toBeCloseTo(0);
  });

  it('separa giro, cabeceo e inclinación', () => {
    expect(headAngles(axisAngle([0, 1, 0], deg(30))).yaw).toBeCloseTo(deg(30));
    // Girar alrededor de x con ángulo negativo levanta la nariz (+y).
    expect(headAngles(axisAngle([1, 0, 0], deg(-20))).pitch).toBeCloseTo(deg(20));
    expect(headAngles(axisAngle([0, 0, 1], deg(15))).roll).toBeCloseTo(deg(15));
  });
});

describe('PoseSmoother', () => {
  it('devuelve la primera pose sin cambios y la matriz recompuesta', () => {
    const s = new PoseSmoother();
    const q = axisAngle([0, 1, 0], deg(10));
    const pose = s.update(headMatrix(q, [1, 2, -45], 1.1), 0);
    expect(pose.position).toEqual([1, 2, -45]);
    expect(pose.scale).toBeCloseTo(1.1);
    expect(headAngles(pose.quaternion).yaw).toBeCloseTo(deg(10));
    expect(pose.matrix[14]).toBeCloseTo(-45);
  });

  it('elimina el temblor de una cabeza quieta', () => {
    const s = new PoseSmoother();
    const xs: number[] = [];
    for (let i = 0; i < 90; i++) {
      const jitter = i % 2 === 0 ? 0.3 : -0.3; // ±3 mm de ruido entre cuadros
      xs.push(s.update(headMatrix([0, 0, 0, 1], [jitter, 0, -50]), i / 30).position[0]);
    }
    const tail = xs.slice(30);
    expect(Math.max(...tail) - Math.min(...tail)).toBeLessThan(0.2);
  });

  it('no salta cuando MediaPipe cambia el signo del cuaternión', () => {
    const s = new PoseSmoother();
    const q = axisAngle([0, 1, 0], deg(20));
    s.update(headMatrix(q), 0);
    const flipped = s.update(headMatrix([-q[0], -q[1], -q[2], -q[3]]), 1 / 30);
    expect(headAngles(flipped.quaternion).yaw).toBeCloseTo(deg(20), 5);
  });

  it('mantiene la continuidad cuando decompose cambia de hemisferio (giro de -119° a -121°)', () => {
    // Cerca de 120°, quatFromRotation cambia de rama y devuelve el signo opuesto: sin
    // alignHemisphere el filtro promediaría q y -q y la rotación saltaría.
    const s = new PoseSmoother();
    const yaws: number[] = [];
    for (let i = 0; i <= 10; i++) {
      const angle = deg(i % 2 === 0 ? -119 : -121);
      yaws.push(
        headAngles(s.update(headMatrix(axisAngle([0, 1, 0], angle)), i / 30).quaternion).yaw,
      );
    }
    for (const yaw of yaws) {
      expect(yaw).toBeGreaterThan(deg(-122));
      expect(yaw).toBeLessThan(deg(-118));
    }
  });

  it('sigue un giro de cabeza sin quedarse muy atrás', () => {
    const s = new PoseSmoother();
    let yaw = 0;
    for (let i = 0; i <= 15; i++) {
      yaw = headAngles(
        s.update(headMatrix(axisAngle([0, 1, 0], deg(i * 2))), i / 30).quaternion,
      ).yaw;
    }
    // Llegó a 30° en medio segundo: el filtro tiene que estar a menos de 2,5° (unos 40 ms).
    expect(deg(30) - yaw).toBeLessThan(deg(2.5));
  });

  it('sigue un desplazamiento de la cabeza sin quedarse atrás', () => {
    const s = new PoseSmoother();
    let x = 0;
    for (let i = 0; i <= 15; i++) {
      x = s.update(headMatrix([0, 0, 0, 1], [(i * 20) / 30, 0, -50]), i / 30).position[0];
    }
    // 20 cm/s durante medio segundo: menos de 4 mm atrás (unos 20 ms).
    expect(10 - x).toBeLessThan(0.4);
  });

  it('arranca de cero si la cara desaparece un rato', () => {
    const s = new PoseSmoother({ maxGapSeconds: 0.5 });
    s.update(headMatrix([0, 0, 0, 1], [0, 0, -50]), 0);
    const after = s.update(headMatrix([0, 0, 0, 1], [10, 0, -50]), 2);
    expect(after.position[0]).toBe(10);
  });

  it('se puede reiniciar a mano', () => {
    const s = new PoseSmoother();
    s.update(headMatrix([0, 0, 0, 1], [0, 0, -50]), 0);
    s.reset();
    expect(s.update(headMatrix([0, 0, 0, 1], [5, 0, -50]), 0.01).position[0]).toBe(5);
  });
});
