// Medidor de cuadros por segundo sobre una ventana deslizante de tiempo.

export class FpsMeter {
  readonly #windowMs: number;
  #stamps: number[] = [];

  constructor(windowMs = 1000) {
    if (!(windowMs > 0)) throw new RangeError('La ventana tiene que ser mayor a 0 ms');
    this.#windowMs = windowMs;
  }

  /** Registra un cuadro en el instante `now` (ms, por ejemplo `performance.now()`). */
  tick(now: number): void {
    this.#stamps.push(now);
    this.#trim(now);
  }

  /** Cuadros por segundo en la ventana que termina en `now`. */
  value(now: number): number {
    this.#trim(now);
    return (this.#stamps.length * 1000) / this.#windowMs;
  }

  reset(): void {
    this.#stamps = [];
  }

  #trim(now: number) {
    const from = now - this.#windowMs;
    let drop = 0;
    while (drop < this.#stamps.length && (this.#stamps[drop] as number) <= from) drop++;
    if (drop > 0) this.#stamps.splice(0, drop);
  }
}
