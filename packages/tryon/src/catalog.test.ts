import { describe, expect, it } from 'vitest';
import siteCatalog from '../../../apps/web/public/catalogo/catalogo.json' with { type: 'json' };
import { CatalogError, parseCatalog } from './catalog';

const frame = {
  sku: 'OPT-001',
  nombre: 'Acetato negro',
  tipo: 'receta',
  colores: ['negro'],
  ancho_mm: 140,
  puente_mm: 18,
  patilla_mm: 145,
  frente: 'armazones/opt-001/frente.png',
  patilla: 'armazones/opt-001/patilla.png',
};

const catalog = (armazones: unknown[]) => ({ version: 1, armazones });

describe('parseCatalog', () => {
  it('acepta el catálogo del sitio', () => {
    const parsed = parseCatalog(siteCatalog);
    expect(parsed.armazones.map((a) => a.sku)).toEqual(['OPT-001', 'OPT-002', 'OPT-003']);
    expect(parsed.armazones.every((a) => a.frente.endsWith('.png'))).toBe(true);
  });

  it('conserva ajuste y placeholder, y pone colores vacíos si faltan', () => {
    const sinColores = { ...frame, colores: undefined };
    const [a] = parseCatalog(
      catalog([{ ...sinColores, ajuste: { ancla_y: 0.45 }, placeholder: true }]),
    ).armazones;
    expect(a).toMatchObject({ colores: [], ajuste: { ancla_y: 0.45 }, placeholder: true });
    const [b] = parseCatalog(catalog([frame])).armazones;
    expect(b).not.toHaveProperty('ajuste');
    expect(b).not.toHaveProperty('placeholder');
  });

  it.each([
    ['no es un objeto', null, 'tiene que ser un objeto'],
    ['otra versión', { version: 2, armazones: [frame] }, 'Versión'],
    ['sin armazones', catalog([]), 'no tiene armazones'],
    ['armazón que no es objeto', catalog(['x']), 'Armazón 1: tiene que ser un objeto'],
    ['sin sku', catalog([{ ...frame, sku: ' ' }]), 'falta "sku"'],
    ['sku repetido', catalog([frame, frame]), 'Armazón 2: el código OPT-001 está repetido'],
    ['tipo inválido', catalog([{ ...frame, tipo: 'lupa' }]), '"tipo"'],
    ['colores inválidos', catalog([{ ...frame, colores: [1] }]), '"colores"'],
    ['ancho no positivo', catalog([{ ...frame, ancho_mm: 0 }]), '"ancho_mm"'],
    ['patilla no numérica', catalog([{ ...frame, patilla_mm: '145' }]), '"patilla_mm"'],
    ['ajuste no objeto', catalog([{ ...frame, ajuste: 3 }]), '"ajuste" tiene que ser un objeto'],
    ['ajuste desconocido', catalog([{ ...frame, ajuste: { escala: 2 } }]), 'desconocido "escala"'],
    [
      'ajuste no numérico',
      catalog([{ ...frame, ajuste: { y_cm: 'a' } }]),
      '"y_cm" tiene que ser un número',
    ],
    ['sin imagen', catalog([{ ...frame, frente: '' }]), 'falta "frente"'],
  ])('rechaza %s', (_case, json, message) => {
    expect(() => parseCatalog(json)).toThrow(CatalogError);
    expect(() => parseCatalog(json)).toThrow(message);
  });
});
