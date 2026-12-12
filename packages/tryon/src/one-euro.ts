// Filtro One Euro (Casiez, Roussel y Vogel, CHI 2012): suaviza mucho cuando la señal está quieta
// (sin temblor) y poco cuando se mueve rápido (sin retraso).

export interface OneEuroParams {
  /** Frecuencia de corte mínima en Hz: más baja = menos temblor en reposo. */
  minCutoff?: number;
  /** Cuánto sube el corte con la velocidad: más alto = menos retraso en movimiento. */
  beta?: number;
  /** Frecuencia de corte para estimar la velocidad, en Hz. */
  dCutoff?: number;
}

/** Intervalo mínimo entre muestras, para no dividir por cero con timestamps repetidos. */
const MIN_DT = 1e-3;

export function smoothingFactor(cutoffHz: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dt);
}

export class OneEuro {
  readonly minCutoff: number;
  readonly beta: number;
  readonly dCutoff: number;
  #x: number | null = null;
  #dx = 0;
  #t = 0;

  constructor({ minCutoff = 1, beta = 0.01, dCutoff = 1 }: OneEuroParams = {}) {
    if (!(minCutoff > 0) || !(dCutoff > 0) || !(beta >= 0)) {
      throw new RangeError('Parámetros del filtro One Euro inválidos');
    }
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  reset(): void {
    this.#x = null;
    this.#dx = 0;
  }

  /** Filtra `value` medido en el instante `tSeconds`. */
  filter(value: number, tSeconds: number): number {
    if (this.#x === null) {
      this.#x = value;
      this.#t = tSeconds;
      return value;
    }
    const dt = Math.max(MIN_DT, tSeconds - this.#t);
    this.#t = tSeconds;
    const rawDx = (value - this.#x) / dt;
    this.#dx += smoothingFactor(this.dCutoff, dt) * (rawDx - this.#dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.#dx);
    this.#x += smoothingFactor(cutoff, dt) * (value - this.#x);
    return this.#x;
  }
}

/** Un One Euro por componente de un vector de largo fijo. */
export class OneEuroVec {
  readonly #filters: OneEuro[];

  constructor(size: number, params?: OneEuroParams) {
    this.#filters = Array.from({ length: size }, () => new OneEuro(params));
  }

  reset(): void {
    for (const f of this.#filters) f.reset();
  }

  filter(values: readonly number[], tSeconds: number): number[] {
    if (values.length !== this.#filters.length) {
      throw new RangeError(
        `Se esperaban ${this.#filters.length} valores y llegaron ${values.length}`,
      );
    }
    return values.map((v, i) => (this.#filters[i] as OneEuro).filter(v, tSeconds));
  }
}
