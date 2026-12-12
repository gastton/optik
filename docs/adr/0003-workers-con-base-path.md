# ADR-0003: Sitio en Cloudflare Workers bajo `/optik`

- **Estado:** Propuesto
- **Fecha:** 2026-12-12
- **Ticket:** OPK-10

> Redactado a partir de la decisión listada en OPK-10. Falta contrastar el contexto y las cifras con
> la propuesta técnica v3 antes de pasarlo a «Aceptado».

## Contexto

El sitio de Optik se publica bajo una ruta de un dominio existente (`/optik`), no en un dominio
propio. Necesita HTTPS (la cámara lo exige), un plan gratuito o casi, previews por PR y, más
adelante, lógica del lado del servidor para el catálogo. Astro ya está configurado con
`base: '/optik'`.

## Decisión

Desplegar el sitio de Astro en **Cloudflare Workers** (assets estáticos más el adaptador de
Cloudflare para las rutas dinámicas), montado en la ruta `/optik/*` del dominio. Todo el código y
los assets asumen ese prefijo: `base` en Astro y `base_path` en la configuración de despliegue.

## Alternativas consideradas

- **Cloudflare Pages:** similar, pero se asocia a dominios completos; montarlo en una subruta de
  otro dominio requiere igual un Worker delante, y Cloudflare concentra las novedades en Workers.
- **Vercel o Netlify:** buen soporte de Astro, pero montar en una subruta de un dominio ajeno
  requiere un proxy adicional y los planes gratuitos tienen límites comerciales.
- **Dominio o subdominio propio:** evita el prefijo, pero no es lo que pide el cliente.

## Consecuencias

- HTTPS, CDN global y previews por PR con el plan gratuito.
- Acceso directo a Hyperdrive (ADR-0002) desde el mismo runtime.
- Toda URL interna tiene que respetar el prefijo; los tests E2E ya usan `/optik/` como base.
- El runtime de Workers no es Node completo: las dependencias del servidor tienen que ser
  compatibles.
