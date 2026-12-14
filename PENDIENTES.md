# Pendientes

Cosas vistas al trabajar en una tarea que quedan para otra. Cuando se haga una, se borra de aquí.

## Pantallas que aún hacen scroll (principio de diseño de CLAUDE.md)

Medido con datos de ejemplo: lo que sobra de la página por debajo de la ventana, en píxeles. Notas, Ajustes y la portada de la Biblioteca ya caben en los cuatro tamaños.

| Pantalla | 1366×768 | 1920×1080 | iPad horizontal | iPad vertical |
|---|---|---|---|---|
| Agenda (mes) | 71 | 0 | 40 | 122 |
| Calculadora PAU | 998 | 648 | 956 | 1151 |
| Biblioteca: una asignatura (temas) | 802 | 490 | — | — |
| Biblioteca: exámenes completos | 2342 | 1868 | — | — |
| Biblioteca: ejercicios de un tema | 8979 | 8907 | — | — |

- **Agenda**: el calendario y el plan del día van uno debajo del otro; sobra poco. Ajustar el alto de las celdas al de la ventana o poner el plan del día en un panel lateral.
- **Calculadora PAU**: es un formulario largo (fase de acceso, fase de admisión, resultado). Pasarlo a pasos o pestañas, con el resultado siempre a la vista.
- **Biblioteca PAU**: las listas crecen con "Cargar 25 más". Paginar las tarjetas de temas y de exámenes, y mostrar los ejercicios de uno en uno ("3 de 25" con flechas).
- Al adaptarlas, sacar `useFitScreen`, `useElementSize`, `usePages`, `Pager` y `Modal` de `src/app/grades-ui.tsx` a un archivo común, y la regla `main.fit-screen` de `grades.css` a `globals.css`.

## Resto de la app

- **`confirm()` en la Agenda**: borrar un bloque usa `confirm()` (`src/app/study-v2.tsx`). Cambiarlo por una confirmación dentro de la interfaz, como en Notas (`ConfirmButton` en `src/app/grades-ui.tsx`).
- **Errores de zod en inglés**: fuera de Notas, los esquemas no tienen mensajes propios y al estudiante le llegan cosas como "Number must be less than or equal to 3" (`src/lib/planner.ts`, `src/app/api/workspace/route.ts`, `src/lib/pau-scenario.ts`).
- **Límite de 30 KB**: solo se comprueba con la cabecera `content-length`. Una petición sin esa cabecera se lee entera.
- **Pasar a zod 4**: `npm audit` avisa de un fallo en zod 3 (memoria con listas muy grandes). El límite de 30 KB lo reduce, pero el arreglo es zod 4, y cambia la forma de poner mensajes de error.
- **`savePlan` sin usar** en `src/lib/planner.ts`: solo lo usa `src/app/mcp/`, que no se compila (planes de ChatGPT de la versión anterior). Borrarlo junto con los archivos que no se usan.
- **Filas antiguas `grade:*`** en la tabla `settings`: eran notas de prueba del sistema anterior. La app ya no las lee ni las envía, pero siguen en D1. Borrarlas cuando se decida (`DELETE FROM settings WHERE key LIKE 'grade:%'`).
- **`ALTER` en `schema.sql`**: `Publicar.command` ejecuta `schema.sql` entero en cada despliegue y se para si algo falla. `ALTER TABLE … ADD COLUMN` falla la segunda vez, así que no sirve tal cual. Mejor tablas nuevas, o decidir otra forma de migrar, y aclararlo en CLAUDE.md. (La columna `entry_id` ya venía en el `CREATE TABLE` de la fase 1, así que no hizo falta.)
- **Media de Bachillerato en la Calculadora PAU**: en "Estimar por cursos" calcula (1.º + 2.º) / 2. La oficial es la media de todas las materias de los dos cursos, como ya hace Notas. "Traer de Notas" pone la buena en "Media oficial".
- **Exámenes de varios días** en la Agenda: para los avisos y para "Poner nota" cuenta el día en que empiezan.
- **Fechas en los formularios**: el `<input type="date">` sale con el formato del idioma del navegador (en un navegador en inglés, mes/día/año).

## Datos PAU

El detalle, con números, está en `docs/PAU-DATOS.md`.

- **Fuentes publicadas sin uso**: `web/pau-catalog.json` y `web/pau-exercises-extra.json` siguen en `web/` y se publican, pero la app ya lee `web/pau-data/`. Moverlas fuera de `web/` (por ejemplo, a `src/data/`) y cambiar `PAU_SOURCES` en `scripts/pau-sources.ts`.
- **Fuentes en formatos antiguos**: los datos se siguen editando en los archivos de antes y `build:pau` los convierte. Cuando haya que editar mucho, pasar a editar directamente un formato propio y retirar las fuentes viejas.
- **Criterios de Inglés 2025 como exámenes**: 8 entradas «Criterios …» salen como exámenes. Deberían ser el campo `criteria` de su examen (y entonces sobran como exámenes; comprobar antes si hay progreso guardado con sus ids).
- **Exámenes «Modelo oficial» sin nombre** (Matemáticas II y Física 2020–2021) y nombres de convocatoria sin formato común: poner la convocatoria correcta en las fuentes.
- **Temas**: 36 ejercicios de Tecnología con temas de Matemáticas (vienen de `web/pau-exercises-extra.json`), temas con nombre de id en Inglés, nombres que se solapan y cajones genéricos. Hace falta una lista fija de temas por asignatura.
- **Recortes de criterios**: 228 ejercicios tienen `criteriaImages` (trozos de los criterios oficiales), pero la Biblioteca no los muestra.
- **Archivos sin usar**: 217 archivos de `web/pau/` y `web/exercises/` que ningún dato usa (los `.txt` de Filosofía e Historia sirven para transcribir enunciados).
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
