# Pendientes

Cosas vistas al trabajar en una tarea que quedan para otra. Cuando se haga una, se borra de aquí.

## Pantallas sin scroll (principio de diseño de CLAUDE.md)

Todas las secciones caben ya en 1366×768, 1920×1080 e iPad (horizontal y vertical): Agenda, Biblioteca, Calculadora, Notas, Profesor IA y Ajustes.

- La regla `main.fit-screen` sigue en `grades.css` aunque la usan Notas, la Agenda, el Profesor IA, la Biblioteca y la Calculadora: pasarla a `globals.css` (escrito en unas pocas líneas muy largas) cuando se ordene ese archivo.
- **Calculadora**: las piezas de antes (`.pau-simple`, `.score-simple`…) siguen en `globals.css` y los pasos en `calculator.css`. Juntarlas cuando se ordene `globals.css`.

## Modo concentración

- **Con la app cerrada no hay aviso**: el sonido y la notificación salen del navegador, así que solo llegan si la app está abierta (aunque sea en segundo plano). En iPhone y iPad, con la app en segundo plano, el aviso puede llegar al volver a abrirla. Para avisar siempre habría que mandar un Web Push desde el servidor a la hora de acabar (el cron de cada 30 minutos no sirve: haría falta un Durable Object con alarma o una cola con retraso).
- **El sonido no suena con el iPhone en silencio** (Safari no reproduce audio web en modo silencio) ni si el navegador no deja sonar audio hasta que se pulsa algo (se prepara al pulsar «Empezar»; tras recargar a mitad de bloque puede no sonar).
- **Solo se guardan los bloques completos**: «Terminar» a mitad no guarda nada (lo avisa antes). Si se pide, se podría guardar lo hecho a partir de un mínimo de minutos.
- **Sin probar en un iPad de verdad**: el temporizador en segundo plano, el sonido y la notificación con la app en la pantalla de inicio.
- El resumen de la semana está en la Agenda; en Notas no hay nada todavía.

## Racha

- **Empieza de cero**: solo cuenta lo hecho desde que se publique. Lo de antes no tiene fecha fiable (las tareas completadas y los ejercicios hechos no guardan cuándo se marcaron), así que no se ha rellenado.
- **Desmarcar no quita el día**: si se marca una tarea o un ejercicio y se desmarca, ese día sigue contando. Es a propósito (sin castigos), pero se podría cambiar.
- **El recordatorio llega entre las 21:00 y las 21:30**: lo manda el cron de cada 30 minutos.
- Se ve solo en la Agenda (junto a la cuenta atrás). Una racha de más de 400 días se queda en 400.

## Biblioteca

- **Enunciados largos**: las páginas enteras (Filosofía, Historia, Inglés) y algunos ejercicios de Física no caben en el recuadro: se desplazan dentro de él, como un visor. Al separarlas en ejercicios sueltos se verán enteras.
- **«Qué cae más» solo cuenta lo que hay en la Biblioteca**: si faltan exámenes de algún año (ver docs/PAU-DATOS.md), los porcentajes son de los que hay. En Matemáticas II, Física, Tecnología, Inglés y Dibujo no hay porcentajes hasta limpiar los temas.
- **Segundo nivel (tipo de ejercicio)**: ya está preparado (campo `types` de cada ejercicio, `types` de cada tema en `frequency` y la vista de tipos al pulsar un tema), pero solo hay datos de tres tipos de Matemáticas II («Optimización», «Áreas entre curvas» y «Sistemas de ecuaciones»). Se rellena en la fase de datos en `src/data/pau-topics.json` (`types` o un `{topic, type}` en `rename`).
- **Filosofía**: «Modelo nuevo» cuenta desde 2025 (`NEW_MODEL_FROM` en `src/lib/pau-syllabus.ts`). Tomás de Aquino sigue en la Biblioteca con la etiqueta «Fuera del temario actual»; cuando haya simulacros (Plan de estudio) tienen que saltarse sus ejercicios (`exerciseOutOfSyllabus`). Los grupos son los de 2026-27: si cambian, se tocan en ese archivo.
- La etiqueta «Este tema ha salido en el …» usa el primer tema del ejercicio con datos cuando no se entra por un tema (desde un examen o desde el chat).

## Resto de la app

- **`savePlan` sin usar** en `src/lib/planner.ts`: solo lo usa `src/app/mcp/`, que no se compila (planes de ChatGPT de la versión anterior). Borrarlo junto con los archivos que no se usan.
- **Filas antiguas `grade:*`** en la tabla `settings`: eran notas de prueba del sistema anterior. La app ya no las lee ni las envía, pero siguen en D1. Borrarlas cuando se decida (`DELETE FROM settings WHERE key LIKE 'grade:%'`).
- **Iconos repetidos en la barra lateral**: Calculadora PAU y Notas tienen el mismo icono.
- **Exámenes de varios días** en la Agenda: para los avisos y para "Poner nota" cuenta el día en que empiezan.
- **Arrastrar en la Agenda**: solo se puede soltar en un día del mes o la semana que se ven. Para llevar un bloque a otro mes, «Editar / mover».
- **Fechas en los formularios**: el `<input type="date">` sale con el formato del idioma del navegador (en un navegador en inglés, mes/día/año).

## Datos PAU

El detalle, con números, está en `docs/PAU-DATOS.md`.

- **Fuentes en formatos antiguos**: los datos se siguen editando en los archivos de antes y `build:pau` los convierte. Cuando haya que editar mucho, pasar a editar directamente un formato propio y retirar las fuentes viejas.
- **Criterios de Inglés 2025 como exámenes**: 8 entradas «Criterios …» salen como exámenes. Deberían ser el campo `criteria` de su examen (y entonces sobran como exámenes; comprobar antes si hay progreso guardado con sus ids).
- **Exámenes «Modelo oficial» sin nombre** (Matemáticas II y Física 2020–2021) y nombres de convocatoria sin formato común: poner la convocatoria correcta en las fuentes.
- **Temas**: los arreglos de temas van en `src/data/pau-topics.json` (renombrar, tema de cada ejercicio, tipos e instrucciones del examen que no son ejercicios). Ya están juntos los duplicados de Matemáticas II y fuera los cajones «Problemas de examen» (Matemáticas, Tecnología) y «Cuestiones de examen» (Biología). Queda:
  - **Matemáticas II**: 154 de 366 ejercicios tienen el tema puesto de forma automática (por palabras): por eso todavía no enseña porcentajes. Revisarlos a mano.
  - **Biología**: «Biología celular» y «Biología celular y molecular» se solapan.
  - **Tecnología**: los 45 ejercicios de los cajones se han repartido por palabras y corregido a mano, pero los nombres de los temas (los de las fuentes) no son una lista fija: sigue «en revisión» en `TOPICS_UNDER_REVIEW`.
  - **Física**: 8 ejercicios sin tema; temas automáticos.
  - Temas con nombre de id en Inglés. Hace falta una lista fija de temas por asignatura.
- **Recortes de criterios cortados**: la Biblioteca ya los muestra junto a la solución (y la IA los recibe), pero 153 de los 239 miden menos de 40 px: una o dos líneas, y a veces la segunda partida por la mitad (p. ej. `web/exercises/matematicas-2026-24f6f1f0f6-p1-1-0-criteria-1.png`). Hay que volver a recortarlos con el criterio entero de cada ejercicio. Debajo sigue el enlace al PDF oficial de criterios.
- **PDF oficiales sin enlazar**: 17 (criterios de Matemáticas II 2021–2022, Física 2022 y 2025, Inglés 2021–2022 y la tabla de la normal de 2025). Enlazarlos a su examen (`criteria`) para que la Biblioteca y la IA los usen. Los `.txt` de Filosofía e Historia ya están enlazados (`text` y `criteriaText`).
- **Puntuación**: ningún ejercicio tiene `points`; saldrá al transcribir los enunciados.
- **Enlaces externos**: los PDF de 208 exámenes están solo en farmeandopau.com (alojarlos en el repo, descargados de la Junta). Las soluciones de Dibujo (MENTOOR) se ven dentro de un marco desde firebasestorage.googleapis.com.

## Notas: decisiones para revisar e ideas

- En **evaluación continua**, la recuperación de un trimestre solo cambia la nota de ese trimestre, no la final (la final sale de todas las notas juntas). La recuperación final sí cambia la nota final.
- El **objetivo del trimestre** es uno para los tres trimestres. Se podría poner uno por trimestre.
- Una **categoría con notas no se puede quitar** (sí renombrar). Falta una forma de mover sus notas a otra categoría.
- Las notas de asignaturas de la PAU que se quitan en Ajustes **se conservan**, pero no se ven ni cuentan. Si se vuelven a elegir, reaparecen.
- Tras cada guardado se recarga todo el espacio (`mutate` en `study-v2.tsx`). Con muchas notas puede ir lento; se podría actualizar solo lo cambiado.
- Si el servidor rechaza algo, el formulario dice "Mira el aviso de arriba" y el aviso se pone encima de la ventana. Sería más claro que `mutate` devolviera el mensaje y saliera en el propio formulario.
- `src/lib/grades-store.ts` (consultas a D1) no tiene tests automáticos; se probó a mano con `wrangler dev`. Se podrían añadir con `node:sqlite`.
- **Avisos**:
  - Los descartes se guardan por trimestre (`suspenso:historia:1`): si en el 2.º trimestre vuelves a ir por debajo, el aviso sale otra vez. El de "examen cerca" y el de "¿qué sacaste?" se descartan por examen.
  - Mientras haya un aviso de examen cerca de una asignatura (aunque lo descartes), no sale su aviso de "por debajo" para no repetir lo mismo; vuelve cuando pasa el examen.
  - El trimestre de una fecha es fijo: septiembre–diciembre 1.º, enero–marzo 2.º, abril–agosto 3.º. Cada centro tiene sus fechas; se podría configurar.
  - Descartar dos avisos a la vez desde dos dispositivos puede perder uno (el último que guarda gana). Solo haría falta volver a descartarlo.
  - Como mucho se guardan los 300 últimos descartes.
- **Recuperaciones** de un examen de la Agenda: "Poner nota" crea una nota normal; las recuperaciones no se enlazan con la Agenda.
- La **media de Bachillerato** se guarda en la Calculadora con 2 decimales y como media oficial. Si después cambian tus notas, hay que volver a pulsar "Usar en la Calculadora PAU" o "Traer de Notas".

## IA

- **Sin probar con la IA real**: el streaming del binding `AI` dentro del Worker, el tiempo de respuesta y las imágenes grandes por el binding. Se probó Gemma 4 por la API REST de Cloudflare (texto, imágenes y streaming) y la app entera con el proveedor falso.
- **«Explícame» manda todo el contexto en cada pregunta** (imágenes, enunciado, solución y criterios): las preguntas de seguimiento cuestan casi lo mismo que la primera. En Filosofía e Historia, con el texto del examen y de los criterios, cada pregunta puede llegar a unas 80 neuronas. Si se queda corto el plan gratuito, mandar el contexto completo solo en la primera y un resumen después.
- **El historial de «Explícame» no se guarda**: al cerrar el panel se pierde, salvo que el alumno pulse «Seguir en el chat».
- **Si el alumno cierra el panel a mitad de respuesta**, la IA termina igual y se cuenta la pregunta (así se apuntan bien las neuronas).
- **Moderación**: solo las instrucciones de sistema. Se podría pasar la pregunta por un modelo de moderación (Llama Guard, también en Workers AI) antes de responder, a costa de más neuronas.
- **Solución de Dibujo en SVG**: la única solución en imagen (`/eje-radical.svg`) no se manda a la IA porque los modelos solo leen PNG, JPEG o WebP.
- **Días en UTC**: los límites diarios se reinician a las 00:00 UTC (01:00 o 02:00 en España), como el contador de neuronas de Cloudflare.
- **Límites de la beta**: 50 preguntas y 10 fotos al día por alumno, con el mismo tope de la app (9.000 neuronas). Con muchos alumnos a la vez se llega antes al tope de la app que al de cada uno: mirar el uso en /admin y bajar las preguntas si hace falta (se cambian allí, sin publicar).
- **Sin preguntas, aún se pueden mandar las fotos que queden** (cupo aparte). Si hace falta, que una foto cuente también como pregunta.
- **Fotos sin probar con la IA real**: la calidad de la descripción que se guarda, que ignore de verdad los datos personales y cuánto tarda con fotos de 1600 px por el binding.
- **Las preguntas de seguimiento no vuelven a mandar la foto**, solo su descripción. Si la IA se pierde en la segunda pregunta, se puede volver a adjuntar.
- **Fotos HEIC en ordenador**: si el navegador no sabe abrirlas (Chrome o Firefox en Windows), sale un error y hay que mandarla en JPEG o PNG. En iPhone y iPad no pasa: la cámara y la galería ya dan JPEG.
- **Herramientas sin probar con la IA real en la app**: por la API REST de Cloudflare, Gemma 4 elige bien la herramienta en las tres preguntas de ejemplo y no usa ninguna en una duda normal; la app entera solo se ha probado con el proveedor falso. Falta ver en producción que el modelo no se invente ejercicios fuera de las tarjetas y cuánto tarda con dos rondas.
- **`mi_progreso` no encadena con `buscar_ejercicios`**: el modelo no suele pedir una segunda herramienta, así que `mi_progreso` ya trae los ejercicios para practicar.
- **La búsqueda por tema depende de la clasificación de temas** (ver «Temas» en Datos PAU): con cajones genéricos («Cuestiones de química»), «dame un ejercicio de X» encuentra menos de lo que hay. Si no hay un tema con ese nombre, busca en el enunciado en texto.
- **`temas_frecuentes` de Matemáticas II** devuelve unos 1.000 tokens (muchos temas y años): unas 10 neuronas más que en otras asignaturas. Se puede recortar a los 10 temas que más salen si hace falta.

## Transcripción de ejercicios (API de Gemini)

- **Enunciados en la Biblioteca**: salen de D1 (`/api/enunciados`), no de `web/pau-data`. Conviene mirar unos cuantos de cada asignatura con «Ver original» al lado: si la maquetación de alguna (cabeceras, apartados, puntos) sale rara, el análisis está en `src/lib/exam-text.ts` (se probó con 300 enunciados reales: cabecera en la mitad, apartados en el 40 %). Las preguntas con dos puntuaciones dentro (Lengua: «(0,5 puntos) y … (1 punto)») dejan los puntos en el texto. Más adelante se pueden pasar a `src/data/` para que también estén sin D1.
- **La imagen con figuras sale entera**: en los ejercicios con `[FIGURA: …]` se enseña el recorte completo (también lleva el texto), porque no hay recortes solo de la figura.
- **Tipos de ejercicio**: las listas de `src/lib/pau-types.ts` son una primera versión (sin revisar por un profesor). Si se cambia una, su asignatura se vuelve a clasificar sola. Mirar en «Qué cae más» que los tipos tienen sentido (sobre todo Historia, Arte y Filosofía, donde el tipo es la clase de pregunta).
- **Los ids de los modelos no se han comprobado con la API desde aquí** (este entorno no llega a Google): salen de la documentación de Google AI Studio (`gemma-4-26b-a4b-it`, `gemma-4-31b-it`, `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`). El Worker los comprueba con la lista de modelos de la clave cada 12 horas y, si uno no está, busca una versión suya (p. ej. `-preview`) o deja de usarlo. Mirar en /admin → Transcripción que los cinco salen «Listo»; si alguno sale «No está», poner su id en `GEMINI.models` de `config.ts`.
- **Mirar las primeras horas con la API real** en /admin → Transcripción y en `/api/transcripciones`: tokens por ejercicio de cada modelo (las cuentas de `tokensPerExercise` y `tokensPerPdf` son estimadas), cuántos dudosos, si salen 429 y algunos textos de cada asignatura. Si Gemma da muchos 429 por tokens, bajar `perRun`.
- **El límite de tokens por minuto de 3.8 Flash no venía en la lista**: se ha supuesto el de los Flash (250.000). Con 20 peticiones al día (12 ejercicios en cada una) sigue siendo lo más lento: Dibujo entero (unos 150) y lo que los demás no resuelvan. Si se queda corto, mirar en /admin cuántos esperan la «Revisión final».
- **Flash-Lite puede salir «bloqueada por recitación»** (textos de examen que están en internet; en diciembre, 109 ejercicios): en la revisión, ese modelo no vuelve a intentarlo con esos ejercicios y lo hace otro (Gemma no bloquea por recitación).
- **Una petición con varios ejercicios que falla los deja a todos sin ese intento** (y, en la revisión, ese modelo ya no los coge). Si pasa mucho con los lotes de Flash-Lite, bajar `batch`.
- **Umbral del 80 % (diciembre)**: de 1.107 ejercicios comparados, 68 quedaron por debajo (6 %). 14 eran falsos (instrucciones pegadas al ejercicio o una figura cortada a medias) y ya no lo son; el resto falta de verdad algo en una de las dos (una se cortó o se dejó un apartado). No hace falta bajarlo. La causa grande de dudosos fue otra: 538 tenían una sola transcripción porque Gemma falló (503 por saturación, 524 y 400 «User location is not supported»).
- **CPU**: el plan gratuito da 10 ms por pasada. Se usa base64 nativo y como mucho `maxBytesPerRun` (1,5 MB) de imágenes y PDF por pasada, pero no se ha medido en Cloudflare: si salen errores de CPU en el cron, bajar `maxBytesPerRun`.
- **Dibujo**: 24 láminas solo tienen PDF (sin imagen) y no entran.
- **Ejercicios de PDF con nombres repetidos** (15 en Matemáticas II de 2019, «Opción A» en las dos páginas, y uno en Historia): se distinguen por la página o por el orden. Conviene arreglar el bloque de esos ejercicios en los datos.

## Agenda por voz y dictar

- **Sin probar en Safari de iPad o iPhone**: aquí solo hay Chromium. El código graba en `audio/mp4` cuando no hay `webm` (Safari), sin trozos (`start()` sin intervalo), y Whisper entiende ese formato (probado por la API REST con un `.mp4` AAC). Falta probar en un iPad de verdad que pide el micrófono, graba, para a los 60 s y que la transcripción es buena.
- **Sin probar con la IA real en la app**: por la API REST, Whisper turbo transcribió bien los audios de prueba (`webm` y `mp4`) y Gemma con `response_format` sacó bien la lista. Falta en producción: el binding `AI` con audio en base64, acentos y ruido de clase, y cuánto tarda.
- **Una grabación en silencio cuenta como pregunta** (Whisper ya ha gastado neuronas). Si falla Gemma, no cuenta.
- **Coste**: unas 47 neuronas por minuto de audio más 5–8 de Gemma (≈20 una frase de 15 s; ≈57 un minuto entero). Cuenta como 1 pregunta (`AI_LIMITS.voice` en `config.ts`).
- **Fechas dudosas**: si no se entiende el día, se pone hoy con «Fecha (revísala)». El alumno siempre revisa antes de añadir.
- **Dictar en el Profesor IA** (micrófono junto a enviar): misma grabación (`src/app/voice-recorder.ts`) y solo Whisper, unas 47 neuronas por minuto. Cuenta como 1 pregunta. Probado en local con un micrófono falso de Chromium. Falta en «Explícame» (no se pidió) y en el chat del Plan de estudio cuando exista.

## Calendario (Google Calendar por iCal)

- **Google tarda en ver los cambios de la app**: Google Calendar vuelve a leer los calendarios añadidos «Desde URL» cuando quiere (suele ser cada pocas horas, a veces un día). No se puede forzar desde la app.
- **8 calendarios por pasada del cron** (`CALENDAR_LIMITS.usersPerRun` en `src/lib/calendar.ts`), por el límite de subpeticiones del plan gratuito. Con más de 8 calendarios conectados, cada uno se revisa cada ⌈N/8⌉ × 30 minutos. En Workers Paid se puede subir.
- **CPU del plan gratuito** (10 ms por invocación): leer un calendario muy grande puede pasarse. Mirar en producción los registros de «cron calendarios»; si fallan por CPU, hace falta Workers Paid o bajar `maxEvents`.
- **Repeticiones poco comunes**: de las reglas de repetición se entienden frecuencia, intervalo, número de veces, fecha final, días de la semana (también «el segundo martes»), días del mes y meses. Con otras partes (`BYSETPOS`, `BYWEEKNO`, `BYYEARDAY`, horas) solo se importa la primera fecha.
- Los eventos de Google entran como «personal», sin asignatura.
- **Eventos de Google borrados (diciembre de 2026)**: no había registros del Worker (Workers Logs estaba apagado; ya está activado), así que se miró el estado en D1 (solo lectura, sin contenido ni descifrar nada). Desde que se volvió a conectar (miércoles 16, 20:40 UTC), cada sincronización acaba bien pero Google devuelve el calendario sin eventos en las fechas que se importan, y la importación borraba entonces todo lo importado (ya no: ver «Protección al importar» en CLAUDE.md). Por su longitud, la dirección guardada es una «Dirección secreta» de un correo de la misma longitud que el de la cuenta que la conectó, y el lector de iCal sí entiende los formatos de Google (probado con series de años atrás, zonas horarias, saltos de línea y 3000 eventos). Queda por saber qué devuelve Google: la línea `calendario …` del registro lo dirá (`found` = eventos en el archivo, `parsed` = los entendidos, `incoming` = los de las fechas importadas). Si `found` es 0, los eventos están en otro calendario (uno compartido o del instituto: cada calendario tiene su propia dirección) o Google la da vacía a Cloudflare.
- **Cuentas de centros educativos** (Google Workspace, p. ej. `@g.educaand.es`): el administrador puede ocultar la «Dirección secreta en formato iCal». Sin ella no se puede importar ese calendario (la pública solo sirve si el calendario es público).
- **Los avisos del calendario solo salen en Ajustes**: si se ve que pasa a menudo, avisar también en la Agenda (p. ej., un punto en el icono de Ajustes).

## App instalable y notificaciones

- **Sin probar con un servicio de notificaciones real**: en local se probó todo con un servicio falso (cifrado igual que el ejemplo del RFC 8291, firma VAPID, cron, caducadas) y el service worker en Chromium. Falta ver que llegan de verdad en Android, iPhone/iPad (app en la pantalla de inicio, iOS 16.4 o posterior), Chrome, Firefox y Safari en Mac.
- **30 envíos por pasada del cron** (`PUSH_LIMITS.maxSends` en `src/lib/notifications.ts`), por el límite de subpeticiones del plan gratuito. Si a la misma hora tocan más, el resto sale en la pasada siguiente (media hora después); pasadas 3 horas, ese aviso ya no se manda. En Workers Paid se puede subir.
- **Horas cada media hora**: el cron va cada 30 minutos, así que las horas que se pueden elegir son en punto o y media.
- **El resumen del domingo no se manda si la semana está vacía**, ni el de tareas si no hay ninguna.
- **Cambiar las claves VAPID** deja sin valor todas las suscripciones: cada alumno tiene que volver a pulsar «Activar».
- **Iniciar sesión desde la app instalada en iPhone** (el acceso con Google sale de la app y vuelve): sin probar. La sesión dura 7 días, también en la app instalada.
- **Colores de arranque**: el manifest solo admite uno (el claro); la barra de la app sí sigue al tema elegido.

## Mis datos

- **Borrar los datos también borra el contador de preguntas a la IA de ese día** (tabla `ai_usage`), así que quien borra todo puede volver a preguntar ese día. El tope diario de toda la app (fila `*`) se mantiene.
- **La descarga no lleva el enlace iCal ni la dirección de Google Calendar** (son secretos; se ven en Ajustes → Calendario) ni las claves de las suscripciones de notificaciones.

## Modo oscuro con color

- **Tonos oscuros calculados** (`src/lib/tones.ts`): el mismo tono de cada asignatura, más oscuro (OKLab). Se aplican con `toneStyle` (`src/app/tone.ts`) y la clase `tone`. Están en la Agenda, la Biblioteca, el Profesor IA y Notas. Los puntos del modo concentración y algunas etiquetas pequeñas siguen con el color claro.
- Si se añade una asignatura con un color muy claro o muy gris, comprobar que el test de `tones.test.ts` sigue pasando (contraste con el texto y con la tarjeta).

## Modo claro

- **Texto blanco sobre naranja** (botones principales): en claro el contraste es 3,2 (vale para texto grande y en negrita). En oscuro ya usa `--accent-fill`, más hondo (4,7). Si se quiere igual en claro, basta con oscurecer `--accent-fill` en `:root` de `src/app/theme.css`.

## Cuentas, bienvenida y /admin

- **Correos sin probar de verdad**: verificar el correo y «He olvidado mi contraseña» se mandan con Resend (`RESEND_API_KEY` y `EMAIL_FROM`), pero solo se ha probado en local con `EMAIL_DEV_LOG` (el correo sale en el registro). Falta crear la cuenta de Resend, verificar un dominio y probar un envío real. Alternativa: Cloudflare Email Service cuando se pase a Workers Paid.
- **PBKDF2 con 50.000 vueltas**: es lo que cabe en los 10 ms de CPU del plan gratuito (medido: unos 7,6 ms). Lo recomendable hoy son 600.000; con Workers Paid se sube `PASSWORD.iterations` en `src/lib/accounts.ts` y cada contraseña se vuelve a guardar con las nuevas al entrar.
- **Usuarios de antes**: los de Google se dan de alta en `users` la próxima vez que entren (su sesión actual sigue valiendo hasta 7 días). Mientras tanto, /admin los cuenta como «sin ficha todavía» y su fecha de alta será la de ese acceso, no la real.
- **Administrador con contraseña**: solo abre /admin con el correo verificado. Sin servicio de correo, lo más fácil es entrar con Google con un correo de `ADMIN_EMAILS`.
- **Privacidad**: falta poner quién es el responsable y un correo de contacto en `/privacidad` (`src/app/privacy.tsx`), y revisarla con alguien de protección de datos antes de abrir la app a más gente (hay menores de 14 años: hace falta el consentimiento de sus padres).
- **Instalar en Android**: el botón «Instalar» de la guía usa el aviso de Chrome (`beforeinstallprompt`); al guardarlo para la guía, Chrome ya no enseña su barrita propia. Sin probar en un Android real ni en iPhone (la ilustración de Compartir es aproximada).
- **Fechas de /admin**: la gráfica de altas va por días en UTC (como el contador de la IA) y las fechas de la lista en hora de Madrid; entre las 00:00 y las 01:00/02:00 pueden no coincidir.

## Plan de estudio y simulacros

- **Estructura de los exámenes «A REVISAR»**: en `docs/SIMULACROS.md` hay 25 puntos dudosos (sobre todo cuántos puntos vale cada parte y entre qué opciones se elige). Hay que mirarlos con los criterios oficiales de cada asignatura y corregir `src/lib/exam-structure.ts`.
- **Filosofía, Historia, Lengua e Inglés en simulacros reales**: los recortes son páginas enteras o el examen entero; el alumno elige dentro de la página. Cuando la fase de datos tenga las preguntas sueltas, se puede afinar.
- **Ejercicios generados**: el modelo a veces se sale del temario (en la prueba, un plano tangente a una superficie en Matemáticas II) aunque las instrucciones lo piden. Los saltos de línea de LaTeX que se pierden en el JSON ya se arreglan (`fixLatexBreaks`); si aparecen otros fallos de LaTeX, añadirlos ahí con su test.
- **Tiempos**: proponer el plan y generar un simulacro tardan casi un minuto (medido: 53 y 67 s). La pantalla lo avisa, pero se podría pasar a streaming o generar ejercicio a ejercicio.
- **Coste del plan**: gasta 1 pregunta y unas 64 neuronas (un plan de 5 semanas), lo mismo que generar un simulacro (2 preguntas). Si el tope de la app se queda corto, subir `planCost` en `config.ts`.
- **Plan de 6 semanas como mucho** (`PLAN_LIMITS.maxDays`): para un examen más lejano, el plan cubre las próximas 6 semanas y se avisa de que después se puede hacer otro. Falta un «Continuar el plan» que proponga las siguientes semanas.
- **Fotos de las respuestas**: mientras se hace el simulacro, el texto se guarda en el navegador, pero las fotos solo en memoria: si se recarga la página antes de terminar, hay que volver a hacerlas.
- **Corrección con IA**: puede equivocarse (lo dice la pantalla). Sin probar con alumnos reales cómo de justa es la nota; los criterios oficiales solo están para algunas asignaturas.
- **1.º de Bachillerato**: solo hay simulacros generados por IA (no hay exámenes reales de 1.º) y el objetivo del plan es siempre «examen del instituto».
- **Corregir la hoja entera**: el coste de `docs/SIMULACROS.md` es estimado; hay que medirlo con fotos reales (y ver si Gemma reconoce bien qué respuesta es de cada ejercicio cuando la hoja no lleva los números claros). Si la letra no se lee, dice que no ha encontrado el ejercicio y no gasta.
- **Tipos de ejercicio en «Especifica»**: en los simulacros reales solo se reconocen los nombres de la lista cerrada (`typesFromNotes`); «solo indefinidas» o «sin parámetros» no filtran nada (en los generados sí llegan a la IA). Si se echa en falta, se puede pedir a la IA que traduzca el texto a tipos.
- **Ajustes del chat del plan**: la IA solo puede cambiar temas, minutos al día y días de descanso; la fecha del examen y la hora de empezar se cambian volviendo al formulario.

## Notas por criterios y plantillas de clase

- **Nota final del curso en 2BA**: la plantilla dice «media de los tres trimestres (a revisar)». Cuando se sepa cómo la calcula cada profesor, se cambia en /admin → Plantillas (pesos de los trimestres o evaluación continua) y los alumnos ven el aviso para aplicarla.
- **Tecnología**: «recuperaciones, subidas y trimestral hacen media con el examen original»; en la plantilla solo están las recuperaciones del 1.er trimestre. Las subidas y la trimestral se añaden como pruebas con «Hace media con» cuando existan.
- **Notas de antes al pasar a criterios**: las notas sin prueba no cuentan hasta que el alumno les elige una (la vista previa lo avisa y la lista dice «Sin prueba: no cuenta»). Se podría proponer la prueba por el título.
- **Plantillas en JSON**: /admin las edita como JSON (con «Rellenar con mis Notas» para empezar). Si se van a crear muchas, convendría un editor con formulario.
- **Inglés**: «cada parte es la media de esa parte en los dos exámenes» se hace con una nota por parte (Examen 1 · Writing…); si el profesor da una sola nota por examen, hay que meter las tres.

