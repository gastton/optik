# ADR-0001: Armazones en 2.5D antes que modelos 3D

- **Estado:** Aceptado
- **Fecha:** 2026-12-12
- **Ticket:** OPK-10

## Contexto

En una óptica chica con catálogo rotativo, el cuello de botella del probador no es el código sino
digitalizar los armazones. Un armazón en 3D fiel lleva horas de trabajo o cuesta entre US$30 y
US$150 por modelo (estimación de mercado), y hay que repetirlo cada temporada. La fotogrametría y los
modelos generados por IA tienen problemas justamente con lo que es un armazón: superficies
transparentes, reflectantes y delgadas. La propuesta técnica pide dar de alta un armazón nuevo en
menos de 20 minutos y sin tocar código.

## Decisión

El armazón se representa en **2.5D**: el frente y las dos patillas son planos con textura PNG (con
canal alfa para cristales y tintes) dentro de una escena de Three.js. Una cabeza invisible
(oclusor elipsoidal) tapa la patilla del lado lejano. La pose sale de la matriz de transformación
facial de MediaPipe y la escala, de las medidas impresas en la patilla.

## Alternativas consideradas

- **Modelos GLB/glTF desde el inicio:** más realismo en giros pronunciados, pero multiplica el costo
  y el tiempo de digitalización por armazón.
- **PNG plano 2D sobre el video:** más simple, pero sin perspectiva ni oclusión; se nota falso apenas
  la cabeza gira.
- **Servicio comercial (Banuba, Fittingbox, Perfect Corp):** resuelve la digitalización, pero con
  costo mensual y dependencia del proveedor antes de validar la idea.

## Consecuencias

- Un armazón se procesa en 10 a 15 minutos (estimado) con un protocolo de fotos fijo.
- Perspectiva, transparencia y oclusión correctas en giros de hasta unos 35 a 40°; más allá se
  pierde realismo.
- El motor queda modular: `modelo.glb` se puede sumar al registro del armazón más adelante sin
  cambiar el catálogo.
- Se revisa si el 2.5D no alcanza en la fase 02 (acetato, metal y sol), si el cliente pide realismo
  3D o si el catálogo supera los 100 armazones por temporada.
