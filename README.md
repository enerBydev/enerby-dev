# enerby.dev

Portafolio personal de **Rene Mendoza** (`enerby`). Nuxt 4 sobre Cloudflare Pages.

Cinco páginas, cada una escrita para una sola audiencia:

| Ruta | Para quién | Qué hace |
|---|---|---|
| `/` | todos | quién soy, cómo trabajo, y a dónde ir después |
| `/portafolio` | quien quiere ver trabajo | todas las piezas, sin recortar |
| `/contratame` | empresas que contratan | cómo me comporto en un equipo, qué busco y qué no encaja |
| `/servicios` | clientes con un proyecto | seis servicios con entregable concreto |
| `/recursos` | todos | notas técnicas — **detrás de un interruptor** |

`Contrátame` y `Servicios` no son la misma página con otro título, y esa distinción es la
que sostiene la estructura entera. Ver `ARCHITECTURE.md`.

## El interruptor de Recursos

Una línea, en `app/data/sitio.ts`:

```ts
export const sitio = { recursos: { activo: false, … } }
```

Apaga o enciende a la vez el enlace de la navegación y del pie, la tarjeta de la portada, el
prerrenderizado de la ruta, su entrada en el sitemap y la propia página —que responde **404
de verdad** cuando está apagada. Encenderlo es cambiar `false` por `true`, hacer commit y
esperar a que despliegue. Arranca apagado a propósito.

---

## Arrancar

El toolchain lo da el proyecto, no la máquina. Con `direnv` instalado basta entrar:

```bash
cd enerby-dev            # direnv activa el devshell (Node 22, pnpm 11, biome, gitleaks)
pnpm install
just dev                 # http://localhost:3000
```

Sin `direnv`, antepón `nix develop --command` a cada orden.

## El gate

```bash
just ci
```

Es **exactamente** lo que corre el CI: el workflow delega en la acción `gate` de methodOS,
que ejecuta `nix develop -c just ci`. No hay una segunda lista de comandos, así que local y
remoto no pueden divergir. Para cambiar el gate se edita el `justfile`, nunca el workflow.

| Paso | Qué comprueba | ¿Bloquea? |
|---|---|---|
| `instalar` | El lockfile está sincronizado con `package.json` | sí |
| `lint` | Formato y reglas (biome) | sí |
| `typecheck` | Tipos de Vue y TypeScript (`vue-tsc`) | sí |
| `probar` | Lo que no se puede pulsar en un navegador (runner de Node, sin dependencias) | sí |
| `estilos` | Ninguna sintaxis de Tailwind v3 (`-[--color-x]`), que la v4 no resuelve y falla en silencio | sí |
| `secretos` | Ningún secreto en **todo** el historial (gitleaks) | sí |
| `build` | El sitio construye y todas las rutas se prerrenderizan | sí |
| `audit` | Vulnerabilidades de dependencias | no — avisa |

Que `audit` no bloquee es deliberado (methodOS ADR-0009): un secreto filtrado no se
arregla revocándolo después; una CVE publicada de madrugada sí puede esperar a la mañana.

## Verificar de verdad

`just ci` prueba que el sitio **compila**. No prueba que se **vea**. Para eso está el
recorrido: las cinco páginas en Firefox y Chromium, con las comprobaciones que ningún
compilador puede hacer.

```bash
just antes-de-subir            # construye, sirve y recorre. Lo que se ejecuta antes de subir.
BASE=https://enerby.dev just recorrido   # el mismo recorrido contra producción
```

Comprueba, en cada página y en los dos motores: cero errores de consola, cero desborde
horizontal, que las variables del tema resuelven, que ningún borde cayó a `currentColor`
(blanco), que ningún icono se salió de tamaño y que nada quedó invisible. En una tarde cazó
tres defectos que producían HTML y CSS perfectamente válidos — están documentados en
`ARCHITECTURE.md`.

Las capturas quedan en `verificacion/capturas/` (no se versionan).

## Desplegar

No se despliega a mano. El proyecto de Pages está **git-conectado** a `main`: cada push
dispara el build de producción. El panel publica en `develop`, que genera un despliegue
de rama — visible para probar, pero sin tocar producción hasta el release. El comando y el
directorio de salida viven en la configuración del proyecto, no en un script del repo:

| | |
|---|---|
| Comando | `pnpm install --frozen-lockfile && pnpm run build` |
| Salida | `dist` |
| Node / pnpm | fijados por `NODE_VERSION=22` y `PNPM_VERSION=11.20.0` |
| Runtime | `wrangler.toml` versionado, con `nodejs_compat` |

## Estructura

```
app/
  data/         sitio (el interruptor y la navegación), perfil, proyectos,
                servicios, contratame, stack, rutas — la única fuente del contenido
  components/   Icono (el sistema propio), Revelar, Fondo, GlifoX, Boton,
                CabeceraSitio, PieSitio, Seccion, EncabezadoPagina, Tarjeta*
  layouts/      default.vue — fondo, cabecera fija, contenido, pie
  pages/        index · portafolio · contratame · servicios · recursos ·
                proyectos/[slug]
  assets/css/   main.css: tokens, base, utilidades de marca, animación y .panel
server/routes/  sitemap.xml.ts — se genera de los mismos datos que las páginas
verificacion/   recorrido.mjs — el paseo por el sitio con dos motores reales
content/cv/     ES (fuente), EN (derivado), glosario y locks del CV
public/cv/      los PDF versionados: las URLs que la gente ya tiene
docs/           el estado del proyecto y los dos tableros HTML
docs/trabajo/   la campaña CV: seguimiento, gates y runbook
```

## El panel interno

`enerby.dev/panel`, detrás de Cloudflare Access. Entras con tu correo — no hay contraseña
que teclear ni que rotar — y desde ahí editas los proyectos y el CV español. El CV inglés se
muestra con su estado, su procedencia y su diff, pero **no se edita ahí**: lo mantiene el
pipeline de traducción y una persona lo revisa. **Publicar hace un commit** en
`content/*.json` en la rama `develop`, y el despliegue de esa rama se encarga del resto:
producción no cambia hasta el release. También muestra los mensajes que llegan por el
formulario de Servicios.

En desarrollo local no hay Access delante, así que el panel pide un token de reserva:

```bash
NUXT_PANEL_TOKEN=loquesea pnpm run dev   # y ese mismo valor en el formulario
```

## El CV

`/cv` y `/cv/en` son la vista navegable. Los PDF que reparte el sitio
(`/cv/enerby-cv-es.pdf`, `/cv/enerby-cv-en.pdf`) los compila **LaTeX/Tectonic** desde
`content/cv/{es,en}.json`, no un navegador imprimiendo la página, y se versionan en
`public/cv/` porque sus URLs están en candidaturas enviadas.

El español es la fuente; el inglés lo deriva el pipeline de traducción y una persona lo
revisa. Una unidad de máquina sin revisar bloquea el release.

```bash
just cv-verificar   # TeX ES/EN, doble compilación, ATS, lock y pruebas
just cv             # regenera y promueve los PDF tras verificar
just cv-mutaciones  # cada control del CV, probado en rojo
```

El detalle operativo (traducir, publicar, reparar la caché, rotar la clave y **revertir**)
está en `docs/trabajo/cv-latex/RUNBOOK.md`.

## Documentos

- `ARCHITECTURE.md` — lo que no se deduce leyendo el código.
- `docs/estado.md` — dónde está el proyecto y qué falta (methodOS LOOP-3).
- `docs/direccion.html` · `docs/tablero.html` — la dirección visual y el tablero, en HTML.
