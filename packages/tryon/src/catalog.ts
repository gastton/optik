// Catálogo de armazones del probador (catalogo.json) y su validación.
import type { FrameFit } from './fit';

export type FrameType = 'receta' | 'sol';

export interface CatalogFrame {
  sku: string;
  nombre: string;
  tipo: FrameType;
  colores: string[];
  ancho_mm: number;
  puente_mm: number;
  patilla_mm: number;
  /** Ruta de la imagen del frente (PNG con fondo transparente), relativa al catálogo. */
  frente: string;
  /** Ruta de la imagen de la patilla, con la bisagra a la izquierda. */
  patilla: string;
  ajuste?: Partial<FrameFit>;
  /** Imagen de prueba, no foto del producto real. */
  placeholder?: boolean;
}

export interface Catalog {
  version: 1;
  armazones: CatalogFrame[];
}

export class CatalogError extends Error {
  override name = 'CatalogError';
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function positive(item: Record<string, unknown>, key: string, where: string): number {
  const v = item[key];
  if (typeof v !== 'number' || !(v > 0) || !Number.isFinite(v)) {
    throw new CatalogError(`${where}: "${key}" tiene que ser un número positivo`);
  }
  return v;
}

function text(item: Record<string, unknown>, key: string, where: string): string {
  const v = item[key];
  if (typeof v !== 'string' || v.trim() === '') {
    throw new CatalogError(`${where}: falta "${key}"`);
  }
  return v;
}

const FIT_KEYS = ['ancla_y', 'bisagra_y', 'patilla_ancla_y', 'z_cm', 'y_cm', 'patilla_caida_cm'];

function fit(value: unknown, where: string): Partial<FrameFit> | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value)) throw new CatalogError(`${where}: "ajuste" tiene que ser un objeto`);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value)) {
    if (!FIT_KEYS.includes(k)) throw new CatalogError(`${where}: ajuste desconocido "${k}"`);
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new CatalogError(`${where}: el ajuste "${k}" tiene que ser un número`);
    }
    out[k] = v;
  }
  return out as Partial<FrameFit>;
}

/** Valida el JSON del catálogo y devuelve una copia tipada. Falla con un mensaje claro. */
export function parseCatalog(json: unknown): Catalog {
  if (!isObject(json)) throw new CatalogError('El catálogo tiene que ser un objeto');
  if (json['version'] !== 1) throw new CatalogError('Versión de catálogo no soportada');
  const list = json['armazones'];
  if (!Array.isArray(list) || list.length === 0) {
    throw new CatalogError('El catálogo no tiene armazones');
  }
  const seen = new Set<string>();
  const armazones = list.map((raw, i): CatalogFrame => {
    const where = `Armazón ${i + 1}`;
    if (!isObject(raw)) throw new CatalogError(`${where}: tiene que ser un objeto`);
    const sku = text(raw, 'sku', where);
    if (seen.has(sku)) throw new CatalogError(`${where}: el código ${sku} está repetido`);
    seen.add(sku);
    const tipo = raw['tipo'];
    if (tipo !== 'receta' && tipo !== 'sol') {
      throw new CatalogError(`${where}: "tipo" tiene que ser "receta" o "sol"`);
    }
    const colores = raw['colores'] ?? [];
    if (!Array.isArray(colores) || !colores.every((c) => typeof c === 'string')) {
      throw new CatalogError(`${where}: "colores" tiene que ser una lista de textos`);
    }
    const ajuste = fit(raw['ajuste'], where);
    return {
      sku,
      nombre: text(raw, 'nombre', where),
      tipo,
      colores,
      ancho_mm: positive(raw, 'ancho_mm', where),
      puente_mm: positive(raw, 'puente_mm', where),
      patilla_mm: positive(raw, 'patilla_mm', where),
      frente: text(raw, 'frente', where),
      patilla: text(raw, 'patilla', where),
      ...(ajuste ? { ajuste } : {}),
      ...(raw['placeholder'] === true ? { placeholder: true } : {}),
    };
  });
  return { version: 1, armazones };
}
