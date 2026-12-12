# ADR-0002: Base de datos en Neon con Cloudflare Hyperdrive

- **Estado:** Propuesto
- **Fecha:** 2026-12-12
- **Ticket:** OPK-10

> Redactado a partir de la decisión listada en OPK-10. Falta contrastar el contexto y las cifras con
> la propuesta técnica v3 antes de pasarlo a «Aceptado».

## Contexto

El sitio necesita guardar el catálogo de armazones (medidas, imágenes, metadatos) y, más adelante,
datos operativos simples. El volumen es chico, el presupuesto de infraestructura es mínimo y el
código corre en Cloudflare Workers (ver ADR-0003), donde abrir una conexión TCP nueva a Postgres en
cada request es lento y agota conexiones.

## Decisión

Usar **Postgres administrado en Neon** y conectarse desde los Workers a través de **Cloudflare
Hyperdrive**, que mantiene un pool de conexiones cerca de la base y cachea consultas de lectura.

## Alternativas consideradas

- **Cloudflare D1 (SQLite):** integración nativa, pero SQLite limita tipos y consultas, y migrar a
  Postgres después es más caro.
- **Supabase:** Postgres con muchos servicios incluidos que no se necesitan y un plan gratuito que
  pausa proyectos inactivos.
- **Driver serverless de Neon (HTTP) sin Hyperdrive:** funciona, pero sin pool ni caché, con más
  latencia por consulta.
- **Catálogo en JSON estático:** suficiente para la PoC, pero no permite el alta de armazones sin
  tocar código.

## Consecuencias

- Postgres estándar: cualquier herramienta y ORM sirve, y no hay dependencia fuerte del proveedor.
- Neon escala a cero y tiene ramas de base por PR, útiles para previews.
- Hyperdrive suma una pieza de configuración más (binding en `wrangler`). Su caché de lecturas
  guarda resultados 60 segundos por defecto, más 15 de revalidación, y una escritura no la
  invalida: las consultas que necesitan datos al instante (por ejemplo, después de dar de alta un
  armazón) tienen que ir por una configuración sin caché o con `max_age` más bajo.
- Se revisa si el volumen o la latencia exigen otra región o si el costo de Neon deja de ser
  marginal.
