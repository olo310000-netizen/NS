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
export const AI_MODELS: { text: AiModel; vision: AiModel; speech: SpeechModel } = {
  text: gemma4,
  vision: gemma4,
  speech: whisperTurbo,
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
    /**
     * Corregir con fotos de la hoja entera (1 o 2): una sola petición con todos los ejercicios que
     * faltan. Gasta correctCost por ejercicio corregido (los que no están en la foto, no) y las fotos del cupo.
     */
    sheetPhotos: 2,
    sheetTokensPerExercise: 450,
    /** Caracteres de cada respuesta escrita. */
    answerChars: 4000,
    /** Simulacros guardados como mucho por alumno. */
    simulacrosPerStudent: 200,
    /** Planes a la vez por alumno. */
    plansPerStudent: 12,
  },
};

/**
 * Transcripción de los ejercicios de la Biblioteca con la API gratuita de Gemini (Google AI
 * Studio, secreto GEMINI_API_KEY; ver src/lib/ai/transcribe-store.ts). No gasta neuronas de
 * Workers AI: la Gemma de Cloudflare queda solo para los alumnos.
 * Límites del plan gratuito de la clave, por modelo: rpm (peticiones por minuto), tpm (tokens
 * por minuto) y rpd (peticiones al día; el día de Google acaba a medianoche de California).
 */
export type GeminiModelKey = 'gemma26' | 'gemma31' | 'lite31' | 'lite35' | 'flash38';
/** primera: transcripción de la imagen; segunda: otra para comparar; pdf: el examen entero desde su PDF; revision: dudosos y Dibujo. */
export type TranscribeStage = 'primera' | 'segunda' | 'pdf' | 'revision';
/**
 * Lo que hace cada modelo: las etapas, y en la revisión dos trabajos. revision: otra transcripción
 * de un dudoso (no de Dibujo) hecha por un modelo que aún no lo ha transcrito, para comparar; final:
 * Dibujo y lo que sigue sin resolver (lo hace el mejor modelo y su transcripción es la que vale);
 * tipos: clasificar por tipo los ya transcritos (solo texto; listas en src/lib/pau-types.ts).
 */
export type WorkStage = TranscribeStage | 'final' | 'tipos';

export type GeminiModel = {
  name: string;
  /** Ids de la API por orden de preferencia: se usa el primero que esté en la lista de modelos de la clave. */
  ids: string[];
  rpm: number;
  tpm: number;
  rpd: number;
  /** Qué etapas hace, por orden de preferencia. */
  stages: WorkStage[];
  /** Ejercicios como mucho por petición (en la del PDF, los de un examen). */
  batch: number;
  /** Peticiones como mucho en cada pasada del cron (una por minuto). */
  perRun: number;
  /** Tokens máximos de la respuesta (en Gemini, con el razonamiento). */
  maxOutput: number;
  /** Razonamiento de los Gemini; Gemma no lo admite. */
  thinking?: 'low';
};

export const GEMINI = {
  models: {
    // Gemma: el grueso, un ejercicio por petición. Su límite es de tokens por minuto (16.000):
    // juntar varios ejercicios no la haría ir más deprisa.
    gemma26: {
      name: 'Gemma 4 26B',
      ids: ['gemma-4-26b-a4b-it', 'gemma-4-26b-it'],
      rpm: 30,
      tpm: 16_000,
      rpd: 14_400,
      // También revisa: Gemma no bloquea por recitación (Flash-Lite sí, con textos de examen que están en internet).
      stages: ['primera', 'revision', 'tipos'],
      batch: 1,
      perRun: 6,
      maxOutput: 2000,
    },
    // Gemma 4 31B también revisa los dudosos (otra transcripción para comparar).
    gemma31: {
      name: 'Gemma 4 31B',
      ids: ['gemma-4-31b-it'],
      rpm: 30,
      tpm: 16_000,
      rpd: 14_400,
      stages: ['primera', 'revision', 'tipos'],
      batch: 1,
      perRun: 6,
      maxOutput: 2000,
    },
    // Flash-Lite: pocas peticiones al día (500), así que varios ejercicios en cada una. También revisan los dudosos.
    lite31: {
      name: 'Gemini 3.1 Flash-Lite',
      ids: ['gemini-3.1-flash-lite', 'gemini-3.1-flash-lite-preview'],
      rpm: 15,
      tpm: 250_000,
      rpd: 500,
      stages: ['pdf', 'segunda', 'revision'],
      batch: 6,
      perRun: 2,
      maxOutput: 24_000,
      thinking: 'low',
    },
    lite35: {
      name: 'Gemini 3.5 Flash-Lite',
      ids: ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite-preview'],
      rpm: 15,
      tpm: 250_000,
      rpd: 500,
      stages: ['segunda', 'pdf', 'revision'],
      batch: 6,
      perRun: 2,
      maxOutput: 24_000,
      thinking: 'low',
    },
    // 3.8 Flash: el mejor, pero solo 20 peticiones al día: Dibujo y lo que los demás no resuelven, 12 por petición.
    // Su límite de tokens por minuto no está en la lista de la clave: se supone el de los Flash.
    flash38: {
      name: 'Gemini 3.8 Flash',
      ids: ['gemini-3.8-flash', 'gemini-3.8-flash-preview'],
      rpm: 5,
      tpm: 250_000,
      rpd: 20,
      stages: ['final'],
      batch: 12,
      perRun: 1,
      maxOutput: 32_000,
      thinking: 'low',
    },
  } satisfies Record<GeminiModelKey, GeminiModel> as Record<GeminiModelKey, GeminiModel>,
  /** Parte de rpm y tpm que se usa: el resto es margen para no tocar el límite. */
  minuteMargin: 0.8,
  /** Parte de rpd que se usa (20 → 18, 500 → 450). */
  dayMargin: 0.9,
  /** Tokens que se calculan por ejercicio (entrada y salida) hasta que haya medidas de cada modelo. */
  tokensPerExercise: 1500,
  /** Lo mismo por examen en PDF (unas 258 por página más la transcripción). */
  tokensPerPdf: 8000,
  /** Por debajo de este parecido (0-1) entre las dos transcripciones, el ejercicio queda dudoso. */
  agreement: 0.8,
  /**
   * Intentos por etapa (los 429 no cuentan: se reintentan cuando el modelo vuelve a tener cupo). En la
   * revisión, otros tantos para los que revisan los dudosos y otros tantos para el último modelo.
   */
  attempts: 3,
  /** Minutos que un ejercicio queda apartado mientras se transcribe; después se puede volver a coger. */
  leaseMinutes: 10,
  /** Imágenes como mucho por ejercicio. */
  maxImages: 4,
  /** Por debajo de estos caracteres (sin las instrucciones del examen), la transcripción queda como dudosa. */
  minChars: 40,
  /** Bytes de imágenes y PDF como mucho en cada pasada (pasarlos a base64 gasta CPU: 10 ms en el plan gratuito). */
  maxBytesPerRun: 1_500_000,
  /**
   * Veces como mucho que una pasada coge trabajo de la cola. En el plan gratuito, cada pasada
   * puede hacer 50 consultas a D1: con las fijas (unas 8), quedan de sobra.
   */
  claimsPerRun: 20,
  /** Peticiones a la API a la vez (el Worker abre 6 conexiones como mucho; las demás esperarían con el reloj en marcha). */
  parallel: 6,
  /** Segundos como mucho por petición. */
  timeoutSeconds: 150,
  /** Cada cuántas horas se vuelve a mirar la lista de modelos de la clave. */
  checkModelsHours: 12,
  /** Segundos de espera tras un 429 o un fallo del servicio que no dice cuánto esperar. */
  waitSeconds: 60,
  /** Clasificar por tipo (solo texto): ejercicios por petición y tokens que se calculan por ejercicio. */
  types: { batch: 10, tokensPerItem: 900 },
};
