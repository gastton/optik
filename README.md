# Optik

Sitio web de una óptica con probador virtual de lentes (Try-On) que corre en el navegador.
Épica en Jira: [OPK-4](https://luontek.atlassian.net/browse/OPK-4).

## Arranque local

Requisitos: Node 24 (`.nvmrc`) y pnpm 12.

1. `git clone https://github.com/gastton/optik.git && cd optik`
2. `pnpm install`
3. `pnpm dev` y abrir http://localhost:4321/optik

El probador está en http://localhost:4321/optik/probador. La primera vez, `pnpm dev` y `pnpm build`
copian el runtime WASM de MediaPipe y descargan el modelo Face Landmarker (~4 MB, verificado por
SHA-256) en `apps/web/public/mediapipe/`, que no se versiona. Para probar la cámara desde un
celular hace falta https (o `localhost`).

Los armazones de prueba están en `apps/web/public/catalogo/`: `catalogo.json` (medidas en mm y
ajuste) y, por armazón, `frente.png` y `patilla.png` con fondo transparente. La patilla va con la
bisagra a la izquierda. Son imágenes provisorias (`"placeholder": true`).

## Estructura

| Carpeta          | Qué contiene                                          |
| ---------------- | ----------------------------------------------------- |
| `apps/web`       | Sitio en Astro, publicado en `www.luontek.com/optik`  |
| `packages/tryon` | Motor del probador: seguimiento facial, pose y render |
| `packages/db`    | Esquema y acceso a la base de datos                   |
| `e2e`            | Tests de punta a punta con Playwright                 |

## Scripts

| Comando          | Qué hace                                            |
| ---------------- | --------------------------------------------------- |
| `pnpm dev`       | Levanta el sitio en modo desarrollo                 |
| `pnpm build`     | Compila todos los paquetes                          |
| `pnpm typecheck` | Chequea tipos (TypeScript estricto y `astro check`) |
| `pnpm test:e2e`  | Tests E2E con Playwright en 4 proyectos + axe       |
| `pnpm lint`      | ESLint sin advertencias permitidas                  |
| `pnpm format`    | Formatea con Prettier                               |

## Commits

Cada commit pasa por lint-staged (ESLint + Prettier) y commitlint con
[commits convencionales](https://www.conventionalcommits.org/es/): `tipo(OPK-n): descripción`,
por ejemplo `feat(OPK-11): cámara y detección facial`.

## CI

`.github/workflows/ci.yml` corre en cada PR y en `main`: lint, formato, tipos, tests con cobertura
(falla por debajo del 80%) y build. En paralelo, el job `e2e` corre Playwright en Desktop Chrome,
Desktop Safari, Pixel 7 e iPhone 15 con chequeo de accesibilidad (axe); si falla, sube capturas y
trazas como artefacto. El reporte de cobertura se publica como comentario en el PR.

El workflow `Título del PR` exige que el título del PR siga `tipo(OPK-n): descripción`. Cada PR
usa la plantilla de `.github/pull_request_template.md` con la definición de terminado y
`CODEOWNERS` pide la revisión del dueño del proyecto.

Al mergear a `main`, release-please mantiene abierto un PR de release que actualiza `CHANGELOG.md`
y la versión según los commits convencionales; al mergear ese PR se crea el tag y el release.

## Validadores

- **CodeRabbit** revisa cada PR en español según `.coderabbit.yaml`.
- **Dependabot** (`.github/dependabot.yml`) abre los lunes un PR agrupado con las actualizaciones
  minor y patch de npm y otro con las de GitHub Actions; las majors van en PR propio. Esos PR no
  llevan clave OPK y quedan exentos del chequeo de título.
- **CodeQL** analiza JavaScript/TypeScript y los workflows con la configuración por defecto de
  GitHub.
- **Secret scanning** con push protection bloquea pushes que contienen credenciales.

## Decisiones de arquitectura

Las decisiones técnicas se registran como ADR en [`docs/adr/`](docs/adr/README.md).

## Documentación privada

La propuesta comercial y otros documentos internos van en `_privado/`, que está fuera de git. Si
tenías una carpeta `Docs/` de una versión anterior, movela a `_privado/` antes de actualizar el
checkout o de agregar archivos: en sistemas que no distinguen mayúsculas, `Docs/` y `docs/` son la
misma carpeta y solo los `.md` sueltos de `Docs/` siguen ignorados.
