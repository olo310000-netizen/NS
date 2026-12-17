# Simulacros: estructura del examen de cada asignatura

Estructura del examen de la PAU de Andalucía que siguen los simulacros del Plan de estudio. Está deducida de los exámenes de **2025 y 2026** de la Biblioteca (`web/pau-data`), mirando cómo se numeran los ejercicios y de qué temas son. El código está en `src/lib/exam-structure.ts`; si cambias algo allí, cámbialo también aquí.

**Lo dudoso está marcado «A REVISAR»**: sobre todo cuántos puntos vale cada parte y entre qué opciones se elige. Para confirmarlo hay que mirar los criterios oficiales de corrección de cada asignatura (los PDF de criterios están enlazados en la Biblioteca).

## Cómo se arma un simulacro con exámenes reales

- **Un ejercicio por parte**, en el orden del examen. Si el alumno pide menos ejercicios que partes, salen las primeras; si pide más, se da otra vuelta (máximo 8).
- **Los temas elegidos mandan**: solo salen ejercicios cuyos temas están todos entre los elegidos (si eliges límites, derivadas e integrales, no sale nada de álgebra ni de geometría, tampoco un ejercicio que mezcle integrales y matrices). La estructura se ajusta a esos temas (`adaptStructure` en `src/lib/exam-structure.ts`): las partes de otros temas se quitan, las que tenían varios se quedan con los elegidos («Ejercicio 2 · Integrales») y se numeran otra vez desde 1. Se reparten para cubrir todos los temas elegidos antes de repetir uno.
- **Lo que especifica el alumno** (cuadro de texto libre, 300 caracteres): en los reales, si nombra tipos de ejercicio de la lista cerrada (`typesFromNotes` en `src/lib/pau-types.ts`: «solo por partes y cambio de variable»), solo salen ejercicios de esos tipos (los clasificados en D1 y los puestos a mano); si no hay ninguno, lo dice y propone «Generados por IA». En los generados, va tal cual a las instrucciones.
- **No repite**: ni el mismo ejercicio ni dos recortes iguales (misma imagen, o mismo examen y número).
- **Prioridad**: primero lo que el alumno no ha hecho (tabla `progress`), después lo que no le ha salido en otros simulacros y después lo del modelo nuevo (desde 2025). El resto, al azar.
- **Nunca** salen ejercicios fuera del temario actual (Tomás de Aquino en Filosofía) ni recortes sin enunciado.
- Los puntos se reparten para que el simulacro **sume 10**, en la proporción de cada parte.
- En **Lengua, Inglés, Filosofía e Historia** todas las partes salen **del mismo examen**, porque las preguntas son sobre el mismo texto o están en la misma página.
- La función es `pickExercises` (`src/lib/simulacro.ts`), con tests en `src/lib/simulacro.test.ts` (también con los datos reales).

## Simulacros generados por IA

Siguen las mismas partes y puntos de esta tabla. Nivel del 1 al 10: **8 es el nivel de la PAU** y 10, algo más difícil. Van en texto con fórmulas en LaTeX, marcados «Generado por IA», con su solución y sus criterios, que solo se ven al corregir.

- Los saltos de línea de LaTeX que se pierden en el JSON (una barra suelta dentro de `\begin{cases}`, `\begin{pmatrix}`…) se arreglan al recibirlos (`fixLatexBreaks` en `src/lib/ai/study.ts`).
- Con temas elegidos, cada parte lleva su tema y las instrucciones dicen que ningún ejercicio ni apartado puede ser de otro, aunque en la PAU esa parte sea de otro.
- **A REVISAR**: en la prueba, uno de los 4 ejercicios de Matemáticas II (plano tangente a una superficie) era de fuera del temario. Las instrucciones piden ceñirse a los temas elegidos, pero el modelo puede salirse.

## Hacerlo y corregirlo

- Una sola pantalla, sin scroll: a la izquierda el ejercicio (enunciado transcrito con aspecto de examen si lo hay, con «Ver original»), sus flechas y el cronómetro; a la derecha un mini chat por ejercicio para responder escribiendo, dictando (micrófono, 1 pregunta como en el Profesor IA) o con una foto. Lo escrito se guarda en el navegador; la foto, solo en memoria.
- **Terminar**: lo respondido en el chat se corrige ejercicio a ejercicio. Con **«Fotos de mi hoja»** (1 o 2 fotos de toda la hoja), lo que falta se corrige de una vez (`correct_sheet`): la IA busca la respuesta de cada ejercicio y los corrige todos en una petición. Lo que no encuentra se queda sin corregir y no gasta: se puede responder en el chat o terminar (cuenta 0).

## Lo que cuesta (medido)

Medido el 16-12-2026 con Workers AI de verdad (Gemma 4, el modelo de `AI_MODELS.text` y `AI_MODELS.vision`), llamando a `handlePlan` con una base de datos en memoria. Las preguntas son las que gasta el alumno de su límite diario (`AI_LIMITS.study` en `src/lib/ai/config.ts`); las neuronas, las que gasta la cuenta.

| Acción | Neuronas | Tokens (entrada / salida) | Tiempo | Gasta |
| --- | --- | --- | --- | --- |
| Proponer un plan (Matemáticas II, 5 semanas, 3 temas, 31 sesiones) | 64 | 857 / 2067 | 53 s | 1 pregunta |
| Generar un simulacro con IA (4 ejercicios, nivel 8) | 65 | 377 / 2252 | 67 s | 2 preguntas |
| Corregir un ejercicio real con respuesta escrita | 14 | 1335 / 78 | 5 s | 1 pregunta |
| Corregir un ejercicio real con foto de la respuesta | 17 | 1512 / 106 | 5 s | 1 pregunta y 1 foto |
| Corregir un ejercicio generado | 11 | 909 / 84 | 4 s | 1 pregunta |
| Corregir un ejercicio de Lengua (texto) | 9 | 656 / 102 | 4 s | 1 pregunta |
| Corregir la hoja entera (4 ejercicios reales, 2 fotos) · **estimado, sin medir** | ~80 | ~6000 / ~1000 | — | 4 preguntas y 2 fotos |

- Un plan cuesta unos 67 tokens de salida por sesión: el más largo (42 días con 2 sesiones al día) rondaría las 170 neuronas. Por eso `planTokens` es 6000; si aun así se corta, sale el plan de reserva y no gasta pregunta.
- Un simulacro generado de 6 ejercicios rondaría las 100 neuronas.
- Un simulacro completo con 4 ejercicios generados y corregidos: 2 + 4 = **6 preguntas** y unas 110 neuronas. Con exámenes reales: 4 preguntas (elegir los ejercicios no gasta) y unas 50 neuronas.
- Proponer el plan y generar tardan casi un minuto: la pantalla lo avisa mientras espera.
- Ejercicio ya corregido: no vuelve a gastar. Respuesta en blanco: 0 sin llamar a la IA.
- Hoja entera: 1 pregunta por ejercicio que encuentra en las fotos y las fotos del cupo; si no encuentra ninguno o la IA falla, no gasta. `sheetTokensPerExercise` (450) deja sitio para la corrección y lo leído de cada uno.
- Pedir cambios en el plan cuesta lo mismo que proponerlo (1 pregunta); con «ajustes» la IA puede cambiar también los temas, los minutos al día y los días de descanso (`normalizeAdjustments` en `src/lib/study-plan.ts` los valida).

## Matemáticas II (`matematicas`)

Deducida de 12 exámenes de 2025 y 2026. 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Ejercicio 1 · Análisis | 2,5 | temas: Límites y continuidad, Derivadas y aplicaciones, Integrales y áreas |
| Ejercicio 2 · Análisis | 2,5 | temas: Límites y continuidad, Derivadas y aplicaciones, Integrales y áreas |
| Ejercicio 3 · Álgebra o geometría | 2,5 | temas: Matrices y sistemas, Geometría espacial |
| Ejercicio 4 · Geometría o probabilidad | 2,5 | temas: Geometría espacial, Probabilidad y estadística |

- **A REVISAR**: En 2026 los ejercicios 3 y 4 tienen dos opciones (3.1 o 3.2, 4.1 o 4.2); en 2025 había 7 ejercicios. El simulacro pone una de las dos.
- **A REVISAR**: Reparto de puntos (2,5 cada uno) sin confirmar con los criterios oficiales.

## Matemáticas Aplicadas a las Ciencias Sociales II (`mates-sociales`)

Deducida de 15 exámenes de 2025 y 2026 (3 modelos). 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Ejercicio 1 · Álgebra | 2,5 | temas: Matrices y sistemas, Sistemas de ecuaciones, Programación lineal |
| Ejercicio 2 · Análisis | 2,5 | temas: Funciones y derivadas, Optimización |
| Ejercicio 3 · Probabilidad | 2,5 | temas: Probabilidad |
| Ejercicio 4 · Estadística | 2,5 | temas: Estadística, Probabilidad |

- **A REVISAR**: En 2025 había 7 ejercicios y en 2026, 4: falta confirmar si se elige entre opciones.
- **A REVISAR**: Reparto de puntos sin confirmar.

## Física (`fisica`)

Deducida de 9 exámenes de 2025 y 2026. 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Bloque A · Gravitación | 2,5 | temas: Campo gravitatorio |
| Bloque B · Electromagnetismo | 2,5 | temas: Campo eléctrico, Campo magnético e inducción |
| Bloque C · Ondas y óptica | 2,5 | temas: Ondas y vibraciones, Óptica |
| Bloque D · Física moderna | 2,5 | temas: Física cuántica, Física nuclear y relatividad |

- **A REVISAR**: Cada bloque trae dos opciones en el mismo recorte: el alumno elige una.

## Química (`quimica`)

Deducida de 15 exámenes de 2025 y 2026 (3 modelos). 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Pregunta 1 · Átomo y enlace | 2 | temas: Estructura atómica, Enlace químico |
| Pregunta 2 · Energía y electroquímica | 2 | temas: Termoquímica y cinética, Electroquímica |
| Pregunta 3 · Equilibrios | 2 | temas: Equilibrio químico, Ácidos y bases |
| Pregunta 4 · Química orgánica | 2 | temas: Formulación, Química orgánica |
| Pregunta 5 · Problema | 2 | temas: Equilibrio químico, Ácidos y bases, Electroquímica |

- **A REVISAR**: Las preguntas 1 a 4 tienen opción A y B; la 5 es única. El tema de cada pregunta varía entre convocatorias.
- **A REVISAR**: Reparto de puntos (2 cada una) sin confirmar.

## Biología (`biologia`)

Deducida de 15 exámenes de 2025 y 2026 (3 modelos). 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Ejercicio 1 · Biomoléculas | 2 | temas: Biomoléculas |
| Ejercicio 2 · Célula | 2 | temas: Biología celular, Biología celular y molecular, Organización celular, Teoría celular |
| Ejercicio 3 · Metabolismo | 2 | temas: Metabolismo |
| Ejercicio 4 · Genética | 2 | temas: Genética |
| Ejercicio 5 · Inmunología | 2 | temas: Inmunología |

- **A REVISAR**: Los temas de cada ejercicio cambian entre convocatorias (hay ejercicios con apartados 2.1, 2.2…).
- **A REVISAR**: Reparto de puntos sin confirmar.

## Tecnología e Ingeniería II (`tecnologia`)

Deducida de 11 exámenes de 2025 y 2026. 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Ejercicio 1 · Materiales | 2,5 | temas: Materiales |
| Ejercicio 2 · Máquinas y sistemas | 2,5 | temas: Máquinas térmicas, Máquinas y energía, Neumática e hidráulica, Estructuras y mecanismos |
| Ejercicio 3 · Control y lógica | 2,5 | temas: Control y automatización, Lógica digital |
| Ejercicio 4 · Electricidad e informática | 2,5 | temas: Electricidad y electrónica, Sistemas informáticos e inteligencia artificial |

- **A REVISAR**: Falta confirmar si se elige entre opciones dentro de cada ejercicio.

## Empresa y Diseño de Modelos de Negocio (`empresa`)

Deducida de 15 exámenes de 2025 y 2026 (3 modelos). 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Problema 1 | 2,5 | número: `^Problema 1$` |
| Problema 2 | 2,5 | número: `^Problema 2$` |
| Cuestión del bloque A | 1 | número: `^A\.\d$` |
| Cuestión del bloque B | 1 | número: `^B\.\d$` |
| Cuestión del bloque C | 1 | número: `^C\.\d$` |
| Cuestión del bloque D | 1 | número: `^D\.\d$` |
| Cuestión del bloque E | 1 | número: `^E\.\d$` |

- **A REVISAR**: Puntos de problemas y cuestiones y cuántas cuestiones se eligen en cada bloque, sin confirmar.

## Geografía (`geografia`)

Deducida de 14 exámenes de 2025 y 2026 (3 modelos). 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Ejercicio 1 | 2,5 | número: `^Ejercicio 1$` · desde 2025 |
| Ejercicio 2 | 2,5 | número: `^Ejercicio 2$` · desde 2025 |
| Ejercicio 3 | 2,5 | número: `^Ejercicio 3(\.\d)?$` · desde 2025 |
| Ejercicio 4 · Vocabulario | 2,5 | número: `^(Ejercicio )?4(\.\d)?$|^Bloque [AB]$` · desde 2025 |

- **A REVISAR**: Los ejercicios 3 y 4 tienen dos opciones (3.1 o 3.2, 4.1 o 4.2).
- **A REVISAR**: Reparto de puntos sin confirmar.

## Historia del Arte (`arte`)

Deducida de 12 exámenes de 2025 y 2026 (3 modelos). 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Comentario de una imagen | 2,5 | número: `^Imagen [A-D]$` · desde 2025 |
| Comentario de otra imagen | 2,5 | número: `^Imagen [A-D]$` · desde 2025 |
| Desarrollo de un tema | 2,5 | número: `^Enunciado \d$` · desde 2025 |
| Desarrollo de otro tema | 2,5 | número: `^Enunciado \d$` · desde 2025 |

- **A REVISAR**: El examen trae 4 imágenes y 3 enunciados: falta confirmar cuántos se eligen de cada y cuánto vale cada uno.

## Dibujo Técnico II (`dibujo`)

Deducida de 15 exámenes de 2025 y 2026 (3 modelos). 90 minutos. Cada parte puede salir de un examen distinto. Respuesta: foto.

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Lámina | 2,5 | número: `^Lámina \d$` · desde 2025 |
| Lámina | 2,5 | número: `^Lámina \d$` · desde 2025 |
| Lámina | 2,5 | número: `^Lámina \d$` · desde 2025 |
| Lámina | 2,5 | número: `^Lámina \d$` · desde 2025 |

- **A REVISAR**: El examen trae 4 o 6 láminas: falta confirmar cuántas se resuelven y cuánto vale cada una. La respuesta va en foto.

## Lengua Castellana y Literatura II (`lengua`)

Deducida de 13 exámenes de 2025 y 2026 (3 modelos). 90 minutos. Todas las partes del **mismo examen** (comparten texto). Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Pregunta 1 · Comentario | 1,5 | número: `^1$` |
| Pregunta 2 · Comentario | 1,5 | número: `^2$` |
| Pregunta 3 · Argumentación | 2 | número: `^3$` |
| Pregunta 4a · Sintaxis | 1 | número: `^4a$` |
| Pregunta 4b · Léxico | 1 | número: `^4b$` |
| Pregunta 5 · Literatura | 3 | número: `^5a · opción 1 · 1$` |

- **A REVISAR**: Las preguntas 1 a 4 son sobre el mismo texto: van todas del mismo examen.
- **A REVISAR**: La 4c no sale en todos los exámenes y la 5 tiene opciones (5a, 5b, opción 1 y 2): el simulacro pone solo la primera.
- **A REVISAR**: Reparto de puntos sin confirmar con los criterios oficiales.

## Inglés (`ingles`)

Deducida de 22 exámenes de 2025 y 2026. 90 minutos. Todas las partes del **mismo examen** (comparten texto). Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Comprensión lectora | 4 | número: `^Comprensión lectora$` |
| Uso del inglés | 3 | número: `^Uso del inglés y gramática$` |
| Expresión escrita | 3 | número: `^Expresión escrita$` |

- **A REVISAR**: Reparto de puntos entre las tres partes sin confirmar.

## Historia de la Filosofía (`filosofia`)

Deducida de 12 exámenes de 2025 y 2026. 90 minutos. Todas las partes del **mismo examen** (comparten texto). Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Parte 1 · Comentario y disertación | 5 | número: `^Página 1$` |
| Parte 2 · Comentario y disertación | 5 | número: `^Página 2$` |

- **A REVISAR**: Los recortes son páginas enteras del examen: el alumno elige dentro de cada página.
- **A REVISAR**: Tomás de Aquino está fuera del temario actual: sus exámenes no salen en simulacros.
- **A REVISAR**: Reparto de puntos sin confirmar.

## Historia de España (`historia`)

Deducida de 10 exámenes de 2025 y 2026. 90 minutos. Todas las partes del **mismo examen** (comparten texto). Respuesta: texto (o foto).

| Parte | Puntos | Qué ejercicios valen |
| --- | --- | --- |
| Parte 1 | 5 | número: `^Página 1$` |
| Parte 2 | 5 | número: `^Página 2$` |

- **A REVISAR**: Los recortes son páginas enteras: el alumno elige las preguntas dentro de cada página.
- **A REVISAR**: Reparto de puntos sin confirmar.
