import { defineConfig } from 'astro/config';

// El sitio se publica en www.luontek.com/optik (ver OPK-19).
export default defineConfig({
  base: '/optik',
  trailingSlash: 'ignore',
});
