# Norte Student

App web para estudiantes de **Bachillerato en Andalucía** (sobre todo de 2.º, con la PAU; también de 1.º). Toda la interfaz está en **español** y tiene que funcionar bien en móvil y tablet (mucha gente la usa desde el iPad o el teléfono).

Enlace de la app: **https://norte-student.nortbach.workers.dev** (el acceso con Google vuelve a `/auth/callback` de ese enlace).

Secciones (barra lateral):

- **Agenda**: tareas, estudio y exámenes en un calendario, con la cuenta atrás de la PAU y la racha («🔥 5 días»). Los bloques se arrastran a otro día; los eventos importados de Google Calendar se ven pero no se editan. «Añadir por voz» (micrófono): se dicta y la IA propone un borrador que se revisa antes de guardar. «Concentrarme» en cada tarea abre el modo concentración con su asignatura; arriba, las horas de concentración de la semana.
- **Biblioteca PAU**: por asignatura, temas, exámenes completos (del más nuevo al más viejo) y «Qué cae más» (en cuántos exámenes ha salido cada tema, desde siempre y en el modelo nuevo, y sus tipos de ejercicio). Los ejercicios se ven de uno en uno, con flechas (y ← → en el teclado) y soluciones; los ya transcritos y fiables, en texto con aspecto de examen («Ver original» enseña la imagen o el PDF). En cada ejercicio, «Explícame» abre un chat con la IA.
- **Calculadora PAU**: nota de acceso y de admisión, por pasos (Bachillerato, fase de acceso, admisión y objetivo) con el resultado siempre a la vista.
- **Notas**: notas del curso por asignatura (de la PAU y propias), por categorías y porcentajes o **por criterios** (cada prueba con sus criterios; un criterio es la media de las pruebas donde sale y el trimestre, la media de los criterios; una recuperación que «hace media con» su examen solo cuenta junto a él), con pruebas, subida por tema, bonus de lectura (≥ 5: suma nota/10 al trimestre, máx. 10), trimestres, recuperaciones, objetivos y medias de 2.º y de Bachillerato. «Importar plantilla»: la configuración de una clase con su código (p. ej. 2BA), con vista previa; si cambia, aviso con «Aplicar». Las notas de 1.º van aparte (sus asignaturas tienen ids propios, `…-1`) y dan la media de 1.º.
- **Profesor IA**: chat con la IA para dudas de estudio, con historial de conversaciones, fotos y micrófono (dictar: el texto queda en la caja para revisarlo).
- **Plan de estudio**: planes (objetivo PAU o examen del instituto, asignatura, temas, fecha, minutos al día, días de descanso y «Especifica», texto libre) que la IA reparte en sesiones; vista previa para editar, quitar o «Pedir cambios» (la IA puede cambiar también temas, ritmo y simulacros) y «Guardar en la agenda». Si quedan sesiones sin hacer, «Reorganizar» reparte lo que queda desde hoy. Simulacros, dentro de un plan o sueltos: «Exámenes reales» (ejercicios de la Biblioteca con la estructura del examen, ajustada a los temas elegidos) o «Generados por IA» (nivel 1-10, 8 = PAU), con texto libre para especificar; en una pantalla: el ejercicio con flechas y cronómetro a la izquierda y un mini chat para responder (escribir, dictar o foto) a la derecha; al terminar, corrección con IA de lo respondido o de 1-2 fotos de la hoja entera (nota por ejercicio y sobre 10) e historial.
- **Ajustes** (un apartado cada vez): curso (1.º o 2.º), modalidad y las asignaturas del curso elegido; Calendario (Google Calendar por iCal en los dos sentidos); Notificaciones (también «Recordarme mantener la racha»); Concentración (minutos de estudio y de descanso); Mis datos (descargar o borrar todo); Cuenta (nombre, correo, «Ver guía», privacidad, administración y cerrar sesión). Arriba, la apariencia.
- **Cuentas**: entrar con Google o con correo y contraseña (`/entrar`). La primera vez, bienvenida (nombre, curso, modalidad y asignaturas) y guía de 5 pantallas. `/privacidad` es pública. `/admin`, solo para los correos de `ADMIN_EMAILS`.
- **Modo concentración** (pomodoro): icono de temporizador en la barra superior de todas las secciones. Pantalla limpia con el tiempo, la asignatura, pausar y terminar; 25 min de estudio y 5 de descanso por defecto.

## Tecnología

- Frontend: React 19 + TypeScript, empaquetado con esbuild. Iconos: `lucide-react`. Validación: `zod`.
- Estilos: Tailwind CSS v4 + CSS propio (la mayoría son clases propias, no utilidades de Tailwind).
- Backend: Cloudflare Worker (`src/cloud-worker.ts`) con base de datos D1 (SQLite) y login con Google OAuth o con correo y contraseña (PBKDF2 con Web Crypto). Dos Cron Triggers (`triggers` en `wrangler.json`): cada 30 minutos importa los calendarios de Google y manda las notificaciones; cada minuto, la transcripción de ejercicios con la API de Gemini (ver «Transcripción de ejercicios»).
- App instalable (PWA): `web/manifest.webmanifest`, iconos en `web/icons/` y `web/sw.js` (solo notificaciones: no guarda nada en caché, así nunca enseña datos viejos). Notificaciones Web Push con VAPID hechas con Web Crypto (`src/lib/web-push.ts`, sin librerías).
- IA: Cloudflare Workers AI (binding `AI`). Fórmulas con KaTeX.

## Estructura

```
src/client.tsx              entrada del frontend → monta src/app/study-v2.tsx
src/app/study-v2.tsx        pantalla principal: navegación y apartados de Ajustes
src/app/library.tsx         Biblioteca PAU: asignaturas, temas, exámenes, «Qué cae más» y ejercicios de uno en uno (library.css)
src/app/agenda.tsx          Agenda: planning del día, calendario (mes o semana), cuenta atrás PAU, arrastrar con Deshacer, eventos de Google (agenda.css)
src/app/agenda-voice.tsx    Agenda: añadir por voz (borrador editable)
src/app/voice-recorder.ts   grabar con MediaRecorder (máx. 60 s), para la Agenda por voz y el micrófono de los chats (ai-dictate.tsx)
src/app/focus.tsx           modo concentración: temporizador (useFocus), botón de la barra superior, pantalla, resumen de la semana y Ajustes → Concentración (focus.css)
src/app/fit-screen.tsx      piezas para que la pantalla quepa en la ventana: FIT_QUERY, useFitScreen, useElementSize, usePages, Pager, Tabs
src/app/api-client.ts       peticiones a la API desde el navegador: errores siempre en español (errorText)
src/app/grades.tsx          sección Notas: vista general y avisos (grades-subject.tsx asignatura y formulario de nota, grades-config.tsx configuración y pruebas, grades-template.tsx importar plantilla y su aviso, grades-charts.tsx gráficas SVG, grades-agenda.tsx botón de nota en la Agenda, grades-ui.tsx piezas: ventanas, pestañas, paginador, ⓘ)
src/app/pau-calculator.tsx  Calculadora PAU: un paso cada vez y el resultado al lado (calculator.css)
src/app/settings.tsx        Ajustes: pestañas de apartados (settings.css)
src/app/subject-settings.tsx, bach-track-picker.tsx   Ajustes: curso, modalidad y asignaturas de 1.º y 2.º
src/app/calendar-settings.tsx   Ajustes > Calendario: enlace iCal propio y conectar Google Calendar
src/app/notification-settings.tsx   Ajustes > Notificaciones: activar en este dispositivo y qué recibir
src/app/my-data-settings.tsx   Ajustes > Mis datos: descargar (/api/export) y borrar todo (escribir BORRAR)
src/app/theme-settings.tsx, theme.ts   apariencia (Claro, Oscuro o Automático): selector de Ajustes y cómo se aplica
src/app/pau-library.ts      carga los datos de la Biblioteca (índice y asignatura al entrar; se quedan en memoria mientras la app está abierta)
src/app/exam-answers.tsx    respuestas de la Biblioteca (claves oficiales, enlaces a soluciones)
src/app/exam-statement.tsx  enunciado transcrito con aspecto de examen (cabecera, apartados con su puntuación, KaTeX, tablas e imágenes del original donde hay figuras); las piezas, de src/lib/exam-text.ts
src/app/ai-exercise.tsx     «Explícame este ejercicio» (ejercicio y chat a pantalla completa)
src/app/ai-ask.tsx          apartado Profesor IA (conversaciones y chat); ai-photo.ts reduce las fotos en el navegador
src/app/ai-chat.tsx, ai-markdown.tsx   piezas de los chats: streaming, mensajes, caja de texto; markdown y KaTeX
src/app/ai-dictate.tsx      micrófono de los chats (dictar: el texto se queda en la caja, no se envía solo)
src/app/account-settings.tsx   Ajustes > Cuenta: nombre, correo (volver a mandar la verificación), «Ver guía», privacidad, /admin y cerrar sesión (no está en la barra lateral)
src/app/auth-screens.tsx    /entrar (Google o correo: entrar, crear cuenta, «He olvidado mi contraseña») y /restablecer (contraseña nueva con el enlace)
src/app/welcome.tsx         bienvenida la primera vez (nombre, curso, modalidad y asignaturas) y guía (5 pantallas, «Siguiente» y «Saltar»; con los límites reales de /api/ai)
src/app/privacy.tsx         /privacidad (pública)
src/app/admin-screen.tsx    /admin: resumen, usuarios (solo números de uso), límites de la IA, uso de hoy, transcripción (progreso, modelos y cupos), plantillas de clase de Notas (JSON, «Rellenar con mis Notas») y secretos (admin.css)
src/app/push-device.ts      notificaciones en el navegador: si se puede, suscribir el dispositivo y si la app está instalada
src/app/tone.ts             toneStyle: color de asignatura en tarjetas, con su tono oscuro en modo oscuro (clase tone)
src/app/ai-cards.tsx        tarjetas de ejercicios en el Profesor IA («Abrir en la Biblioteca») y franja del ejercicio de la conversación
src/app/study-plan.tsx      Plan de estudio: planes (lista, detalle, Reorganizar), crear un plan con vista previa e historial de simulacros (plan.css)
src/app/simulacro.tsx       simulacros: formulario, hacerlo (ejercicio con flechas y cronómetro y mini chat de respuestas; terminar con fotos de la hoja) y resultado
src/lib/ai/                 IA: config.ts (modelos y límites), prompts.ts (instrucciones), api.ts (/api/ai), exercise.ts (contexto del ejercicio), tools.ts (herramientas del chat), photo.ts (fotos del Profesor IA), voice.ts (Agenda por voz: instrucciones y borrador), transcribe.ts, transcribe-store.ts y gemini.ts (transcripción de ejercicios con la API de Gemini y /api/transcripciones), study.ts (Plan de estudio: instrucciones para proponer el plan, generar y corregir simulacros), limits.ts, chat-store.ts, markdown.ts, workers-ai.ts y fake.ts (proveedores)
src/lib/migrations.ts       aplica schema.sql y las migraciones al arrancar el Worker
src/lib/zod-es.ts           zod 4 con mensajes en español: importa siempre `* as z from './zod-es.ts'`, no de 'zod'
src/lib/http.ts             UserError (mensaje que ve el alumno) y readBody (lee el cuerpo con tope, aunque no haya Content-Length)
src/lib/pau-dates.ts        fechas de la PAU por curso (BOJA) y cuenta atrás; para un curso nuevo, añade una entrada
src/lib/focus.ts            modo concentración (puro): temporizador por hora de inicio, ajustes y esquemas; focus-store.ts guarda las sesiones en D1 y suma las de la semana
src/lib/study-plan.ts       Plan de estudio (puro): días del plan, plan de reserva, validar la propuesta de la IA, sesiones sin hacer y reorganizar
src/lib/simulacro.ts        simulacros (puro): elegir ejercicios reales (pickExercises: solo de los temas y tipos elegidos, no repite, prioriza los no hechos, sigue la estructura ajustada) y nota sobre 10
src/lib/exam-structure.ts   estructura del examen de cada asignatura (partes, puntos, minutos); documentada en docs/SIMULACROS.md
src/lib/study-api.ts        /api/plan: planes, simulacros y las acciones de IA (proponer y pedir cambios con ajustes, generar, corregir un ejercicio o la hoja entera); study-store.ts, su acceso a D1
src/lib/streak.ts           racha: días con actividad (hora de Madrid), días seguidos y qué cuenta
src/lib/agenda-move.ts      mover bloques de la Agenda a otro día (puro)
src/lib/spoken-dates.ts     fechas y horas dichas («mañana», «el jueves», «el 20», «a las 9») a fecha real (puro)
src/lib/calendar.ts         enlace iCal propio (feed) e importación de Google Calendar (conectar, sincronizar, cron); ical-parse.ts lee .ics (con RRULE), ical-export.ts escribe el feed, tz.ts zonas horarias, secret-box.ts cifra la URL de Google (AES-GCM)
src/lib/web-push.ts         Web Push: cifrado aes128gcm (RFC 8291) y firma VAPID con Web Crypto
src/lib/notifications.ts    notificaciones: suscripciones, qué recibir, qué toca enviar (hora de Madrid) y envío desde el cron
src/lib/my-data.ts          Mis datos: exportar a JSON y borrar todo lo de un alumno (USER_TABLES: todas las tablas con datos de usuario)
src/app/api/workspace/route.ts   API: GET y POST /api/workspace (POST con campo "action")
src/lib/planner.ts          acceso a D1 (readWorkspace, saveEntry…)
src/lib/grades-math.ts      cálculos de Notas (puro, sin dependencias): categorías o criterios, pruebas, subida por tema, bonus de lectura y «¿qué nota necesito?»; grades-alerts.ts avisos; grades-format.ts formato de notas; grades-schema.ts zod; grades-store.ts D1 (y importar plantillas); grades-model.ts une datos y asignaturas
src/lib/class-templates.ts  plantillas de clase de Notas: esquema, guardar/listar/borrar (/admin), vista previa y qué se aplica; class-template-2ba.ts, la primera (2BA), que guarda una migración (no se cambia: los cambios, desde /admin)
src/lib/pau-scenario.ts     escenario guardado de la Calculadora PAU (clave pau_scenario de settings)
src/lib/pau-model.ts        modelo único de exámenes y ejercicios PAU (tipos + zod)
src/lib/pau-frequency.ts    «Qué cae más»: qué exámenes cuentan, temas por frecuencia (desde siempre y modelo nuevo, tipos) y cuándo no hay porcentajes (lo usa build:pau)
src/lib/pau-types.ts        tipos de ejercicio dentro de cada tema: lista cerrada por asignatura (la usa la clasificación con Gemma), leer la respuesta y juntar tipos (withTypes)
src/lib/exam-text.ts        enunciado transcrito en piezas de examen: cabecera y puntos, apartados, figuras, notas de bloque e instrucciones aparte (puro)
src/lib/transcripts.ts      enunciados fiables para la app: /api/enunciados (Biblioteca), el de un ejercicio (IA) y los tipos de una asignatura (temas_frecuentes)
src/lib/pau-syllabus.ts     temario actual: desde qué año es «modelo nuevo», grupos de autores de Filosofía y lo que está fuera del temario
src/lib/accounts.ts         cuentas: tabla users, contraseñas (PBKDF2), límite de intentos, sesiones, enlaces de un solo uso (verificar y restablecer) y entrar con Google
src/lib/account-api.ts      /api/auth (registro, entrar, olvido, nueva contraseña), /auth/verificar y /api/account (nombre, paso de la bienvenida)
src/lib/admin.ts            /api/admin: resumen, lista de usuarios, desactivar, borrar, enlace de contraseña y límites de la IA
src/lib/mail.ts             correos de la app (Resend, si están RESEND_API_KEY y EMAIL_FROM); textos de verificar y restablecer
src/lib/secrets.ts          secretos de Cloudflare: cuáles faltan (solo nombres, nunca valores) y para qué sirve cada uno
src/lib/tones.ts            tono oscuro de cada color de asignatura (puro, OKLab)
src/lib/subjects.ts         ids, nombres y colores de las asignaturas
src/lib/bach-track.ts       modalidades y asignaturas por defecto
src/lib/theme.ts            apariencias y cuál toca (puro)
src/lib/*.json, src/data/   fuentes de los datos PAU (catálogo, índices, claves, enlaces); no se publican
scripts/                    datos PAU: build-pau-data.ts (genera), check-pau.ts (valida), report-pau.ts (informe) y sus tests; vapid-keys.ts genera las claves de las notificaciones
docs/PAU-DATOS.md           informe de los datos PAU (generado con npm run report:pau)
docs/SIMULACROS.md          estructura del examen de cada asignatura («A REVISAR» lo dudoso) y lo que cuesta cada acción de IA del Plan de estudio (medido)
src/cloud-worker.ts         Worker: login (Google y correo), sesiones, páginas públicas (/entrar, /restablecer, /privacidad), /admin, API, /api/export, /ical/<token>.ics, cron (scheduled) y archivos estáticos
src/styles.css              entrada de estilos (importa app/globals.css, theme.css, access.css, grades.css, ai.css, settings.css, agenda.css, library.css, calculator.css, focus.css, admin.css y plan.css)
src/app/theme.css           colores de la app en variables, en claro y en oscuro
web/                        lo que se publica (estáticos + compilados)
web/sw.js, web/manifest.webmanifest, web/icons/   app instalable y notificaciones (iconos hechos a partir de norte-compass)
web/pau-data/               datos PAU unificados que lee la Biblioteca (generados)
web/katex/                  KaTeX copiado de node_modules (generado)
schema.sql                  tablas de D1
```

**Archivos que no se usan** (vienen de una versión anterior hecha con otra herramienta y no se compilan): `src/app/chatgpt-auth.ts`, `src/app/mcp/`, `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/study-app.tsx`, `src/lib/connector*`, `src/lib/utils.ts`, `src/server.ts`, `src/sqlite.ts` y `src/drizzle/`. No los modifiques ni dependas de ellos. Se pueden borrar más adelante en una tarea aparte.

## Archivos compilados: no editar a mano

`web/client.js`, `web/estudio.css`, `worker.mjs`, `web/pau-data/` y `web/katex/` se generan con `npm run build`. Todos los cambios se hacen en `src/` (o en las fuentes de los datos PAU) y después se compila. Los compilados se suben al repositorio porque `Publicar.command` y Cloudflare los usan tal cual.

## Comandos

```
npm install          dependencias
npm run build        genera web/pau-data y compila frontend, CSS y Worker
npm run typecheck    comprobación de tipos (tiene que quedar sin errores)
npm test             tests (node:test, archivos src/**/*.test.ts y scripts/**/*.test.ts)
npm run build:pau    solo genera web/pau-data a partir de las fuentes
npm run check:pau    valida web/pau-data (esquema, ids, rutas, duplicados y que esté al día)
npm run report:pau   vuelve a escribir docs/PAU-DATOS.md
npm run dev          compila y arranca wrangler dev en local con la IA falsa
npm run vapid:keys   genera un par de claves VAPID para las notificaciones
```

Los tests y los scripts se ejecutan sin compilar (`node --experimental-strip-types`): los módulos que usan (`src/lib/grades-*.ts`, `src/lib/pau-model.ts`, `src/lib/ai/*.ts`, `scripts/*.ts`) importan con extensión `.ts`, usan `import type` para los tipos y no dependen de React ni de `cloudflare:workers`.

Para probar en local, el `wrangler.json` del repo tiene la base de datos D1 de **producción** y el binding `AI`: no lo uses para pruebas con datos. Usa un config temporal fuera del repo con `d1_databases` (otro `database_id`), sin `ai` y con `"vars": {"AI_PROVIDER": "fake"}`. El Worker crea las tablas solo en la primera petición. Para entrar, crea una cuenta en `/entrar` con correo y contraseña (o una sesión de prueba en la tabla `sessions`: el campo digest es el SHA-256 de la cookie `__Host-norte-session` y `account` el id del usuario). Con `EMAIL_DEV_LOG=1` los correos (verificar, restablecer) salen en el registro en vez de enviarse; con `ADMIN_EMAILS` (p. ej. `profe@example.com`) esa cuenta, ya verificada, abre `/admin`. Añade `/entrar`, `/restablecer`, `/privacidad` y `/admin` a `run_worker_first` del config temporal, como en el del repo. No subas ese config al repo.

Calendario, notificaciones y cron en local (solo en el config temporal, nunca en el del repo):

- `vars`: `CALENDAR_KEY` (cualquier clave de prueba), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (de `npm run vapid:keys`).
- `CALENDAR_DEV_ORIGIN` (p. ej. `http://127.0.0.1:8799`): las descargas de `https://calendar.google.com/...` se piden a ese origen con la misma ruta, para servir un `.ics` de prueba. `PUSH_DEV_ORIGIN` hace lo mismo con los envíos de notificaciones (un receptor falso). Sin estas variables no cambia nada.
- El cron: `wrangler dev … --test-scheduled` y después `GET /__scheduled?cron=*/30+*+*+*+*`. En el registro salen las líneas `cron calendarios` y `cron notificaciones`.
- Transcripción: `TRANSCRIBE_TOKEN` (cualquier clave de prueba), `GEMINI_API_KEY` (cualquier texto: nunca la clave de verdad en local) y `GEMINI_DEV_ORIGIN` (p. ej. `http://127.0.0.1:8798`): las peticiones a la API de Gemini (`/v1beta/models` y `…:generateContent`) van a ese origen, para servir una API de prueba. Sin `GEMINI_DEV_ORIGIN` irían a Google. Después `GET /__scheduled?cron=*+*+*+*+*` (sale `cron transcripción`) y `GET /api/transcripciones?key=…`.

Publicar: cada push a `main` se publica solo (Workers Builds ejecuta `npm run build` y `npx wrangler deploy`). El dueño pasa los cambios a `main` tras revisarlos: trabaja en tu rama, no hagas push a `main` y no despliegues tú. (`Publicar.command`, ver `LEEME.txt`, también publica desde un Mac.)

## Datos de usuario (D1)

- Tablas en `schema.sql`: `entries` (agenda), `progress` (ejercicios hechos), `settings` (clave-valor por usuario) y `sessions` (`account` es el id del usuario).
- **Cuentas**: `users` (correo, nombre, método de acceso `google`/`password`, `google_sub`, contraseña con PBKDF2-SHA256, correo verificado, desactivada, alta y último acceso). El id de los usuarios de Google es su `sub` (el mismo que ya usaban sus datos), así que se dan de alta solos en su siguiente acceso, sin mover nada; los de contraseña tienen `u-<uuid>`. Si alguien entra con Google con el correo de una cuenta de contraseña **sin verificar**, la cuenta pasa a ser de Google y su contraseña y sesiones dejan de valer (nadie puede quedarse el correo de otro). `auth_tokens` (enlaces de un solo uso para verificar el correo, 72 h, y restablecer la contraseña, 24 h; se guarda el SHA-256) y `auth_attempts` (límite de intentos: 5 por correo y 30 por IP cada 15 minutos; 10 registros por IP). Bienvenida: clave `welcome` de `settings` (`guide` o `done`; quien ya tenía modalidad no la ve).
- Notas: `grade_items` (notas y recuperaciones; `test` es la prueba de la configuración y `criteria`, en JSON, sus criterios propios: los temas de una subida o los de una nota sin prueba) y `subject_grading` (configuración por asignatura en JSON: categorías, `method` `categorias`/`criterios`, `tests` con sus criterios, tipo `special` (`subida`, `lectura`, `no_cuenta`) y `averageWith`, y `template` `{code, version}` si viene de una plantilla). Plantillas de clase: `class_templates` (código, nombre, JSON y versión; no son datos de alumnos). Importar solo cambia la configuración: las notas de una categoría que desaparece pasan a la que más pesa y las de una prueba que desaparece se quedan sin prueba. La apariencia va en `settings` con la clave `theme` (`light`, `dark` o `auto`) y también en `localStorage` (`norte-theme`), que un script de `web/index.html` lee antes de pintar para que no haya destello. La media de 1.º va en `settings` con la clave `grades_first_year` y los avisos descartados con la clave `grades_dismissed`. `grade_items.entry_id` enlaza una nota con un examen de la Agenda (vacío si no lo está); al borrar el examen, la nota se queda y solo se desenlaza. Las filas antiguas `grade:<uuid>` de `settings` eran de prueba: la app ya no las lee, pero no se han borrado.
- IA: `ai_usage` (preguntas, fotos y neuronas por alumno y día; la fila `*` es el total de la app; la fila `transcripcion` es de la antigua transcripción nocturna con Workers AI, ya apagada), `ai_conversations` (con `exercise`: la tarjeta del ejercicio si viene de «Seguir en el chat») y `ai_messages` (con `cards`: las tarjetas de ejercicios de la respuesta, en JSON) (historial del Profesor IA). El historial de «Explícame» no se guarda, salvo que el alumno pulse «Seguir en el chat».
- Curso y asignaturas: claves de `settings` `course` (`1` o `2`), `bach_track`, `selected_subjects` (2.º) y `first_year_subjects` (1.º). Qué notificaciones quiere recibir: clave `notifications` (JSON). Minutos de concentración: clave `focus` (JSON `{study, rest}`).
- Modo concentración: `focus_sessions` (cada bloque de estudio completado: asignatura, minutos, inicio, fin y día en hora de Madrid; el id lo pone el navegador y no se guarda dos veces). El temporizador en marcha va solo en el navegador (`localStorage`, `norte-focus`, con la hora de inicio y las pausas) y las sesiones que no se han podido mandar, en `norte-focus-pending`.
- Plan de estudio: `study_plans` (objetivo, asignatura, temas, fecha del examen, minutos al día, hora de empezar, días de descanso y `notes`, el texto libre) y `simulacros` (asignatura, temas, origen `real`/`ia`, nivel, minutos, ejercicios y resultados en JSON, estado `abierto`/`corregido`, nota y segundos; `plan_id` si es de un plan). Las sesiones de un plan son filas de `entries` con `source = 'plan'` e id `estudio-<plan>-<n>`: se ven y se marcan como cualquier bloque de estudio. Borrar un plan borra sus sesiones sin hacer (las hechas se quedan). Las respuestas de un simulacro sin terminar (los mensajes del mini chat de cada ejercicio) van en el navegador (`localStorage`, `norte-simulacro-<id>`); las fotos, solo en memoria.
- Racha: `activity_days` (un día por fila, en hora de Madrid, en cuanto el alumno completa una sesión de concentración, marca un ejercicio como hecho, completa una tarea o termina un simulacro con alguna respuesta; los bloques personales y los de Google no cuentan). Se apunta al hacerlo, en el mismo `batch`; desmarcar no quita el día. Los días seguidos se calculan en el servidor (`readStreak`); si hoy aún no cuenta, se enseña la de ayer.
- Calendario: `calendar_feeds` (token del enlace iCal personal; regenerarlo invalida el anterior) y `calendar_imports` (dirección iCal de Google **cifrada** con AES-GCM y la clave del secreto `CALENDAR_KEY`; estado de la última sincronización: `ok`, `error` o `aviso`, y `held`, los eventos que Google ya no devuelve pero se han quedado). Los eventos importados van en `entries` con `source = 'google'` y `external_id` = UID del evento: la importación solo crea, cambia o borra filas con `source = 'google'`, nunca las de la app.
- Notificaciones: `push_subscriptions` (una por dispositivo; se borran cuando el servicio responde 404/410) y `push_sent` (qué se ha enviado, para no repetir; se limpia sola a los 14 días).
- Ajustes de toda la app (no son de ningún alumno): `app_settings` (clave-valor; `ai_limits`, los límites de la IA cambiados desde /admin).
- Transcripción de ejercicios (no son datos de alumnos): `exercise_transcriptions` (una fila por ejercicio: etapa `stage`, estado `pendiente`, `hecho`, `dudoso` o `error`, la primera transcripción `text`/`model`, la segunda `text2`/`model2` y su parecido `agreement`, la tercera `text3`/`model3`/`agreement3` (la de la revisión de los dudosos), `tried` (modelos que han fallado con ese ejercicio en la revisión), la revisión final `review`/`review_model`, examen, PDF y nombre del ejercicio en las asignaturas de PDF, `lease`, intentos, tokens y nota; `neurons` y `night` vienen de la transcripción nocturna; para los tipos: `topics` (sus temas con lista de tipos, JSON; `[]` si ninguno), `types` (JSON `[{topic, type}]`; `[]` si no encaja ninguno o se gastaron los intentos), `types_model`, `types_attempts` y `types_lease`), `transcription_subjects` (asignaturas ya en la cola; `types_lists` es la firma de sus listas de tipos y `types_ready` si ya se miraron sus temas), `gemini_quota` (peticiones y tokens por modelo, por minuto y por día de Google) y `gemini_models` (id de cada modelo en la API, hasta cuándo espera tras un 429, último error y tokens medidos).
- **Mis datos** (`src/lib/my-data.ts`): `USER_TABLES` lista todas las tablas con datos de usuario (también `users` y `auth_tokens`: «Borrar mis datos» borra la cuenta; la descarga lleva la ficha sin la contraseña). **Si añades una tabla con datos de un alumno, añádela ahí** (un test comprueba que no falta ninguna) para que se descargue y se borre con «Borrar mis datos».
- **Nunca se pueden perder datos de usuarios.**
- **Migraciones automáticas**: Workers Builds no ejecuta `schema.sql`, así que el Worker lo aplica solo (`ensureSchema` en `src/lib/migrations.ts`), una vez por instancia, antes de la primera petición que usa D1. `schema.sql` sigue siendo la referencia y **solo puede tener** `CREATE TABLE/INDEX … IF NOT EXISTS` (si no, la API responde con error). Lo que no se puede repetir (un `ALTER TABLE … ADD COLUMN`, pasar datos de una tabla a otra…) va en `MIGRATIONS` de `src/lib/migrations.ts` con un id nuevo: se aplica una sola vez y queda apuntado en la tabla `migrations`. Nunca cambies ni borres una migración ya publicada.
- Toda entrada en el servidor se valida con zod. Límite de 30 KB por petición POST.

## Ejercicios PAU (Andalucía)

- **Modelo único** en `src/lib/pau-model.ts`: examen (asignatura, año, convocatoria, PDF, criterios, fuente) y ejercicio (examen, número, bloque, temas, tipo de recorte `ejercicio`/`bloque`/`pagina`, imágenes, enunciado en texto con su origen, puntuación y solución).
- La Biblioteca lee **`web/pau-data/`**: `index.json` (resumen por asignatura, se carga al abrir la app) y un archivo por asignatura (se carga al entrar en ella). Se genera con `npm run build:pau`: **no lo edites a mano**.
- Las **fuentes** siguen con sus formatos antiguos y son las que se editan: `src/data/pau-catalog.json`, `src/data/pau-exercises-extra.json`, `src/lib/exam-index.json`, `src/app/practice.ts`, `src/app/pau-*-solutions.ts` y el resto de la lista `PAU_SOURCES` de `scripts/pau-sources.ts`. `scripts/pau-convert.ts` las pasa al modelo único.
- **Los ids de los ejercicios no se cambian nunca**: la tabla `progress` guarda el progreso de los alumnos con ellos. Si un ejercicio nuevo choca con otro, se le da un id nuevo (por ejemplo, con `-bis`).
- Después de tocar datos: `npm run build:pau` y `npm run check:pau` (tiene que decir «todo correcto»). Comprueba que todo cumple el esquema, que los ids no se repiten, que todas las rutas a archivos existen, que no hay ejercicios duplicados y que cada ejercicio es de un examen.
- Archivos: PDFs en `web/pau/` (y subcarpetas), recortes en `web/exercises/` e imágenes en `web/pau-practice/`.
- Los `.txt` de `web/pau/humanities/` (Filosofía e Historia) son el texto de los PDF de examen y de criterios: están enlazados en los campos `text` y `criteriaText` del examen y los usa la IA.
- **Temas**: los arreglos de temas van en `src/data/pau-topics.json` (fuente de `PAU_SOURCES`): `rename` junta temas duplicados por asignatura (y puede dar el tipo de ejercicio), `exercises` pone el tema real a un ejercicio, `types` da tipos de ejercicio y `instructions` quita entradas que son instrucciones del examen, no ejercicios. Nada de cajones genéricos («Problemas de examen»…).
- **Temario actual** (`src/lib/pau-syllabus.ts`): Filosofía tiene 8 autores en dos grupos (etiqueta discreta en la Biblioteca); Tomás de Aquino está «fuera del temario actual»: sus exámenes se quedan, pero no cuenta en el modelo nuevo de «Qué cae más» ni debe salir en simulacros.
- **«Qué cae más»**: `build:pau` calcula, por asignatura y tema, en cuántos exámenes reales ha salido (sin modelos) y la última vez (`src/lib/pau-frequency.ts`, campo `frequency` de cada asignatura), con dos datos por tema: desde siempre y modelo nuevo (`recent`, exámenes desde `NEW_MODEL_FROM` = 2025). Cada tema puede tener un segundo nivel, el tipo de ejercicio (`types`): los puestos a mano en los datos y los que clasifica Gemma (ver «Transcripción de ejercicios»), que la Biblioteca y `temas_frecuentes` juntan con `withTypes` y vuelven a contar con `pauFrequency`. Si los temas no son fiables (pocos exámenes, temas automáticos, errores conocidos en `TOPICS_UNDER_REVIEW`…), la Biblioteca lo dice en vez de enseñar porcentajes. La herramienta `temas_frecuentes` de la IA usa los mismos números. Reglas y qué falta limpiar: `docs/PAU-DATOS.md`.
- Qué datos hay y qué falta (simulacros, enunciados en texto, enlaces externos): `docs/PAU-DATOS.md`.
- Por ahora todo es de la PAU de Andalucía. Las asignaturas están en `src/lib/subjects.ts`.

## IA (Workers AI)

- **Modelos y límites** en un solo archivo: `src/lib/ai/config.ts`. Para cambiar de modelo o de números, solo se toca ese archivo.
- **Plan gratuito**: 10.000 neuronas al día para toda la cuenta. Hay un límite diario de preguntas por alumno (50 en la beta), un cupo aparte de fotos (10 al día, no gastan preguntas) y un tope diario de neuronas para toda la app (tabla `ai_usage`, día en UTC como el contador de Cloudflare). Cada respuesta aparta neuronas al empezar y al terminar apunta las que ha gastado de verdad.
- **Límites editables**: los de `config.ts` son los de partida; desde /admin se cambian sin tocar código (preguntas, fotos y tope de la app, en `app_settings` con la clave `ai_limits`; `readLimits` y `saveLimits` de `src/lib/ai/limits.ts`). La API los lee en cada petición.
- **Instrucciones de sistema** en `src/lib/ai/prompts.ts` (tutor de 2.º de Bachillerato en Andalucía, de tú, pistas antes que soluciones, no inventar, solo estudio, usuarios menores).
- «Explícame», el Profesor IA con ejercicio y la corrección de simulacros usan el enunciado transcrito y fiable si el ejercicio no tiene uno propio (`loadExerciseContext` con `db`; origen `transcripcion`); entonces no mandan la imagen del enunciado, salvo que tenga figuras, sea de Arte o Dibujo o el recorte sea de una página entera.
- «Explícame» manda a la IA la imagen del ejercicio, el enunciado en texto, la solución (marcando si es oficial o no), la clave oficial de Inglés y los criterios oficiales (recortes y `.txt`). Solo son oficiales las soluciones de la «Comisión de Biología de Andalucía» y la «Clave oficial de Andalucía»; las de «IA» o de academias no.
- Dos proveedores con la misma interfaz: Workers AI (`workers-ai.ts`) y uno falso con respuestas fijas (`fake.ts`) para los tests y para `wrangler dev` (`AI_PROVIDER=fake`). **Los tests nunca llaman a la IA real.**
- **Agenda por voz** (`action: 'voice'` en `/api/ai`): el audio (máx. 60 s, `AI_LIMITS.voice`) va en base64 en el campo `audio` y **no se guarda**. Whisper large v3 turbo (`AI_MODELS.speech`) lo pasa a texto y Gemma lo convierte en una lista (JSON con esquema, validado con zod); las fechas dichas se resuelven en el servidor en hora de Madrid (`spoken-dates.ts`). Devuelve un borrador: **nunca se guarda nada sin que el alumno pulse «Añadir»** (se guarda con la acción `save` de `/api/workspace`). Cuenta como 1 pregunta; un silencio también cuenta y un fallo de Gemma no. Coste: unas 47 neuronas por minuto de audio más 5–8 de Gemma.
- **Dictar en los chats** (`action: 'dictate'` en `/api/ai`, micrófono del Profesor IA): la misma grabación que la Agenda por voz (máx. 60 s); solo Whisper la pasa a texto, que vuelve a la caja para revisarlo. **Nunca se envía solo** y el audio no se guarda. Cuenta como 1 pregunta (`AI_LIMITS.voice.cost`); un silencio también.
- **Plan de estudio** (`/api/plan`, `src/lib/study-api.ts`; instrucciones en `src/lib/ai/study.ts`; números en `AI_LIMITS.study`): proponer el plan o pedir cambios gasta 1 pregunta; generar un simulacro con IA, 2 (todos los ejercicios de una vez, en JSON con esquema); corregir, 1 por ejercicio (con foto, también 1 foto del cupo; corregido una vez, no vuelve a gastar; en blanco, 0 sin llamar a la IA); la hoja entera (`correct_sheet`, 1 o 2 fotos, una sola petición con todo lo que falta), 1 por ejercicio que encuentra más las fotos del cupo (lo que no está en las fotos no gasta y se queda sin corregir). Pedir cambios puede devolver `ajustes` (temas de la asignatura, minutos al día, días de descanso), que el servidor valida y devuelve en `request`. Elegir ejercicios reales no gasta. Si la IA falla o devuelve algo que no sirve, no gasta pregunta (las neuronas sí se apuntan) y, al proponer, sale el plan de reserva (`fallbackPlan`), también si al alumno no le quedan preguntas. Las soluciones y criterios de los ejercicios generados no se mandan al navegador hasta terminar. Lo que cuesta cada acción (medido): `docs/SIMULACROS.md`.
- **Fotos en el Profesor IA**: una por mensaje. El navegador la reduce (máx. 1600 px, JPEG) y va en el campo `photo` con su propio límite de tamaño (`AI_LIMITS.photo` en `config.ts`; el resto de la petición sigue con 30 KB). Gasta una foto del cupo diario, no preguntas. La foto no se guarda: en el historial queda una descripción breve que hace el modelo (`[Foto: …]` al principio del mensaje).
- **Herramientas del Profesor IA** (`src/lib/ai/tools.ts`, function calling de Workers AI): `buscar_ejercicios`, `temas_frecuentes`, `mi_progreso` y `abrir_ejercicio`. Las ejecuta el servidor con los datos reales (`web/pau-data` y D1); **solo leen** y solo ven los datos del alumno que pregunta (`user_id`). Las tarjetas de ejercicios (máx. 3 por respuesta) las construye el servidor, nunca el modelo. Una respuesta que usa herramientas cuenta como 1 pregunta más (`AI_LIMITS.tools` en `config.ts`); si al alumno no le queda margen, no se le ofrecen.
- **«Seguir en el chat»** (panel «Explícame»): crea una conversación del Profesor IA con la tarjeta del ejercicio y lo hablado. En esa conversación, cada pregunta lleva el contexto del ejercicio (enunciado, imágenes, solución y criterios), como «Explícame».
- Las respuestas llegan en streaming (una línea JSON por evento) y se pintan con markdown propio (`src/lib/ai/markdown.ts`, sin HTML) y KaTeX.
- La transcripción de ejercicios ya no usa Workers AI: va con la API de Gemini (siguiente apartado). La Gemma de Cloudflare queda solo para los alumnos.

## Transcripción de ejercicios (API de Gemini)

- **Qué**: pasar a texto los ejercicios de la Biblioteca. Los que solo tienen imagen de Lengua, Historia del Arte, Geografía, Biología, Empresa, Química, Matemáticas CCSS y Dibujo, desde la imagen; todos los de Matemáticas II, Física, Tecnología, Inglés, Historia de España y Filosofía, desde el PDF del examen (`web/pau/`). En ese orden. Lo revisado y fiable (etapa `fin`, estado `hecho`) ya lo ven los alumnos en la Biblioteca y lo usa la IA; lo dudoso, no.
- **En la app**: `GET /api/enunciados?asignatura=…` (con sesión; `src/lib/transcripts.ts`) da los enunciados fiables (`BEST_TEXT`) y sus tipos; SQLite arma el JSON y se guarda 10 minutos por instancia. La Biblioteca los pide al entrar en la asignatura y, si fallan, sigue con las imágenes. `src/lib/exam-text.ts` los parte en piezas (cabecera «Ejercicio 3» con sus puntos, apartados a), b1)… con los suyos, figuras, notas de bloque; las instrucciones del examen, plegadas al final) y `ExamStatement` los pinta. Las imágenes del original salen donde está la primera `[FIGURA: …]` y siempre en Arte y Dibujo; sin imagen, la descripción de la figura.
- **Tipos de ejercicio** (etapa de trabajo `tipos`, Gemma 4 26B y 31B, después de sus otras etapas): cada ejercicio fiable con algún tema que tiene lista en `src/lib/pau-types.ts` se clasifica eligiendo de esa lista cerrada (solo texto, 10 por petición, como mucho 3 tipos; «0» si no encaja ninguno). `prepareTypes` apunta los temas de cada asignatura (una por pasada) y, si cambian las listas (su firma) o los temas, vuelve a clasificarla. Los tipos puestos a mano en los datos mandan. Una respuesta que no vale gasta intento; con 3, el ejercicio se queda sin tipo.
- **Con qué**: la API gratuita de Gemini (Google AI Studio), secreto `GEMINI_API_KEY`. Código: `src/lib/ai/gemini.ts` (la API: generar, errores y 429, lista de modelos, día de Google), `transcribe.ts` (puro: candidatos, instrucciones, varias por petición con marcas `@@@ E1 @@@`, clasificar, comparar) y `transcribe-store.ts` (cola en D1, pasada del cron, progreso). **Modelos, cupos y números en `GEMINI` de `src/lib/ai/config.ts`**; los ids se comprueban con la lista de modelos de la clave cada 12 horas (`resolveModel`) y /admin dice si falta alguno.
- **Etapas** (columna `stage`): `primera` (Gemma 4 26B y 31B, desde la imagen, una por petición: el grueso) → `segunda` (Gemini 3.1 y 3.5 Flash-Lite, otra transcripción de varios por petición para comparar) → `revision` → `fin`. Las de PDF: `pdf` (Flash-Lite, todos los ejercicios de un examen en una petición) → `revision` si es dudoso y tiene imagen → `fin`.
- **Revisión, en dos pasos**: Gemma 4 26B y 31B y los Flash-Lite hacen otra transcripción de cada dudoso (no de Dibujo) y vale si coincide con alguna de las anteriores (`judgeReview`). Nunca la hace un modelo que ya lo ha transcrito ni uno que ya ha fallado con él (`tried`: así los errores los reintenta otro modelo). Va al primer hueco libre: la segunda si falta, si no la tercera. Gemini 3.8 Flash (trabajo `final`, 12 por petición) hace todo Dibujo y lo que sigue sin resolver: la tercera tampoco coincide, ya no queda quien lo revise o ha fallado 3 veces. Se guardan todas, cada una con su modelo; la buena (`BEST_TEXT`) es la revisión final, si no la tercera, si no la segunda y si no la primera.
- **Mismas reglas de transcripción** que antes (tal cual, LaTeX, tablas en Markdown, `[FIGURA: …]`, `[ILEGIBLE]`, instrucciones aparte). Dudoso: `[ILEGIBLE]`, `[NO ESTÁ]` (no está en el PDF), cortada, muy corta (salvo que dos coincidan: en Arte hay preguntas de una línea), no parece un ejercicio, o las dos transcripciones se parecen menos de `agreement` (0,8). El parecido no cuenta figuras (tampoco una que se cortó a medias), LaTeX, acentos ni las instrucciones del examen (con y sin ellas, vale el mejor).
- **Cuándo**: cron cada minuto (`* * * * *`), a cualquier hora, hasta acabar; cuando no queda nada, cada pasada sale enseguida. Cada pasada reparte el trabajo entre los modelos sin pasar de sus cupos por minuto y por día con margen (`minuteMargin`, `dayMargin`; tabla `gemini_quota`; el día de Google acaba a medianoche de California) y manda como mucho 6 peticiones a la vez.
- **Errores**: un 429 no gasta intento: los ejercicios vuelven a la cola y el modelo espera lo que diga la API (o hasta el día siguiente de Google si es el cupo del día). Un fallo del servicio o una respuesta mala sí gasta intento; con 3 intentos fallidos en una etapa, el ejercicio pasa a la siguiente.
- **Plan gratuito de Cloudflare**: 10 ms de CPU, 50 peticiones externas y 50 consultas a D1 por pasada. Por eso: como mucho `maxBytesPerRun` de imágenes y PDF por pasada (base64 nativo), `claimsPerRun` y las escrituras juntas en un `batch` (un test comprueba que una pasada con todo en marcha no pasa de 30 consultas).
- **Lo transcrito de noche con Workers AI no se pierde**: la migración `2026-12-transcripcion-gemini` lo deja como primera transcripción y lo pasa a la segunda (comparar); lo que falló vuelve a la primera.
- **`/api/transcripciones`** (sin sesión, con el secreto `TRANSCRIBE_TOKEN` en `Authorization: Bearer …` o `?key=…`): progreso por asignatura, etapas, modelos (estado, peticiones de hoy y su tope, último error), días y cuánto falta; `&descargar` baja todo en JSON con las dos transcripciones y la revisión (o una asignatura con `&asignatura=lengua`). Sin el secreto responde 503. Lo mismo en /admin → Transcripción.
- **Los tests nunca llaman a la API real**: usan una API de Gemini falsa (`fetch` de prueba).

## Calendario y notificaciones

- **Secretos de Cloudflare**: se crean siempre como **Secret**, nunca como texto (`npx wrangler secret put NOMBRE`, o en el panel del Worker: Settings → Variables and Secrets → Add → Type **Secret**). Una variable de tipo *Text* enseña su valor en el panel y cada despliegue (`wrangler deploy`) la borra, porque las variables de texto salen de `wrangler.json`. Si falta uno, el mensaje de error dice cuál (`src/lib/secrets.ts`, nunca el valor) y /admin enseña cuáles están puestos. Los que hay: `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` (entrar con Google), `CALENDAR_KEY` (32 bytes en base64: `openssl rand -base64 32`; si se cambia, las direcciones de Google guardadas dejan de abrirse y cada alumno tiene que volver a pegarla), `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` (`npm run vapid:keys`; si se cambian, cada alumno tiene que volver a activar las notificaciones) y `VAPID_SUBJECT` (`mailto:` de contacto). Sin ellos, Ajustes dice que esa parte «aún no está activada» (y qué secreto falta) y el cron se la salta. `GEMINI_API_KEY` (clave de Google AI Studio) para la transcripción de ejercicios; sin ella, el cron se la salta. `TRANSCRIBE_TOKEN` (`openssl rand -hex 32`) abre `/api/transcripciones`. `ADMIN_EMAILS` (correos separados por comas) abre `/admin` a esas cuentas si tienen el correo verificado. Opcionales: `RESEND_API_KEY` y `EMAIL_FROM` (remitente de un dominio verificado en Resend) para mandar los correos de verificar y restablecer.
- **Correos**: Cloudflare Email Service solo manda a cualquier dirección con Workers Paid (en el plan gratuito, solo a direcciones verificadas de la propia cuenta), así que la app usa Resend si están sus secretos. Sin correo, las cuentas funcionan sin verificar, «He olvidado mi contraseña» dice que se lo pidas a quien te invitó y el administrador saca un enlace de contraseña nueva en /admin (Usuarios → la cuenta → «Enlace para nueva contraseña»).
- **/admin** nunca enseña el contenido de notas, tareas ni chats: solo cuántos hay.
- **Enlace iCal propio** (`/ical/<token>.ics`): solo exámenes y tareas de la app (no lo importado de Google), en hora de Europe/Madrid. El token es largo y aleatorio; es lo único que protege el enlace.
- **Importar de Google**: solo direcciones `https://calendar.google.com/calendar/ical/...`, con tope de tamaño y de tiempo (`CALENDAR_LIMITS` en `calendar.ts`). Solo de 30 días atrás a 6 meses adelante. «Desconectar» borra la dirección y todo lo importado.
- **Protección al importar** (`importOutcome` en `calendar.ts`): si Google devuelve el calendario sin eventos (en las fechas que se importan) o, al sincronizar, desaparecen de golpe al menos `dropMin` (5) y más de la mitad, **no se borra nada** (lo nuevo y lo cambiado sí entra): estado `aviso` con el motivo en Ajustes → Calendario y «Quitar los que ya no están» (`calendar_sync` con `force`, que vuelve a mirar Google y borra; con eventos retenidos no espera el minuto). Al conectar otro calendario, se sustituye el anterior salvo que venga vacío. Si la dirección es la pública (`/public/basic.ics`) y llega vacía, el aviso dice que hay que pegar la secreta.
- **Registros**: Workers Logs está activado (`observability` en `wrangler.json`). Cada importación deja una línea `calendario {mode, found, incoming, before, gone, held, status, parsed}` (`found`, los VEVENT del archivo; `parsed`, los entendidos; `incoming`, los de las fechas importadas): solo números, nunca la dirección ni el alumno.
- **Notificaciones**: solo a servicios de push conocidos (`checkPushEndpoint` en `web-push.ts`). Lo que toca enviar se calcula en hora de Madrid (`dueNotifications`). Cada aviso enviado se apunta en `push_sent` y no se repite; si el envío falla, se reintenta en las siguientes pasadas del cron durante 3 horas (`PUSH_LIMITS`). El recordatorio de la racha (apagado por defecto) sale a las 21:00 solo si ese día aún no cuenta.
- En iPhone y iPad solo funcionan con la app en la pantalla de inicio (iOS 16.4 o posterior).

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
- Cómo se hace (Notas, Agenda, Profesor IA, Biblioteca, Calculadora): `main.fit-screen` ocupa el alto de la ventana con `@media (min-width: 761px) and (min-height: 560px)` (`src/app/grades.css`); la misma consulta está en `FIT_QUERY` de `src/app/fit-screen.tsx` (tienen que coincidir). Las listas miden su hueco con `useElementSize` y reparten en páginas con `usePages` y `Pager`; los formularios van en ventanas (`Modal` de `grades-ui.tsx`). Un contenido largo que no se puede partir (el enunciado de un ejercicio) se desplaza dentro de su recuadro, como un visor, sin mover la página.
- Todas las secciones lo cumplen; lo que queda por ordenar está en `PENDIENTES.md`.

## Forma de trabajar

- Una tarea cada vez. Haz commit al terminar cada una, con un mensaje claro en español.
- Antes de dar algo por terminado: `npm run build`, `npm run typecheck`, `npm test` y `npm run check:pau`.
- No hagas capturas ni pruebas visuales con navegador salvo que te lo pida. En el resumen, dime qué conviene que mire yo en la app.
- Mantén el estilo visual actual (tarjetas por asignatura, `panel`, `primary`…).
- Colores: usa las variables de `src/app/theme.css` (`var(--ink)`, `var(--card)`…), nunca colores fijos, para que funcione el modo oscuro. En las gráficas SVG, el color va en `style`, no en atributos.
- No uses `alert()` ni `confirm()`: usa confirmaciones dentro de la interfaz.
- Textos para estudiantes: claros, cortos y de tú.
- Al terminar, resume qué has cambiado y qué queda pendiente.
- Lo que veas que se puede mejorar fuera de la tarea va a `PENDIENTES.md`.
