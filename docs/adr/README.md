# Registro de decisiones de arquitectura (ADR)

Cada decisión técnica que cambia cómo se construye o se opera Optik queda en un ADR numerado. Un ADR
no se edita después de aceptado: si la decisión cambia, se escribe uno nuevo que lo reemplaza y se
marca el anterior como «Reemplazado por ADR-NNNN».

| ADR                                         | Título                                          | Estado    |
| ------------------------------------------- | ----------------------------------------------- | --------- |
| [0001](0001-armazones-2-5d-antes-que-3d.md) | Armazones en 2.5D antes que modelos 3D          | Aceptado  |
| [0002](0002-neon-con-hyperdrive.md)         | Base de datos en Neon con Cloudflare Hyperdrive | Propuesto |
| [0003](0003-workers-con-base-path.md)       | Sitio en Cloudflare Workers bajo `/optik`       | Propuesto |
| [0004](0004-drizzle-orm.md)                 | Drizzle como ORM y herramienta de migraciones   | Propuesto |

Para uno nuevo, copiá [`plantilla.md`](plantilla.md) con el siguiente número y abrí el PR con la
clave del ticket que lo motiva.
