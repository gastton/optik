import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('probador', () => {
  test('carga con el botón para activar la cámara', async ({ page }) => {
    await page.goto('probador');
    await expect(page).toHaveTitle(/Probador virtual/);
    await expect(page.getByRole('heading', { level: 1, name: 'Probador virtual' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Activar cámara' })).toBeEnabled();
  });

  test('no tiene violaciones de accesibilidad', async ({ page }) => {
    await page.goto('probador');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(results.violations).toEqual([]);
  });

  test('si se niega la cámara muestra un mensaje claro', async ({ page }) => {
    // Simula que el usuario rechaza el permiso, igual en los 4 navegadores.
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException('Permiso denegado', 'NotAllowedError'));
    });
    await page.goto('probador');
    await page.getByRole('button', { name: 'Activar cámara' }).click();
    await expect(page.getByRole('status')).toContainText('No tenemos permiso para usar la cámara');
    await expect(page.getByRole('button', { name: 'Activar cámara' })).toBeEnabled();
  });
});
