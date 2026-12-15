# Optik

Sitio web de una óptica con probador virtual de lentes (Try-On) que corre en el navegador: la
persona activa la cámara, elige un armazón y se lo ve puesto en tiempo real. La imagen se procesa
en el dispositivo y no se envía a ningún servidor.

**Estado:** fase PoC. El probador funciona con 3 armazones de prueba; todavía no hay base de datos
ni deploy. Lo que falta está marcado como _planeado_ en este README, con la story que lo habilita.

- Jira: proyecto [OPK](https://luontek.atlassian.net/browse/OPK), épica
  [OPK-4](https://luontek.atlassian.net/browse/OPK-4).
- Repo: [gastton/optik](https://github.com/gastton/optik).

## Stack

| Parte         | Tecnología                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------- |
| Sitio         | [Astro](https://astro.build) 7 con TypeScript estricto, publicado bajo `/optik`                     |
| Probador      | MediaPipe Face Landmarker en un Web Worker y three.js; armazones en 2.5D (ADR-0001)                 |
| Tests         | Vitest con cobertura del 80% o más en `packages/*`; Playwright en desktop y móvil con axe           |
| Calidad       | ESLint, Prettier, husky, lint-staged y commitlint                                                   |
| Hosting       | _Planeado:_ Cloudflare Workers en `www.luontek.com/optik` (ADR-0003, OPK-19)                        |
| Base de datos | _Planeado:_ Postgres 17 (Docker en local, Neon con Hyperdrive en la nube) y Drizzle (ADR-0002/0004) |
| Imágenes      | _Planeado:_ Cloudflare R2 para armazones y el modelo de MediaPipe (OPK-22)                          |
| Monorepo      | pnpm workspaces                                                                                     |

## Requisitos

- Node 24 (está en `.nvmrc`; con nvm: `nvm use`).
- pnpm 12. La versión exacta está en `packageManager` de `package.json`; con `corepack enable`
  se usa sola.
- Git.
- Para los E2E, los navegadores de Playwright:
  `pnpm --filter @optik/e2e exec playwright install --with-deps chromium webkit`.
- _Planeado:_ Docker, para el Postgres local (OPK-20).

## Setup local

1. `git clone https://github.com/gastton/optik.git && cd optik`
2. `pnpm install` (también instala los hooks de git con husky)
3. `pnpm dev` y abrir http://localhost:4321/optik

El probador está en http://localhost:4321/optik/probador. La primera vez, `pnpm dev` y `pnpm build`
copian el runtime WASM de MediaPipe y descargan el modelo Face Landmarker (~4 MB, verificado por
SHA-256) en `apps/web/public/mediapipe/`, que no se versiona.

La cámara solo funciona con https o en `localhost`. Para probar desde un celular, compilá con
`pnpm build` y serví `apps/web/dist` por https en la red local (montado en `/optik`), o usá un
túnel https hacia `pnpm --filter @optik/web preview`.

Los armazones de prueba están en `apps/web/public/catalogo/`: `catalogo.json` (medidas en mm y
ajuste) y, por armazón, `frente.png` y `patilla.png` con fondo transparente. La patilla va con la
bisagra a la izquierda. Son imágenes provisorias (`"placeholder": true`).

## Variables de entorno

Hoy el proyecto no usa ninguna: `pnpm install` y `pnpm dev` alcanzan.

- _Planeado (OPK-20):_ la conexión al Postgres local, para migraciones y tests de integración.
- _Planeado (OPK-23):_ un `.env.example` con todas las variables. Los secretos de la nube van en
  GitHub Environments y en `wrangler secret`, nunca en el repo.

## Base de datos

_Planeado (OPK-20):_ Postgres 17 en Docker, con el esquema y las migraciones en Drizzle
(`packages/db`) y datos semilla.

```bash
docker compose up -d   # planeado (OPK-20)
pnpm db:migrate        # planeado (OPK-20): aplica las migraciones y carga la semilla
```

_Planeado (OPK-21):_ en staging y producción la base es Neon (Postgres 17) a través de Hyperdrive;
en local, el mismo binding apunta al Postgres de Docker.

## Tests

| Comando                                  | Qué corre                                                                  |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `pnpm test`                              | Tests unitarios con Vitest (`packages/*/src/**/*.test.ts`)                 |
| `pnpm test:coverage`                     | Lo mismo con cobertura; falla por debajo del 80%                           |
| `pnpm test:e2e`                          | Playwright en Desktop Chrome, Desktop Safari, Pixel 7 e iPhone 15, con axe |
| `pnpm test:e2e --project=desktop-chrome` | Un solo proyecto                                                           |

Los E2E corren contra el build de producción (`pnpm build` y `preview` en el puerto 4321). En
local, si ya hay un servidor en ese puerto lo reutilizan. La cámara se simula con un canvas, así
que no hace falta una cámara real.

Límite actual: ningún test corre el seguimiento real de MediaPipe. Los E2E reemplazan el worker
por uno que no responde o bloquean su carga, así que prueban la interfaz y el manejo de errores,
no la detección de la cara ni el armazón sobre ella. Los archivos `*.browser.ts` y el worker
quedan fuera de la cobertura de Vitest. El seguimiento se valida a mano, en el navegador y en un
celular.

- _Planeado (OPK-20):_ tests de integración con Vitest contra Postgres 17, también en el CI.
- _Planeado (OPK-23):_ los E2E corren además contra el preview de cada PR.
- _Planeado (OPK-27):_ E2E con el video de una cara de prueba como cámara, que verifica que se
  detecta la cara y aparece el armazón, en Desktop Chrome y Pixel 7.

## Estructura

| Carpeta          | Qué contiene                                          |
| ---------------- | ----------------------------------------------------- |
| `apps/web`       | Sitio en Astro                                        |
| `packages/tryon` | Motor del probador: seguimiento facial, pose y render |
| `packages/db`    | Esquema y acceso a la base de datos (por ahora vacío) |
| `e2e`            | Tests de punta a punta con Playwright                 |
| `docs/adr`       | Decisiones de arquitectura                            |

## Scripts

| Comando              | Qué hace                                            |
| -------------------- | --------------------------------------------------- |
| `pnpm dev`           | Levanta el sitio en modo desarrollo                 |
| `pnpm build`         | Compila todos los paquetes                          |
| `pnpm typecheck`     | Chequea tipos (TypeScript estricto y `astro check`) |
| `pnpm test`          | Tests unitarios                                     |
| `pnpm test:coverage` | Tests unitarios con cobertura                       |
| `pnpm test:e2e`      | Tests E2E con Playwright en 4 proyectos + axe       |
| `pnpm lint`          | ESLint sin advertencias permitidas                  |
| `pnpm format`        | Formatea con Prettier                               |
| `pnpm format:check`  | Verifica el formato sin cambiar archivos            |

## Forma de trabajo

1. **Todo arranca de un ticket OPK.** Si algo no tiene ticket, se crea antes de tocar el código.
2. **Una rama y un PR por ticket.** La rama se llama `OPK-n-descripcion-corta`; al crearla, el
   ticket pasa solo a _In Progress_.
3. **Commits convencionales:** `tipo(OPK-n): descripción`, por ejemplo
   `feat(OPK-11): cámara y detección facial`. Cada commit pasa por lint-staged (ESLint + Prettier)
   y commitlint.
4. **Una sola clave por PR.** En la rama, los commits, el título y la descripción del PR solo va la
   clave del propio ticket: la integración con Jira asocia cualquier clave que encuentre, y al
   mergear movería a _Done_ también los tickets mencionados. A otros tickets se los nombra por su
   título.
5. **El PR** usa la plantilla con la definición de terminado y su título sigue
   `tipo(OPK-n): descripción`. Tiene que aparecer en el panel _Development_ del ticket.
6. **`main` está protegida:** solo entra por PR, con los checks de lint, tipos, tests y build, E2E
   y título en verde. Se mergea con squash y la rama se borra sola.
7. **Al mergear**, el ticket pasa solo a _Done_.

### Definición de terminado

- PR asociado al ticket, con el título en el formato correcto.
- Tests nuevos o actualizados y cobertura de `packages/*` en 80% o más.
- CI en verde.
- Comentarios de CodeRabbit resueltos o respondidos.
- Preview probado, cuando aplique.
- README o ADR actualizados si cambia cómo se trabaja o una decisión técnica.

## CI

`.github/workflows/ci.yml` corre en cada PR y en `main`: lint, formato, tipos, tests con cobertura
(falla por debajo del 80%) y build. En paralelo, el job `e2e` corre Playwright en Desktop Chrome,
Desktop Safari, Pixel 7 e iPhone 15 con chequeo de accesibilidad (axe); si falla, sube capturas y
trazas como artefacto. El reporte de cobertura se publica como comentario en el PR.

El workflow `Título del PR` exige que el título del PR siga `tipo(OPK-n): descripción`.
`CODEOWNERS` pide la revisión del dueño del proyecto.

Al mergear a `main`, release-please mantiene abierto un PR de release que actualiza `CHANGELOG.md`
y la versión según los commits convencionales; al mergear ese PR se crea el tag y el release.

release-please trabaja con el token de una GitHub App propia del repo (`optik-release-bot`), con
permisos de lectura y escritura solo en contents, pull requests e issues, e instalada solo en este
repo. Con el token por defecto de Actions, GitHub no dispara los workflows en el PR de release y
los checks obligatorios nunca correrían. El workflow genera un token que dura una hora a partir de
la variable `RELEASE_APP_CLIENT_ID` y el secret `RELEASE_APP_PRIVATE_KEY`. Para rotar la clave,
generá una nueva en la configuración de la app, cargala con
`gh secret set RELEASE_APP_PRIVATE_KEY < archivo.pem` y borrá la anterior.

## Validadores

- **CodeRabbit** revisa cada PR en español según `.coderabbit.yaml`. Mientras el repo tenga menos
  de 10 estrellas no revisa solo: hay que pedirlo comentando `@coderabbitai review` en el PR.
- **Dependabot** (`.github/dependabot.yml`) abre los lunes un PR agrupado con las actualizaciones
  minor y patch de npm y otro con las de GitHub Actions; las majors van en PR propio. Esos PR no
  llevan clave OPK y quedan exentos del chequeo de título.
- **CodeQL** analiza JavaScript/TypeScript y los workflows con la configuración por defecto de
  GitHub.
- **Secret scanning** con push protection bloquea pushes que contienen credenciales.

## Deploy

Hoy no hay deploy: el sitio se prueba en local.

- _Planeado (OPK-19):_ el sitio se publica como Worker de Cloudflare en
  `https://www.luontek.com/optik`, sin afectar el resto de luontek.com.
- _Planeado (OPK-23):_ cada PR comenta su URL de preview y los E2E corren contra ella; al mergear
  se despliega a staging y producción pide aprobación manual.

## Decisiones de arquitectura

Las decisiones técnicas se registran como ADR en [`docs/adr/`](docs/adr/README.md).

## Documentación privada

La propuesta técnica, la propuesta comercial y otros documentos internos van en `_privado/`, que
está fuera de git. Si tenías una carpeta `Docs/` de una versión anterior, movela a `_privado/`
antes de actualizar el checkout o de agregar archivos: en sistemas que no distinguen mayúsculas,
`Docs/` y `docs/` son la misma carpeta y solo los `.md` sueltos de `Docs/` siguen ignorados.
