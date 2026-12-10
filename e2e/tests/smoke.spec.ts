import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('humo', () => {
  test('la home carga con su título', async ({ page }) => {
    await page.goto('./');
    await expect(page).toHaveTitle(/Optik/);
    await expect(page.getByRole('heading', { level: 1, name: 'Optik' })).toBeVisible();
  });

  test('la home no tiene violaciones de accesibilidad', async ({ page }) => {
    await page.goto('./');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(results.violations).toEqual([]);
  });
});
