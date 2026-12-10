import { describe, expect, it } from 'vitest';
import { DB_PACKAGE } from './index';

describe('@optik/db', () => {
  it('expone el nombre del paquete', () => {
    expect(DB_PACKAGE).toBe('@optik/db');
  });
});
