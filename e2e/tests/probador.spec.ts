import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Cámara falsa a partir de un canvas, para no depender de un dispositivo real. */
function fakeCamera() {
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
  // WebKit headless no siempre reproduce un stream de canvas; acá importa la interfaz, no el video.
  HTMLMediaElement.prototype.play = () => Promise.resolve();
}

test.describe('probador', () => {
  test('carga con el botón para activar la cámara', async ({ page }) => {
    await page.goto('probador');
    await expect(page).toHaveTitle(/Probador virtual/);
    await expect(page.getByRole('heading', { level: 1, name: 'Probador virtual' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Activar cámara' })).toBeEnabled();
  });

  test('muestra el aviso de cámara antes de pedir el permiso', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __pedidos: number };
      w.__pedidos = 0;
      navigator.mediaDevices.getUserMedia = () => {
        w.__pedidos++;
        return Promise.reject(new DOMException('Permiso denegado', 'NotAllowedError'));
      };
    });
    await page.goto('probador');
    const notice = page.getByRole('region', { name: 'Antes de empezar' });
    await expect(notice).toContainText('el navegador te va a pedir permiso');
    await expect(notice).toContainText('no se graba ni se envía');
    const pedidos = () =>
      page.evaluate(() => (window as unknown as { __pedidos: number }).__pedidos);
    expect(await pedidos()).toBe(0);
    await page.getByRole('button', { name: 'Activar cámara' }).click();
    await expect.poll(pedidos).toBe(1);
  });

  test('con cámara: pantalla completa, cambio de armazón y vuelta al aviso', async ({ page }) => {
    await page.addInitScript(fakeCamera);
    // Acá se prueba la interfaz, no el seguimiento: un worker que nunca responde deja la página
    // en «Cargando…» igual en los 4 navegadores (WebKit headless no siempre puede correr MediaPipe).
    await page.route(/tracker\.worker/, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: '// sin respuesta' }),
    );
    await page.goto('probador');
    await page.getByRole('button', { name: 'Activar cámara' }).click();

    // La vista en vivo cubre toda la pantalla y el aviso desaparece.
    const stage = page.locator('#viewport');
    await expect(stage).toBeVisible();
    await expect(page.getByRole('region', { name: 'Antes de empezar' })).toBeHidden();
    const size = page.viewportSize();
    const box = await stage.boundingBox();
    expect(box).toEqual({ x: 0, y: 0, width: size?.width, height: size?.height });
    // El video queda centrado: lo que sobra se recorta igual a los dos lados.
    await expect(page.locator('#picture')).toBeVisible();
    await expect(page.locator('#glasses')).toBeVisible();
    const video = await page.locator('#stage').boundingBox();
    expect(video).not.toBeNull();
    if (video && size) {
      expect(Math.abs(video.x + video.width / 2 - size.width / 2)).toBeLessThan(1);
      expect(Math.abs(video.y + video.height / 2 - size.height / 2)).toBeLessThan(1);
      expect(video.width).toBeGreaterThanOrEqual(size.width - 1);
      expect(video.height).toBeGreaterThanOrEqual(size.height - 1);
    }

    // El selector sigue a mano y cambia de armazón sin recargar.
    const group = page.getByRole('group', { name: 'Armazón' });
    await expect(group).toBeInViewport();
    await group.getByText('Metal dorado redondo').click();
    await expect(group.getByRole('radio', { name: 'Metal dorado redondo' })).toBeChecked();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(results.violations).toEqual([]);

    await page.getByRole('button', { name: 'Detener cámara' }).click();
    await expect(page.getByRole('button', { name: 'Activar cámara' })).toBeEnabled();
    await expect(stage).toBeHidden();
    const tracks = await page.evaluate(() =>
      (window as unknown as { __stream: MediaStream }).__stream
        .getTracks()
        .map((t) => t.readyState),
    );
    expect(tracks).toEqual(['ended']);
    // Detener a propósito no es un error: vuelve al aviso sin mensaje.
    await expect(page.getByRole('region', { name: 'Antes de empezar' })).toBeVisible();
    await expect(page.locator('#status')).toBeEmpty();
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
    await page.addInitScript(fakeCamera);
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
