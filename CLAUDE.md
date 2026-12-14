# Norte Student

App web para estudiantes de **2º de Bachillerato en Andalucía**. Toda la interfaz está en **español** y tiene que funcionar bien en móvil y tablet (mucha gente la usa desde el iPad o el teléfono).

Secciones (barra lateral):

- **Agenda**: tareas, estudio y exámenes en un calendario.
- **Biblioteca PAU**: exámenes completos de la PAU de Andalucía y ejercicios por tema, con soluciones.
- **Calculadora PAU**: nota de acceso y de admisión.
- **Notas**: notas del curso por asignatura (de la PAU y propias), con categorías y porcentajes, trimestres, recuperaciones, objetivos y medias de 2.º y de Bachillerato.
- **Ajustes**: modalidad de Bachillerato y asignaturas elegidas.

## Tecnología

- Frontend: React 19 + TypeScript, empaquetado con esbuild. Iconos: `lucide-react`. Validación: `zod`.
- Estilos: Tailwind CSS v4 + CSS propio (la mayoría son clases propias, no utilidades de Tailwind).
- Backend: Cloudflare Worker (`src/cloud-worker.ts`) con base de datos D1 (SQLite) y login con Google OAuth.

## Estructura

```
src/client.tsx              entrada del frontend → monta src/app/study-v2.tsx
src/app/study-v2.tsx        pantalla principal: navegación, Agenda, Biblioteca PAU
src/app/grades.tsx          sección Notas: vista general y avisos (grades-subject.tsx asignatura, grades-config.tsx configuración, grades-charts.tsx gráficas SVG, grades-agenda.tsx botón de nota en la Agenda, grades-ui.tsx piezas: ventanas, pestañas, paginador)
src/app/pau-calculator.tsx  Calculadora PAU
src/app/subject-settings.tsx, bach-track-picker.tsx   Ajustes
src/app/pau-library.ts      carga los datos de la Biblioteca (índice al abrir, asignatura al entrar)
src/app/exam-answers.tsx    respuestas de la Biblioteca (claves oficiales, enlaces a soluciones)
src/app/api/workspace/route.ts   API: GET y POST /api/workspace (POST con campo "action")
src/lib/planner.ts          acceso a D1 (readWorkspace, saveEntry…)
src/lib/grades-math.ts      cálculos de Notas (puro, sin dependencias), también «¿qué nota necesito?»; grades-alerts.ts avisos; grades-format.ts formato de notas; grades-schema.ts zod; grades-store.ts D1; grades-model.ts une datos y asignaturas
src/lib/pau-scenario.ts     escenario guardado de la Calculadora PAU (clave pau_scenario de settings)
src/lib/pau-model.ts        modelo único de exámenes y ejercicios PAU (tipos + zod)
src/lib/subjects.ts         ids, nombres y colores de las asignaturas
src/lib/bach-track.ts       modalidades y asignaturas por defecto
src/lib/*.json              fuentes de los datos PAU (índices, claves, enlaces)
scripts/                    datos PAU: build-pau-data.ts (genera), check-pau.ts (valida), report-pau.ts (informe) y sus tests
docs/PAU-DATOS.md           informe de los datos PAU (generado con npm run report:pau)
src/cloud-worker.ts         Worker: login Google, sesiones, API y archivos estáticos
src/styles.css              entrada de estilos (importa app/globals.css, app/access.css y app/grades.css)
web/                        lo que se publica (estáticos + compilados)
web/pau-data/               datos PAU unificados que lee la Biblioteca (generados)
schema.sql                  tablas de D1
```

**Archivos que no se usan** (vienen de una versión anterior hecha con otra herramienta y no se compilan): `src/app/chatgpt-auth.ts`, `src/app/mcp/`, `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/study-app.tsx`, `src/lib/connector*`, `src/lib/utils.ts`, `src/server.ts`, `src/sqlite.ts` y `src/drizzle/`. No los modifiques ni dependas de ellos. Se pueden borrar más adelante en una tarea aparte.

## Archivos compilados: no editar a mano

`web/client.js`, `web/estudio.css`, `worker.mjs` y `web/pau-data/` se generan con `npm run build`. Todos los cambios se hacen en `src/` (o en las fuentes de los datos PAU) y después se compila. Los compilados se suben al repositorio porque `Publicar.command` y Cloudflare los usan tal cual.

## Comandos

```
npm install          dependencias
npm run build        genera web/pau-data y compila frontend, CSS y Worker
npm run typecheck    comprobación de tipos (tiene que quedar sin errores)
npm test             tests (node:test, archivos src/**/*.test.ts y scripts/**/*.test.ts)
npm run build:pau    solo genera web/pau-data a partir de las fuentes
npm run check:pau    valida web/pau-data (esquema, ids, rutas, duplicados y que esté al día)
npm run report:pau   vuelve a escribir docs/PAU-DATOS.md
```

Los tests y los scripts se ejecutan sin compilar (`node --experimental-strip-types`): los módulos que usan (`src/lib/grades-*.ts`, `src/lib/pau-model.ts`, `scripts/*.ts`) importan con extensión `.ts`, usan `import type` para los tipos y no dependen de React ni de `cloudflare:workers`.

Para probar en local con D1 hace falta un `wrangler.json` con el binding `DB`. El `wrangler.json` del repo no lo tiene: `Publicar.command` lo añade al desplegar. Usa un config temporal fuera del repo con `d1_databases`, ejecuta `schema.sql` con `wrangler d1 execute DB --local` y crea una sesión de prueba en la tabla `sessions` (el campo digest es el SHA-256 de la cookie `__Host-norte-session`). No subas ese config al repo.

Para publicar, el dueño ejecuta `Publicar.command` desde un Mac (ver `LEEME.txt`). No despliegues tú.

## Datos de usuario (D1)

- Tablas en `schema.sql`: `entries` (agenda), `progress` (ejercicios hechos), `settings` (clave-valor por usuario) y `sessions`.
- Notas: `grade_items` (notas y recuperaciones) y `subject_grading` (configuración por asignatura en JSON). La media de 1.º va en `settings` con la clave `grades_first_year` y los avisos descartados con la clave `grades_dismissed`. `grade_items.entry_id` enlaza una nota con un examen de la Agenda (vacío si no lo está); al borrar el examen, la nota se queda y solo se desenlaza. Las filas antiguas `grade:<uuid>` de `settings` eran de prueba: la app ya no las lee, pero no se han borrado.
- **Nunca se pueden perder datos de usuarios.** Todo cambio de tablas va en `schema.sql` con `CREATE TABLE IF NOT EXISTS` o `ALTER` seguros, con una migración que se pueda repetir sin duplicar ni borrar nada.
- Toda entrada en el servidor se valida con zod. Límite de 30 KB por petición POST.

## Ejercicios PAU (Andalucía)

- **Modelo único** en `src/lib/pau-model.ts`: examen (asignatura, año, convocatoria, PDF, criterios, fuente) y ejercicio (examen, número, bloque, temas, tipo de recorte `ejercicio`/`bloque`/`pagina`, imágenes, enunciado en texto con su origen, puntuación y solución).
- La Biblioteca lee **`web/pau-data/`**: `index.json` (resumen por asignatura, se carga al abrir la app) y un archivo por asignatura (se carga al entrar en ella). Se genera con `npm run build:pau`: **no lo edites a mano**.
- Las **fuentes** siguen con sus formatos antiguos y son las que se editan: `web/pau-catalog.json`, `web/pau-exercises-extra.json`, `src/lib/exam-index.json`, `src/app/practice.ts`, `src/app/pau-*-solutions.ts` y el resto de la lista `PAU_SOURCES` de `scripts/pau-sources.ts`. `scripts/pau-convert.ts` las pasa al modelo único.
- **Los ids de los ejercicios no se cambian nunca**: la tabla `progress` guarda el progreso de los alumnos con ellos. Si un ejercicio nuevo choca con otro, se le da un id nuevo (por ejemplo, con `-bis`).
- Después de tocar datos: `npm run build:pau` y `npm run check:pau` (tiene que decir «todo correcto»). Comprueba que todo cumple el esquema, que los ids no se repiten, que todas las rutas a archivos existen, que no hay ejercicios duplicados y que cada ejercicio es de un examen.
- Archivos: PDFs en `web/pau/` (y subcarpetas), recortes en `web/exercises/` e imágenes en `web/pau-practice/`.
- Qué datos hay y qué falta (simulacros, enunciados en texto, enlaces externos): `docs/PAU-DATOS.md`.
- Por ahora todo es de la PAU de Andalucía. Las asignaturas están en `src/lib/subjects.ts`.

## Principios de diseño

- **Sencillez ante todo**: cada pantalla muestra solo lo esencial; lo secundario aparece al hacer clic.
- **Pocos botones a la vista**: una acción principal clara por pantalla.
- **Nada de texto de relleno** en la interfaz.
- **Estética cuidada y coherente** en toda la app; mucho aire, nada amontonado.
- Antes de añadir un botón o apartado, **plantéate si se resuelve con lo que ya hay**.

## Principio de diseño: la pantalla cabe en la ventana

- En ordenador e iPad, cada pantalla cabe entera en la ventana: **la página no hace scroll vertical**. Todo se navega con clics (pestañas, tarjetas que abren paneles, vistas que se sustituyen, botones atrás/siguiente).
- Si algo no cabe, no se alarga la página: se divide en pestañas o pasos, o se pagina (por ejemplo, "1 de 3" con flechas).
- El diseño se adapta al **alto** de la ventana, no solo al ancho. Pruébalo en 1366×768, 1920×1080 e iPad horizontal (1080×810) y vertical (810×1080).
- En móvil se permite scroll, pero con la misma navegación por clics.
- Cómo lo hace Notas: `main.fit-screen` ocupa el alto de la ventana con `@media (min-width: 761px) and (min-height: 560px)` (`src/app/grades.css`); la misma consulta está en `FIT_QUERY` de `src/app/grades-ui.tsx` (tienen que coincidir). Las listas miden su hueco con `useElementSize` y reparten en páginas con `usePages` y `Pager`; los formularios van en ventanas (`Modal`).
- Las secciones que aún no lo cumplen están en `PENDIENTES.md`.

## Forma de trabajar

- Una tarea cada vez. Haz commit al terminar cada una, con un mensaje claro en español.
- Antes de dar algo por terminado: `npm run build`, `npm run typecheck`, `npm test` y una prueba en local de lo que hayas tocado.
- Mantén el estilo visual actual (colores de `globals.css`, tarjetas por asignatura, `panel`, `primary`…).
- No uses `alert()` ni `confirm()`: usa confirmaciones dentro de la interfaz.
- Textos para estudiantes: claros, cortos y de tú.
- Al terminar, resume qué has cambiado y qué queda pendiente.
- Lo que veas que se puede mejorar fuera de la tarea va a `PENDIENTES.md`.
