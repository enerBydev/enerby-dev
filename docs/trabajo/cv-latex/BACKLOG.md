# BACKLOG · Campaña CV LaTeX v1

Milestone: **CV LaTeX v1**. Este documento es la fuente para crear los issues en GitHub; CV-01 no ejecuta mutaciones externas.

- **Namespace de ramas de issue:** `cv/CV-XX-<slug>` (no `feature/cv-latex/CV-XX`: conflicto de refs, ver `G0-GOBIERNO.md`).
- **PR de issue:** `cv/CV-XX-<slug>` → `feature/cv-latex`.
- **PR de feature:** `feature/cv-latex` → `develop`.
- **PR de release:** `develop` → `main` (solo CV-22 y con aprobación).
- **Desarrollo/evaluación:** `subq/subq-savant-1.4` (SubQ Savant 1.4).
- **Prohibido:** escribir en `main` o `develop` durante un issue, autoaprobarse, fusionar sin evaluación.

## Gates

| Gate | Nombre | Qué lo cierra |
|---|---|---|
| **G0** | Gobierno | CV-01: ramas, CI en las tres ramas, workflows congelados, CODEOWNERS, documentación de la limitación de protección |
| **G1** | Contrato y datos | CV-02..CV-05: toolchain, contrato runtime, migración de consumidores, panel concurrente |
| **G2** | Motor LaTeX | CV-06..CV-12: generadores ES/EN, plantilla, seguridad, compilación hermética, ATS, workflow de artefactos |
| **G3** | Traducción | CV-13..CV-16: mock, proveedor, pipeline incremental con lock, panel EN de solo lectura |
| **G4** | Integración | CV-17..CV-20: sustitución de Playwright, gates y mutaciones, auditoría adversarial, runbook y rollback |
| **G5** | QA en `develop` | CV-21: QA funcional completo con evidencia y aprobación explícita |
| **G6** | Release a `main` | CV-22: promoción, verificación post-despliegue, tag y limpieza |

Un gate no se cierra por tener los issues abiertos: se cierra cuando su evidencia está verificada y aprobada.

## Carriles

| Carril | Issues | Regla |
|---|---|---|
| **L0 Gobierno** | CV-01 | Base de todo |
| **L1 Datos/panel** | CV-03 → CV-04 → CV-05 | Serializado |
| **L2 LaTeX** | CV-02, CV-06 → CV-07 → CV-08 → CV-09 → CV-10 → CV-11 → CV-12 | CV-02 puede ir en paralelo con L1 |
| **L3 Traducción** | CV-13 → CV-14 → CV-15 → CV-16 | CV-15 depende también de CV-09 |
| **L4 Integración** | CV-17 → CV-18 → CV-19 → CV-20 | Solo tras L1+L2+L3 |
| **L5 QA** | CV-21 | Solo tras G4 aprobado |
| **L6 Release** | CV-22 | Solo tras aprobación de CV-21 |

Máximo recomendado: **3 carriles en paralelo**. Archivos de escritura única (no paralelizar): `public/cv/*.pdf`, `content/cv/en.json`, `content/cv/*lock*.json` y `.github/workflows/cv.yml`.

## Resumen

| ID | Título | Fase | Depende de | Carril | Gate |
|---|---|---|---|---|---|
| CV-01 | Gobierno de ramas, CI y congelación del pipeline anterior | 0 | — | L0 | G0 |
| CV-02 | Toolchain Tectonic/Nix y fuentes vendorizadas | 0 | CV-01 | L2 | G1 |
| CV-03 | Contrato CV v2 y migración de contenido | 0 | CV-01 | L1 | G1 |
| CV-04 | Migración de todos los consumidores | 0 | CV-03 | L1 | G1 |
| CV-05 | Publicación concurrente del panel y cambio a `develop` | 0 | CV-04 | L1 | G1 |
| CV-06 | Modelo de documento y generador TeX para ES | 1 | CV-02, CV-03 | L2 | G2 |
| CV-07 | Plantilla LaTeX y sistema visual | 1 | CV-06 | L2 | G2 |
| CV-08 | Seguridad TeX, Unicode y URLs | 1 | CV-06, CV-07 | L2 | G2 |
| CV-09 | Generador EN y paridad estructural | 1 | CV-07, CV-08 | L2 | G2 |
| CV-10 | Compilación hermética y lock de frescura | 1 | CV-09 | L2 | G2 |
| CV-11 | Verificador PDF/ATS y paridad web/PDF | 1 | CV-10 | L2 | G2 |
| CV-12 | Workflow de artefactos sin escritura en `main` | 1 | CV-11 | L2 | G2 |
| CV-13 | Interfaz de traducción y mock determinista | 2 | CV-01 | L3 | G3 |
| CV-14 | Adaptador OpenAI-compatible endurecido | 2 | CV-13 | L3 | G3 |
| CV-15 | Pipeline incremental, glosario, lock y revisión humana | 2 | CV-09, CV-14 | L3 | G3 |
| CV-16 | Panel EN de solo lectura y nueva doctrina de traducción | 2 | CV-05, CV-15 | L3 | G3 |
| CV-17 | Sustitución del pipeline Playwright y conservación de URLs | 3 | CV-12, CV-16 | L4 | G4 |
| CV-18 | Gates completos y matriz de mutaciones | 3 | CV-17 | L4 | G4 |
| CV-19 | Auditoría adversarial de la feature integrada | 3 | CV-18 | L4 | G4 |
| CV-20 | Documentación, runbook y rollback | 3 | CV-19 | L4 | G4 |
| CV-21 | Integración a `develop` y QA funcional completo | 4 | CV-20 | L5 | G5 |
| CV-22 | Promoción a `main`, verificación y limpieza | 5 | CV-21 + aprobación | L6 | G6 |

---

## Fase 0 · Gobierno y fundaciones

### CV-01 · Gobierno de ramas, CI y congelación del pipeline anterior

- **Rama:** `cv/CV-01-gobierno` · **PR →** `feature/cv-latex` · **Depende de:** — · **Gate:** G0

**Alcance**

- Crear `develop` y `feature/cv-latex` desde `origin/main`.
- Actualizar triggers de CI para `main`, `develop` y `feature/cv-latex` (push y PR).
- Congelar el workflow CV actual para impedir que siga escribiendo PDFs en `main`.
- Congelar también Miniaturas durante la campaña para evitar carreras de escritores.
- Intentar configurar protección de ramas y documentar el resultado real.
- Crear `CODEOWNERS`, `BACKLOG.md`, `SEGUIMIENTO.md` y `G0-GOBIERNO.md`.

**Aceptación**

- Las tres ramas existen y CI está configurado para push/PR en `feature/cv-latex`. La PR de prueba se abrirá tras APPROVE; no se declara ejecutada en CV-01.
- Ningún workflow de PR tiene `contents: write`.
- `cv.yml` es manual y de solo lectura; `Miniaturas` está deshabilitado.
- `CODEOWNERS` declara a `@enerBydev` (sin afirmar que GitHub lo aplique).
- La protección de ramas rechazada (HTTP 403) queda documentada con controles compensatorios; **no se afirma que exista protección**.
- `actionlint` y `just ci` verdes.

**Pruebas negativas**

- Reintroducir `git push origin main` en una copia de `cv.yml` debe hacer fallar la guarda estática.
- Un trigger `push: branches: [main]` o un path `public/cv/**` en una copia debe hacerla fallar.
- Un PR a `develop` sin CI configurada debe quedar detectado, no pasar como “sin checks”.

---

### CV-02 · Toolchain Tectonic/Nix y fuentes vendorizadas

- **Rama:** `cv/CV-02-toolchain` · **PR →** `feature/cv-latex` · **Depende de:** CV-01 · **Gate:** G1

**Alcance**

- Añadir `tectonic`, `poppler-utils`, `qpdf`, `mupdf` y `actionlint` al entorno Nix.
- Vendorizar TTF/OTF y licencias.
- Preparar bundle/caché y receta `just cv-toolchain`.

**Aceptación**

- Versiones exactas impresas.
- Un documento mínimo compila con las fuentes fijadas.
- Tras preparar la caché, compila con `--only-cached` y sin red.

**Pruebas negativas**

- Eliminar el bundle de la caché debe producir un error explícito.
- Quitar una fuente debe impedir la compilación, no provocar sustitución silenciosa.

---

### CV-03 · Contrato CV v2 y migración de contenido

- **Rama:** `cv/CV-03-contrato` · **PR →** `feature/cv-latex` · **Depende de:** CV-01 · **Gate:** G1

**Alcance**

- Crear `content/cv/es.json` y `content/cv/en.json`.
- Crear un esquema runtime compartido, no solo tipos TS con `as`.
- Definir política para claves desconocidas y futuras.
- Diseñar `content/cv/lock.json` y `traduccion.lock.json`.
- Mantener temporalmente compatibilidad con `content/cv.json` para rollback.

**Aceptación**

- La migración es deep-equal con el ES/EN actual.
- El EN actual queda registrado como humano.
- App, endpoint, pruebas y generador pueden usar el mismo validador.
- `typecheck`, pruebas y build pasan.

**Pruebas negativas**

- Falta una clave, `codigo` incorrecto o slug duplicado → error nombrado.
- Una clave desconocida no desaparece silenciosamente al republicar.

---

### CV-04 · Migración de todos los consumidores

- **Rama:** `cv/CV-04-consumidores` · **PR →** `feature/cv-latex` · **Depende de:** CV-03 · **Gate:** G1

**Alcance**

- Actualizar `app/data/cv.ts`, `HojaCV.vue`, páginas `/cv`, panel y endpoint.
- Actualizar `verificacion/cableado.mjs` y `recorrido.mjs`.
- Mover `contactoCV.ubicacion` a una forma localizada; actualmente está fijada en español incluso para EN.
- Mantener la compatibilidad temporal del agregado.

**Aceptación**

- `/cv` y `/cv/en` muestran el mismo contenido que antes de la migración.
- `just ci`, `just cableado`, `just recorrido` y `just build` verdes.
- Los archivos crudos se devuelven sin reconstruir objetos que puedan perder claves.

**Pruebas negativas**

- Un payload que solo contiene ES no puede borrar EN.
- Un destacado inexistente no puede desaparecer del PDF sin error.

---

### CV-05 · Publicación concurrente del panel y cambio a `develop`

- **Rama:** `cv/CV-05-panel` · **PR →** `feature/cv-latex` · **Depende de:** CV-04 · **Gate:** G1

**Alcance**

- Añadir `baseSha` y hashes de los archivos cargados por el panel.
- Responder `409` si la rama cambió durante la edición.
- Cambiar el destino de publicación a `develop`.
- Explicar en la UI el estado “publicado en develop, no en producción”.

**Aceptación**

- Dos publicaciones concurrentes: una 200 y una 409.
- Un solo commit por publicación.
- No se usa `force`.
- El token y las respuestas GitHub no aparecen en logs.

**Pruebas negativas**

- Eliminar `baseSha` debe hacer fallar la prueba de concurrencia.
- Un panel viejo no puede sobrescribir una traducción o contenido más reciente.

---

## Fase 1 · Modelo, plantilla y seguridad LaTeX

### CV-06 · Modelo de documento y generador TeX para ES

- **Rama:** `cv/CV-06-generador-es` · **PR →** `feature/cv-latex` · **Depende de:** CV-02, CV-03 · **Gate:** G2

**Alcance**

- Crear una vista pura y normalizada del CV.
- Compartir la resolución de proyectos/categorías entre web y generador.
- Generar `build/cv/enerby-cv-es.tex`.
- Añadir golden files y clasificación de todas las hojas del esquema.

**Aceptación**

- Mismo input → mismo `.tex`.
- Toda cadena del JSON está clasificada como visible, estructural, i18n o excluida.
- Un campo nuevo sin clasificar rompe el gate.

**Pruebas negativas**

- Quitar una sección del generador rompe el golden.
- Un slug inexistente produce error, no una sección incompleta.

---

### CV-07 · Plantilla LaTeX y sistema visual

- **Rama:** `cv/CV-07-plantilla` · **PR →** `feature/cv-latex` · **Depende de:** CV-06 · **Gate:** G2

**Alcance**

- A4, una columna, geometría, tipografía, colores, secciones, listas y metadatos.
- Fuentes vendorizadas.
- Sin tablas para el contenido principal, sin multicolumnas ATS y sin texto convertido en imagen.
- Control de cortes de página y entradas huérfanas.

**Aceptación**

- PDF ES y EN de fixture en 2–3 páginas.
- Fuentes embebidas.
- Sin `Missing character`, referencias rotas ni overfull grave.
- Revisión visual de PNGs generados.

**Pruebas negativas**

- Fuente no embebida, texto blanco, emoji sin glifo o contenido fuera de página → gate rojo.

---

### CV-08 · Seguridad TeX, Unicode y URLs

- **Rama:** `cv/CV-08-seguridad-tex` · **PR →** `feature/cv-latex` · **Depende de:** CV-06, CV-07 · **Gate:** G2

**Alcance**

- Escape por contexto para cuerpo, metadatos y URLs.
- Normalización Unicode NFC.
- Rechazo de controles, NUL, bidi peligroso y longitudes excesivas.
- Lista blanca de esquemas URL.
- Compilación con `--untrusted`.

**Aceptación**

- Corpus adversarial compilado o rechazado de forma controlada.
- Ningún dato se interpola como TeX crudo.
- Solo anotaciones `http`, `https` y `mailto`.

**Pruebas negativas**

- `\input{/etc/passwd}` nunca introduce `root:` en el PDF.
- `\write18{...}` nunca crea archivos.
- `\end{document}` aparece como texto o se rechaza.
- `javascript:` se rechaza.
- `%`, `$`, llaves y barras no alteran la estructura.

---

### CV-09 · Generador EN y paridad estructural

- **Rama:** `cv/CV-09-generador-en` · **PR →** `feature/cv-latex` · **Depende de:** CV-07, CV-08 · **Gate:** G2

**Alcance**

- Generar el documento EN con el mismo modelo.
- Etiquetas curadas por idioma.
- Paridad de secciones, slugs, entradas y listas.
- Política explícita para fechas y ubicación.

**Aceptación**

- ES y EN tienen la misma estructura.
- Ningún rótulo español indebido aparece en EN.
- Ambos documentos pasan compilación y extracción.

**Pruebas negativas**

- Eliminar una viñeta EN rompe la paridad.
- El mock no puede devolver simplemente el texto español y pasar como traducción.

---

### CV-10 · Compilación hermética y lock de frescura

- **Rama:** `cv/CV-10-compilacion-lock` · **PR →** `feature/cv-latex` · **Depende de:** CV-09 · **Gate:** G2

**Alcance**

- Compilar a una salida temporal.
- Calcular hashes de entradas, PDF y salida semántica.
- Incorporar `SOURCE_DATE_EPOCH`.
- Sustituir el test de frescura por fechas de commit.
- Añadir verificación del lock al build de Nuxt mediante un módulo/hook de build, no código cliente.

**Lock: entradas mínimas**

- ES, EN y traducción.
- Proyección de `proyectos.json`.
- Proyección de `perfil.ts`.
- Plantilla y generador.
- Glosario y política.
- Fuentes.
- Versión/bundle de Tectonic.

**Aceptación**

- Cambiar una palabra fuente invalida el lock.
- Cambiar un byte del PDF invalida el lock.
- `touch` o reformateo JSON sin cambio semántico no lo invalida.
- Si la salida semántica no cambió, se conserva el PDF anterior y no se genera un commit vacío.

**Pruebas negativas**

- Cambiar teléfono, fuente, stack de un destacado o bundle debe invalidar el PDF correspondiente.

---

### CV-11 · Verificador PDF/ATS y paridad web/PDF

- **Rama:** `cv/CV-11-verificador-ats` · **PR →** `feature/cv-latex` · **Depende de:** CV-10 · **Gate:** G2

**Alcance**

- `pdftotext -raw` y `-layout`.
- Segundo extractor independiente: `mutool` o pdfminer.
- `pdffonts`, `pdfinfo`, `qpdf --json`.
- Cajas de texto y anotaciones URI.
- Cobertura campo a campo y paridad con `/cv`.

**Aceptación**

- Secciones en orden.
- Contacto y teléfono presentes en PDF.
- Teléfono ausente del HTML indexable sin query.
- Sin texto duplicado, invisible, recortado o fuera de MediaBox.
- Sin keywords en metadatos que no existan visiblemente en el documento.

**Pruebas negativas**

Fixtures que fallan individualmente por: PDF vacío, texto blanco o a 4 pt, fuente sin embeber, sección desordenada, viñeta duplicada, teléfono ausente, URL `javascript:`, texto fuera de página.

---

### CV-12 · Workflow de artefactos sin escritura en `main`

- **Rama:** `cv/CV-12-workflow-artefactos` · **PR →** `feature/cv-latex` · **Depende de:** CV-11 · **Gate:** G2

**Alcance**

- Reescribir `cv.yml`.
- PRs: verificación con `contents: read`, sin secretos.
- Regeneración en ramas confiables o `workflow_dispatch`.
- Apertura de PR a `develop`; nunca push a `main`.
- Jobs separados para traducción, compilación, verificación y publicación de artefactos.
- Artefactos PDF/PNG/informes para revisión.

**Aceptación**

- El job de compilación no recibe la clave del traductor.
- Los archivos generados no están en sus propios paths de disparo.
- Una segunda ejecución sin cambios no crea PR ni commit.
- La concurrencia no cancela una escritura a medias.

**Pruebas negativas**

- Añadir `public/cv/**` a los paths del generador → test de bucle rojo.
- Usar `pull_request_target` con código del PR y secretos → gate de seguridad rojo.
- Reintroducir escritura en `main` → test rojo.

---

## Fase 2 · Traducción incremental

### CV-13 · Interfaz de traducción y mock determinista

- **Rama:** `cv/CV-13-traduccion-mock` · **PR →** `feature/cv-latex` · **Depende de:** CV-01 · **Gate:** G3

**Alcance**

- Interfaz `Traductor`.
- Unidad de traducción y política por campo.
- Mock indexado por hash de texto y contexto.
- Fixtures para todas las unidades actuales.

**Aceptación**

- Dos ejecuciones producen exactamente el mismo EN.
- Funciona sin red.
- Una unidad desconocida falla; nunca cae al español.
- El mock está prohibido en builds de release.

**Pruebas negativas**

- Una unidad sin fixture debe fallar de forma nombrada, no devolver el texto ES.

---

### CV-14 · Adaptador OpenAI-compatible endurecido

- **Rama:** `cv/CV-14-proveedor` · **PR →** `feature/cv-latex` · **Depende de:** CV-13 · **Gate:** G3

**Variables**

```text
CV_TRADUCCION_BASE_URL
CV_TRADUCCION_API_KEY
CV_TRADUCCION_MODEL
```

**Alcance**

- Temperatura 0 y modelo fijado.
- Timeout, límite de bytes y reintentos solo para 429/5xx.
- HTTPS y host permitido.
- Sin redirecciones.
- Validación estricta de salida.
- Cassettes para CI y smoke real manual/programado.

**Aceptación**

- Pruebas con servidor local para 200, 400, 429, 500, timeout, JSON inválido y esquema incorrecto.
- La clave nunca aparece en errores o logs.
- Una respuesta con claves adicionales se rechaza.

**Seguridad**

El host no se toma de un archivo editable por una PR con secretos disponibles; vive en un GitHub Environment protegido.

**Pruebas negativas**

- Redirección a otro host → rechazo.
- `http://` → rechazo.
- Clave en el mensaje de error → prueba roja.

---

### CV-15 · Pipeline incremental, glosario, lock y revisión humana

- **Rama:** `cv/CV-15-pipeline-incremental` · **PR →** `feature/cv-latex` · **Depende de:** CV-09, CV-14 · **Gate:** G3

**Alcance**

- Hash por contenido y contexto, no por posición de array.
- Reordenar una viñeta no la retraduce.
- Cambiar proveedor/modelo/prompt/glosario invalida lo correspondiente.
- EN actual sembrado como humano.
- Escritura atómica de EN y lock.
- `--dry-run`, `--check` y presupuesto máximo de llamadas.

**Aceptación**

- Cambiar una viñeta envía exactamente una unidad al proveedor.
- Solo cambia esa viñeta en EN.
- Un fallo a mitad no deja EN o lock parcialmente escritos.
- Placeholders, cifras, URLs y tecnologías se conservan.
- Una unidad `maquina` impide release hasta pasar a `revisado`.

**Pruebas negativas**

- Un lock desactualizado → `--check` rojo.
- Superar el presupuesto → aborta sin escribir.

---

### CV-16 · Panel EN de solo lectura y nueva doctrina de traducción

- **Rama:** `cv/CV-16-panel-en` · **PR →** `feature/cv-latex` · **Depende de:** CV-05, CV-15 · **Gate:** G3

**Alcance**

- EN visible con estado `humano`, `maquina`, `revisado` y `pendiente`.
- Endpoint rechaza intentos de escribir EN generado.
- Revisión de traducciones mediante diff.
- Actualizar `app/utils/traducir.ts`, `Cortesia.vue` y `pruebas/traducir.test.ts`.

**Aceptación**

- Escribir EN completo desde el endpoint devuelve 400.
- El panel no presenta la traducción automática como si fuera humana.
- La documentación deja de afirmar que todo EN se escribe manualmente.

**Pruebas negativas**

- El traductor intenta modificar `otroIdiomaRuta` → error.
- Un override sobre una unidad ES que ya no existe → error explícito.

---

## Fase 3 · Integración y gates

### CV-17 · Sustitución del pipeline Playwright y conservación de URLs

- **Rama:** `cv/CV-17-sustitucion-playwright` · **PR →** `feature/cv-latex` · **Depende de:** CV-12, CV-16 · **Gate:** G4

**Alcance**

- `just cv` pasa a usar LaTeX.
- Retirar `verificacion/cv.mjs`.
- Actualizar `pruebas/telefono.test.ts`, que actualmente inspecciona ese script.
- Regenerar los PDF versionados.
- Mantener `?imprimir=1` únicamente para impresión web, si se decide conservarlo.

**Aceptación**

- `/cv`, `/cv/en` y ambos PDF responden 200.
- Content-Type PDF correcto.
- Teléfono en PDF y fuera del HTML.
- No quedan referencias al generador anterior.

**Regla anti-conflictos**

Único issue de la campaña autorizado a modificar directamente los PDF versionados en `public/cv/`; el resto trabaja en `build/cv/`.

---

### CV-18 · Gates completos y matriz de mutaciones

- **Rama:** `cv/CV-18-gates-mutaciones` · **PR →** `feature/cv-latex` · **Depende de:** CV-17 · **Gate:** G4

**Alcance**

- Recetas `cv-tex`, `cv-pdf`, `cv-ats`, `cv-lock`, `cv-verificar`, `cv-traducir`, `cv-revisar`.
- Las pruebas puras y baratas entran en `just ci`.
- Compilación y ATS se cablean a workflows, no solo al justfile.
- Registrar duraciones y presupuesto.

**Aceptación**

- `just ci` sigue siendo un gate barato.
- `just cv-verificar` queda obligatoriamente cableado a PRs que tocan el CV.
- Ningún gate usa `|| true`, patrones vacíos o `continue-on-error` para ocultar fallos.
- La matriz de mutaciones demuestra que cada control puede ponerse rojo.

**Pruebas negativas**

- Desactivar una mutación debe hacer fallar la matriz, no saltarla en silencio.

---

### CV-19 · Auditoría adversarial de la feature integrada

- **Rama:** `cv/CV-19-auditoria-adversarial` · **PR →** `feature/cv-latex` · **Depende de:** CV-18 · **Gate:** G4

**Alcance**

- Revisar `origin/main...feature/cv-latex`.
- Ejecutar todas las mutaciones.
- Revisar secretos, workflows, determinismo, cobertura y archivos fuera de alcance.
- Regenerar todos los artefactos desde una base limpia.

**Aceptación**

- `just ci`, `cv-verificar`, `cableado`, `recorrido`, `actionlint` y gitleaks verdes.
- Dos ejecuciones limpias producen el mismo hash semántico.
- Segunda regeneración sin cambios: cero diff.
- Informe `AUDITORIA.md` sin bloqueantes abiertos.

---

### CV-20 · Documentación, runbook y rollback

- **Rama:** `cv/CV-20-docs-runbook` · **PR →** `feature/cv-latex` · **Depende de:** CV-19 · **Gate:** G4

**Alcance**

- Actualizar `ARCHITECTURE.md`, `docs/estado.md`, README y runbook.
- Documentar proveedor, secretos, caché, revisión EN, regeneración y recuperación.
- Ensayar rollback en una rama temporal.
- Mantener la compatibilidad necesaria para no perder contenido publicado durante una reversión.

**Aceptación**

- Un evaluador independiente sigue el runbook desde un checkout limpio y reproduce el resultado.
- El rollback devuelve el pipeline anterior y los PDF anteriores sin URLs rotas.
- No quedan instrucciones que referencien el generador eliminado.

---

## Fase 4 · QA funcional en `develop`

### CV-21 · Integración a `develop` y QA funcional completo

- **Rama:** `cv/CV-21-qa-develop` · **PR →** `feature/cv-latex` → `develop` · **Depende de:** CV-20 · **Gate:** G5

**Solo se abre después de G4 aprobado. La aprobación de QA habilita CV-22; no lo ejecuta.**

**Entorno**

- Preview de Cloudflare Pages para `develop`.
- Access verificado para ese preview.
- Repositorio/rama sandbox para las pruebas de publicación del panel.
- Token de pruebas limitado al sandbox, para no modificar contenido real.
- Proveedor real solo en un smoke controlado y con presupuesto pequeño.

**Escenarios obligatorios**

1. Abrir `/cv`, `/cv/en` y descargar ambos PDF.
2. Comprobar Content-Type, páginas, fuentes, enlaces y extracción ATS.
3. Verificar teléfono presente en PDF y ausente del HTML indexable.
4. Editar una viñeta ES desde el panel.
5. Confirmar que se envía exactamente una unidad a traducción.
6. Revisar el EN generado y marcarlo como revisado.
7. Generar PR con EN, PDF y lock; verificarla y fusionarla.
8. Confirmar que el preview final contiene todo sincronizado.
9. Intentar escribir EN desde el endpoint: debe devolver 400.
10. Publicar con `baseSha` viejo: debe devolver 409.
11. Repetir el workflow sin cambios: no debe generar commit ni PR.
12. Manipular un PDF sin actualizar el lock: build/verificación en rojo.
13. Simular proveedor caído: no se publica ninguna escritura parcial.
14. Compilar una entrada LaTeX maliciosa: sin acceso a archivos, secretos o red.
15. Revisar visualmente los PNG de todas las páginas.
16. Confirmar que el repositorio y la rama `main` de producción no fueron modificados.

**Evidencia**

`docs/trabajo/cv-latex/QA-DEVELOP.md` con URLs del preview, runs de GitHub Actions, SHAs exactos, hashes de PDF, resultados de extractores, capturas/artefactos, incidencias y correcciones, y **aprobación explícita para release**.

Si aparece un bloqueante, se abre un issue `CV-21.x`, vuelve al ciclo desarrollador/evaluador y **se invalida la aprobación de QA anterior**.

---

## Fase 5 · Release

### CV-22 · Promoción a `main`, verificación y limpieza

- **Rama:** `cv/CV-22-release` · **PR →** `main` (`develop` → `main`) · **Depende de:** CV-21 + aprobación humana explícita · **Gate:** G6

**Solo se ejecuta después de la aprobación explícita del QA de CV-21. Sin esa aprobación no se abre el PR a `main`.**

**Precondiciones**

- QA de `develop` aprobado.
- Todas las traducciones en estado permitido para release.
- Todos los artefactos incluidos en el PR antes del merge.
- Checks verdes sobre el SHA exacto que se va a fusionar.
- Aprobación humana explícita.

**Release**

- PR `develop → main`.
- Sin bot escribiendo después del merge.
- Verificación post-despliegue de: `/cv`, `/cv/en`, ambos PDF, hashes y lock, teléfono, extracción ATS y enlaces de descarga.
- Tag `cv-latex-v1` y notas con hashes de artefactos.
- Comprobación de que no aparecen commits automáticos posteriores en `main`.

**Cierre**

- Cerrar issues con enlaces a evidencia.
- Eliminar worktrees solo si están limpios, fusionados y sin procesos activos.
- Eliminar ramas de issues ya integradas.
- Conservar `develop`.
- Mantener los documentos de QA, auditoría y runbook.

---

## DAG de ejecución

```text
CV-01
 ├── CV-02 ───────────────────────────────┐
 ├── CV-03 → CV-04 → CV-05                │
 │      │                                 │
 │      └──────────────┐                  │
 │                     ▼                  ▼
 │                    CV-06 → CV-07 ─┐
 │                       │            │
 │                       └────────────┼── CV-08
 │                                    ▼
 │                                   CV-09
 │                                    │
 ├── CV-13 → CV-14                    ▼
 │              │                    CV-10 → CV-11 → CV-12
 │              └──────────┐             │
 │                         ▼             │
 │                        CV-15          │
 │                         │             │
 │                         ▼             │
 │                        CV-16          │
 │                         │             │
 └─────────────────────────┴─────────────┤
                                         ▼
                                        CV-17
                                         │
                                         ▼
                                        CV-18
                                         │
                                         ▼
                                        CV-19 → CV-20 → CV-21 → CV-22
```

## Regla de integración

Para integrar un issue:

```text
APPROVE del evaluador
+ CI verde
+ HEAD revisado == HEAD del PR
+ diff limitado al issue
+ artefactos regenerados cuando corresponda
+ lock consistente
```

Después del merge: guardar evidencia, confirmar la rama fusionada, confirmar worktree limpio y sin procesos, eliminar el worktree sin `force` y eliminar la rama solo si está fusionada. No se borra trabajo incompleto, sucio o desconocido.
