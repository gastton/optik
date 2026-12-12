# ADR-0004: Drizzle como ORM y herramienta de migraciones

- **Estado:** Propuesto
- **Fecha:** 2026-12-12
- **Ticket:** OPK-10

> Redactado a partir de la decisión listada en OPK-10. Falta contrastar el contexto y las cifras con
> la propuesta técnica v3 antes de pasarlo a «Aceptado».

## Contexto

El paquete `packages/db` va a definir el esquema del catálogo y exponer consultas tipadas al sitio.
El código corre en Cloudflare Workers con Postgres en Neon a través de Hyperdrive (ADR-0002 y
ADR-0003), así que el ORM tiene que ser liviano, sin binarios nativos y compatible con ese runtime.

## Decisión

Usar **Drizzle ORM** para el esquema y las consultas en TypeScript, y **drizzle-kit** para generar y
aplicar las migraciones SQL, versionadas en el repo.

## Alternativas consideradas

- **Prisma:** maduro y con buena experiencia de uso, pero su motor de consultas agrega peso y
  configuración extra en Workers.
- **Kysely:** query builder tipado y liviano, pero sin herramienta de migraciones a partir del
  esquema.
- **SQL a mano con `postgres`/`pg`:** cero abstracción, pero sin tipos derivados del esquema.

## Consecuencias

- Tipos derivados del esquema en todo el monorepo, sin paso de generación aparte.
- Migraciones en SQL legible, revisables en el PR.
- Sintaxis cercana a SQL: hay menos magia, pero también menos ayudas para relaciones complejas.
- Se revisa si aparecen necesidades que Drizzle no cubra bien (por ejemplo, búsqueda avanzada).
