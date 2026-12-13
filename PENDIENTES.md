# Pendientes

Cosas vistas al trabajar en una tarea que quedan para otra. Cuando se haga una, se borra de aquí.

## Resto de la app

- **`confirm()` en la Agenda**: borrar un bloque usa `confirm()` (`src/app/study-v2.tsx`). Cambiarlo por una confirmación dentro de la interfaz, como en Notas (`ConfirmButton` en `src/app/grades-ui.tsx`).
- **Errores de zod en inglés**: fuera de Notas, los esquemas no tienen mensajes propios y al estudiante le llegan cosas como "Number must be less than or equal to 3" (`src/lib/planner.ts`, `src/app/api/workspace/route.ts`, `src/lib/pau-scenario.ts`).
- **Límite de 30 KB**: solo se comprueba con la cabecera `content-length`. Una petición sin esa cabecera se lee entera.
- **Pasar a zod 4**: `npm audit` avisa de un fallo en zod 3 (memoria con listas muy grandes). El límite de 30 KB lo reduce, pero el arreglo es zod 4, y cambia la forma de poner mensajes de error.
- **`savePlan` sin usar** en `src/lib/planner.ts`: solo lo usa `src/app/mcp/`, que no se compila (planes de ChatGPT de la versión anterior). Borrarlo junto con los archivos que no se usan.
- **Filas antiguas `grade:*`** en la tabla `settings`: eran notas de prueba del sistema anterior. La app ya no las lee ni las envía, pero siguen en D1. Borrarlas cuando se decida (`DELETE FROM settings WHERE key LIKE 'grade:%'`).
- **`ALTER` en `schema.sql`**: `Publicar.command` ejecuta `schema.sql` entero en cada despliegue y se para si algo falla. `ALTER TABLE … ADD COLUMN` falla la segunda vez, así que no sirve tal cual. Mejor tablas nuevas, o decidir otra forma de migrar, y aclararlo en CLAUDE.md.
- **Media de Bachillerato en la Calculadora PAU**: en "Estimar por cursos" calcula (1.º + 2.º) / 2. La oficial es la media de todas las materias de los dos cursos, como ya hace Notas. El botón "Usar mi media de Bachillerato de Notas" pone la buena en "Media oficial".

## Notas: decisiones para revisar e ideas

- En **evaluación continua**, la recuperación de un trimestre solo cambia la nota de ese trimestre, no la final (la final sale de todas las notas juntas). La recuperación final sí cambia la nota final.
- El **objetivo del trimestre** es uno para los tres trimestres. Se podría poner uno por trimestre.
- Una **categoría con notas no se puede quitar** (sí renombrar). Falta una forma de mover sus notas a otra categoría.
- Las notas de asignaturas de la PAU que se quitan en Ajustes **se conservan**, pero no se ven ni cuentan. Si se vuelven a elegir, reaparecen.
- La columna `entry_id` de `grade_items` está creada pero sin usar: es para enlazar notas con exámenes de la Agenda.
- Tras cada guardado se recarga todo el espacio (`mutate` en `study-v2.tsx`). Con muchas notas puede ir lento; se podría actualizar solo lo cambiado.
- Si el servidor rechaza algo, el mensaje sale en el aviso de arriba de la página y el formulario dice "Mira el aviso de arriba". En móvil sería mejor mostrar el mensaje en el propio formulario.
- `src/lib/grades-store.ts` (consultas a D1) no tiene tests automáticos; se probó a mano con `wrangler dev`. Se podrían añadir con `node:sqlite`.
