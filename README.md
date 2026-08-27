# enerby.dev

Portafolio personal de **Rene Mendoza** (`enerby`). Nuxt 4 sobre Cloudflare Pages.

Su único trabajo: que quien contrata sepa en treinta segundos quién soy y si puedo hacer
lo que necesita. Todo lo que no sirva a eso sobra.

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
| `secretos` | Ningún secreto en **todo** el historial (gitleaks) | sí |
| `build` | El sitio construye y las 6 rutas se prerrenderizan | sí |
| `audit` | Vulnerabilidades de dependencias | no — avisa |

Que `audit` no bloquee es deliberado (methodOS ADR-0009): un secreto filtrado no se
arregla revocándolo después; una CVE publicada de madrugada sí puede esperar a la mañana.

## Verificar de verdad

Un `curl` prueba que los bytes llegan. Una captura headless de una SPA **no prueba casi
nada**. Lo que prueba que la página funciona es un motor real esperando a un selector que
solo existe si montó:

```bash
just servir &                                   # sirve dist/ en :8099
cd /workspace/proyectos/enerbydev/e2e
just capturar 'http://127.0.0.1:8099/' '#trabajo' /tmp/portada.png
just parar                                      # libera el puerto (fuser, nunca pkill -f)
```

## Desplegar

No se despliega a mano. El proyecto de Pages está **git-conectado** a `main`: cada push
dispara el build. El comando y el directorio de salida viven en la configuración del
proyecto, no en un script del repo:

| | |
|---|---|
| Comando | `pnpm install --frozen-lockfile && pnpm run build` |
| Salida | `dist` |
| Node / pnpm | fijados por `NODE_VERSION=22` y `PNPM_VERSION=11.20.0` |

## Estructura

```
app/
  data/         perfil, proyectos y stack — la única fuente de verdad del contenido
  components/   glifo, retícula, bloque de sección, tarjeta de proyecto
  pages/        index.vue y proyectos/[slug].vue
  assets/css/   main.css: los tokens del brand kit y las utilidades de marca
server/routes/  sitemap.xml.ts — se genera de los mismos datos que la página
public/         marca, fuentes subseteadas, iconos, _headers
docs/           el estado del proyecto y los dos tableros HTML
```

## Documentos

- `ARCHITECTURE.md` — lo que no se deduce leyendo el código.
- `docs/estado.md` — dónde está el proyecto y qué falta (methodOS LOOP-3).
- `docs/direccion.html` · `docs/tablero.html` — la dirección visual y el tablero, en HTML.
