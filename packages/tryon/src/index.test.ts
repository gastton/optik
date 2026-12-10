import { describe, expect, it } from 'vitest';
import { TRYON_PACKAGE } from './index';

describe('@optik/tryon', () => {
  it('expone el nombre del paquete', () => {
    expect(TRYON_PACKAGE).toBe('@optik/tryon');
  });
});
