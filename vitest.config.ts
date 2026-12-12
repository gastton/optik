import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Cobertura obligatoria en los paquetes con lógica (OPK-6).
      include: ['packages/*/src/**/*.ts'],
      // El worker solo conecta MediaPipe con worker-core.ts (testeado); se prueba en el navegador.
      exclude: ['**/*.test.ts', '**/*.d.ts', '**/*.worker.ts'],
      reporter: ['text', 'json-summary', 'json'],
      reportOnFailure: true,
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
