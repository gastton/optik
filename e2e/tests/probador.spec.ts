import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('probador', () => {
  test('carga con el botón para activar la cámara', async ({ page }) => {
    await page.goto('probador');
    await expect(page).toHaveTitle(/Probador virtual/);
    await expect(page.getByRole('heading', { level: 1, name: 'Probador virtual' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Activar cámara' })).toBeEnabled();
  });

  test('muestra los 3 armazones del catálogo para elegir', async ({ page }) => {
    await page.goto('probador');
    const group = page.getByRole('group', { name: 'Armazón' });
    await expect(group.getByRole('radio')).toHaveCount(3);
    await expect(group.getByRole('radio', { name: 'Acetato negro rectangular' })).toBeChecked();
    await group.getByText('Aviador sol verde G-15').click();
    await expect(group.getByRole('radio', { name: 'Aviador sol verde G-15' })).toBeChecked();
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

  test('si el seguimiento no carga, libera la cámara y permite reintentar', async ({ page }) => {
    // Cámara falsa a partir de un canvas, para no depender de un dispositivo real.
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext('2d');
        setInterval(() => ctx?.fillRect(0, 0, 320, 240), 50);
        const stream = canvas.captureStream(20);
        (window as unknown as { __stream: MediaStream }).__stream = stream;
        return stream;
      };
      // WebKit headless no siempre reproduce un stream de canvas; acá importa la limpieza, no el video.
      HTMLMediaElement.prototype.play = () => Promise.resolve();
    });
    // El script del worker no llega: el navegador emite `error` en el worker.
    await page.route(/tracker\.worker/, (route) => route.abort());
    await page.goto('probador');
    await page.getByRole('button', { name: 'Activar cámara' }).click();

    await expect(page.getByRole('status')).toHaveText(
      'No se pudo cargar el seguimiento facial. Volvé a intentar.',
    );
    await expect(page.getByRole('button', { name: 'Activar cámara' })).toBeEnabled();
    const tracks = await page.evaluate(() =>
      (window as unknown as { __stream: MediaStream }).__stream
        .getTracks()
        .map((t) => t.readyState),
    );
    expect(tracks).toEqual(['ended']);
  });
});
