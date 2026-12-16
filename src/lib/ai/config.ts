/**
 * Configuración de la IA: modelos y límites. Para cambiar de modelo o de números, solo
 * se toca este archivo.
 */

export type AiModel = {
  /** Id del catálogo de Workers AI. */
  id: string;
  /** Opciones que se mandan siempre a este modelo. */
  options: Record<string, unknown>;
  /** Precio en neuronas por millón de tokens (1.000 neuronas = 0,011 $). Solo se usa si la respuesta no trae las neuronas. */
  neuronsPerMillion: { input: number; output: number };
};

const gemma4: AiModel = {
  id: '@cf/google/gemma-4-26b-a4b-it',
  // Sin razonamiento interno: responde antes y gasta menos.
  options: { chat_template_kwargs: { enable_thinking: false } },
  // 0,10 $ y 0,30 $ por millón de tokens.
  neuronsPerMillion: { input: 9091, output: 27273 },
};

/** Modelo de voz (audio a texto). */
export type SpeechModel = {
  id: string;
  options: Record<string, unknown>;
  /** Precio en neuronas por minuto de audio. */
  neuronsPerAudioMinute: number;
};

/**
 * Whisper large v3 turbo: el mejor del catálogo para español a buen precio (0,000513 $ por
 * minuto de audio, unas 47 neuronas). Entiende el audio de Safari (mp4) y de Chrome (webm)
 * tal cual. vad_filter quita los silencios (y con ellos las frases que se inventa en ellos).
 * Deepgram Nova-3 cuesta 10 veces más y Flux solo entiende inglés.
 */
const whisperTurbo: SpeechModel = {
  id: '@cf/openai/whisper-large-v3-turbo',
  options: { language: 'es', vad_filter: true },
  neuronsPerAudioMinute: 46.64,
};

/**
 * text: chat del Profesor IA. vision: «Explícame este ejercicio» (lee las imágenes del
 * enunciado, la solución y los criterios). Hoy los dos son Gemma 4 26B: es el más barato
 * de los que se probaron, escribe bien en español y lee fórmulas de imágenes.
 */
/** transcribe: pasa a texto, de madrugada, los ejercicios que solo tienen imagen (ver AI_LIMITS.transcribe). */
export const AI_MODELS: { text: AiModel; vision: AiModel; speech: SpeechModel; transcribe: AiModel } = {
  text: gemma4,
  vision: gemma4,
  speech: whisperTurbo,
  transcribe: gemma4,
};

export const AI_LIMITS = {
  /**
   * Preguntas al día por alumno (cada respuesta de la IA cuenta una). Este número y los de
   * photo.dailyLimit y globalDailyNeurons son los de partida: se cambian desde /admin sin
   * tocar código (se guardan en D1, tabla app_settings; ver limits.ts).
   */
  studentDailyMessages: 50,
  /** Tope de neuronas al día para toda la app. El plan gratuito de Workers AI da 10.000. */
  globalDailyNeurons: 9000,
  /** Neuronas que se apartan al empezar cada respuesta; al terminar se ajustan a lo gastado. */
  reserveNeurons: 40,
  /** Tokens máximos de cada respuesta. */
  maxOutputTokens: { explain: 1400, hint: 450, ask: 900, chat: 900 },
  /** Conversaciones guardadas por alumno en el Profesor IA. */
  conversationsPerStudent: 30,
  /** Mensajes (del alumno y de la IA) por conversación. */
  messagesPerConversation: 40,
  /** Caracteres de cada mensaje del alumno. */
  messageChars: 2000,
  /** Mensajes anteriores que se le mandan a la IA en cada pregunta. */
  historyMessages: 12,
  /** Imágenes como mucho por ejercicio (enunciado, solución y criterios). */
  exerciseImages: 4,
  /** Caracteres como mucho de cada texto de contexto (enunciado, solución, criterios). */
  contextChars: 7000,
  /**
   * Herramientas del Profesor IA (function calling): la IA consulta la Biblioteca, los temas que
   * caen y el progreso y las notas del alumno. Solo leen.
   */
  tools: {
    /** Preguntas extra del límite diario que gasta una respuesta que consulta herramientas (una vez por respuesta). */
    cost: 1,
    /** Vueltas como mucho en las que la IA puede pedir herramientas; en la siguiente tiene que responder. */
    maxRounds: 2,
    /** Herramientas como mucho en cada vuelta. */
    maxCalls: 3,
  },
  /** Fotos en el Profesor IA (una por mensaje). La foto no se guarda: en el historial queda una descripción breve. */
  photo: {
    /** Fotos al día por alumno: un cupo aparte, un mensaje con foto no gasta preguntas. */
    dailyLimit: 10,
    /** El navegador la reduce a este lado máximo (px) y la pasa a JPEG con esta calidad. */
    maxSide: 1600,
    quality: 0.8,
    /** Tamaño máximo de la foto en la petición (data URL en base64, unos 750 KB de JPEG). El resto de la petición sigue con 30 KB. */
    maxChars: 1_000_000,
    /** Tokens de la descripción breve que se guarda en el historial. */
    describeTokens: 60,
  },
  /**
   * Voz. Añadir a la Agenda por voz: el audio pasa a texto (AI_MODELS.speech) y el modelo de
   * texto saca la lista de exámenes y tareas. Dictar en los chats (micrófono del Profesor IA):
   * solo pasa a texto, que se queda en la caja para revisarlo. El audio no se guarda nunca.
   */
  voice: {
    /** Preguntas del límite diario que gasta cada grabación (Agenda por voz y dictar). */
    cost: 1,
    /** Segundos como mucho de cada grabación (el navegador para solo). */
    maxSeconds: 60,
    /** Tamaño máximo del audio en la petición (base64; 60 s de audio comprimido caben de sobra). */
    maxChars: 1_500_000,
    /** Tokens de la lista que devuelve el modelo de texto. */
    maxTokens: 700,
  },
  /**
   * Plan de estudio y simulacros (src/lib/study-api.ts). Cada acción gasta estas preguntas del
   * límite diario (studentDailyMessages); si la IA falla, no gasta. Lo que cuesta de verdad en
   * neuronas está medido en docs/SIMULACROS.md.
   */
  study: {
    /**
     * Proponer el plan o rehacerlo con los cambios que pide el alumno. Medido: 64 neuronas un plan
     * de 5 semanas con 31 sesiones (unos 67 tokens por sesión). planTokens deja sitio para el plan
     * más largo (42 días con 2 sesiones al día, unas 170 neuronas); si se corta, sale el plan de reserva.
     */
    planCost: 1,
    planTokens: 6000,
    /** Generar un simulacro con IA: todos los ejercicios de una vez, con su solución y sus criterios. Medido: 65 neuronas 4 ejercicios (unas 100 con 6). */
    generateCost: 2,
    generateTokens: 4500,
    /** Ejercicios como mucho de un simulacro generado. */
    maxGenerated: 6,
    /** Corregir un ejercicio. Medido: 9-14 neuronas con respuesta escrita y 17 con foto, que gasta además una foto del cupo. */
    correctCost: 1,
    correctTokens: 700,
    /** Caracteres de cada respuesta escrita. */
    answerChars: 4000,
    /** Simulacros guardados como mucho por alumno. */
    simulacrosPerStudent: 200,
    /** Planes a la vez por alumno. */
    plansPerStudent: 12,
  },
  /**
   * Transcripción nocturna (src/lib/ai/transcribe.ts): de madrugada, la IA pasa a texto los
   * ejercicios de la Biblioteca que solo tienen imagen. Gasta de las mismas neuronas del día
   * que los alumnos, así que cuenta en el tope de la app (globalDailyNeurons).
   */
  transcribe: {
    /** Franja, en hora de Madrid (de from incluida a to sin incluir). El cron la cubre en invierno y en verano. */
    window: { from: '03:00', to: '05:00' },
    /** Neuronas como mucho cada noche, contadas con los tokens que devuelve la IA en cada ejercicio. */
    nightlyNeurons: 5000,
    /** Neuronas del día que quedan siempre para los alumnos (de globalDailyNeurons). */
    keepForStudents: 4000,
    /**
     * Neuronas que se apartan al empezar cada ejercicio; al terminar se ajustan a lo gastado.
     * Es lo que puede gastar como mucho uno largo (1.500 tokens de respuesta son unas 41 más
     * las imágenes), así el tope de la noche no se pasa.
     */
    reserveNeurons: 60,
    /** Intentos como mucho por ejercicio: si falla, se reintenta una vez, la noche siguiente. */
    attempts: 2,
    /** Ejercicios como mucho en cada pasada del cron (el plan gratuito da 10 ms de CPU por pasada). */
    perRun: 6,
    /** Tokens máximos de cada transcripción (un texto largo de Lengua cabe de sobra). */
    maxTokens: 1500,
    /** Imágenes como mucho por ejercicio. */
    maxImages: 4,
    /** Por debajo de estos caracteres (sin las instrucciones del examen), la transcripción queda como dudosa. */
    minChars: 40,
    /** Un ejercicio que se queda «en curso» más de estos minutos (la pasada se cortó) pasa a error. */
    staleMinutes: 15,
  },
};
