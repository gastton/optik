// Commits convencionales: tipo(alcance): descripción — p. ej. feat(OPK-11): cámara y detección facial
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Los asuntos en español suelen empezar con siglas (CI, E2E, ADR): no forzar minúscula.
    'subject-case': [0],
  },
};
