CREATE TABLE IF NOT EXISTS `entries` (
	`id` text NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`subject` text NOT NULL,
	`date` text NOT NULL,
	`start` text DEFAULT '' NOT NULL,
	`end` text DEFAULT '' NOT NULL,
	`end_date` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'study' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`source` text DEFAULT 'web' NOT NULL,
	`external_id` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `progress` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`status` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `settings` (
	`user_id` text NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	PRIMARY KEY(`user_id`, `key`)
);
CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
-- Notas: cada nota o recuperación es una fila. kind: nota, recuperacion_trimestre o
-- recuperacion_final (esta con term = 0). entry_id enlaza la nota con un examen de la
-- Agenda (id de entries); vacío si no está enlazada. Al borrar el examen, la nota se
-- queda y solo se vacía entry_id.
CREATE TABLE IF NOT EXISTS grade_items (
	user_id TEXT NOT NULL,
	id TEXT NOT NULL,
	subject TEXT NOT NULL,
	kind TEXT DEFAULT 'nota' NOT NULL,
	term INTEGER NOT NULL,
	category TEXT DEFAULT '' NOT NULL,
	title TEXT NOT NULL,
	date TEXT NOT NULL,
	mark REAL NOT NULL,
	weight REAL DEFAULT 1 NOT NULL,
	entry_id TEXT DEFAULT '' NOT NULL,
	updated_at TEXT NOT NULL,
	PRIMARY KEY(user_id, id)
);
-- Notas: configuración de cada asignatura (categorías, modo, recuperaciones,
-- objetivos) en JSON validado con zod. Las asignaturas propias (id "propia-<uuid>")
-- existen porque tienen fila aquí.
CREATE TABLE IF NOT EXISTS subject_grading (
	user_id TEXT NOT NULL,
	subject TEXT NOT NULL,
	config TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	PRIMARY KEY(user_id, subject)
);
-- Migraciones que no se pueden repetir (ALTER…): el Worker apunta aquí las que ya ha
-- aplicado. Ver src/lib/migrations.ts. Este archivo solo puede tener CREATE … IF NOT EXISTS.
CREATE TABLE IF NOT EXISTS migrations (
	id TEXT PRIMARY KEY,
	applied_at TEXT NOT NULL
);
-- IA: uso por día (UTC, como el contador de neuronas de Workers AI). Una fila por alumno
-- y día; la fila con user_id '*' es el total del día. neurons es una estimación.
-- La migración 2026-12-ia-fotos añade photos (fotos del día, con su propio cupo).
CREATE TABLE IF NOT EXISTS ai_usage (
	user_id TEXT NOT NULL,
	day TEXT NOT NULL,
	messages INTEGER DEFAULT 0 NOT NULL,
	neurons REAL DEFAULT 0 NOT NULL,
	PRIMARY KEY(user_id, day)
);
-- IA: conversaciones del apartado Pregunta y sus mensajes (role: user o assistant).
-- La migración 2026-12-ia-tarjetas (src/lib/migrations.ts) añade ai_conversations.exercise
-- (tarjeta del ejercicio, en JSON) y ai_messages.cards (tarjetas de la respuesta, en JSON).
CREATE TABLE IF NOT EXISTS ai_conversations (
	user_id TEXT NOT NULL,
	id TEXT NOT NULL,
	title TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	PRIMARY KEY(user_id, id)
);
CREATE TABLE IF NOT EXISTS ai_messages (
	user_id TEXT NOT NULL,
	conversation_id TEXT NOT NULL,
	seq INTEGER NOT NULL,
	role TEXT NOT NULL,
	content TEXT NOT NULL,
	created_at TEXT NOT NULL,
	PRIMARY KEY(user_id, conversation_id, seq)
);
-- Calendario: enlace iCal personal y secreto de cada alumno (/ical/<token>.ics) con sus
-- exámenes y tareas. Al regenerarlo cambia el token y el anterior deja de funcionar.
CREATE TABLE IF NOT EXISTS calendar_feeds (
	user_id TEXT PRIMARY KEY,
	token TEXT NOT NULL,
	created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS calendar_feeds_token ON calendar_feeds(token);
-- Calendario: «Dirección secreta en formato iCal» del Google Calendar del alumno, cifrada
-- (AES-GCM; clave en el secreto CALENDAR_KEY). El cron la revisa cada 30 minutos e importa
-- los eventos a entries (source 'google', external_id = UID). status: ok o error.
CREATE TABLE IF NOT EXISTS calendar_imports (
	user_id TEXT PRIMARY KEY,
	url TEXT NOT NULL,
	status TEXT DEFAULT 'ok' NOT NULL,
	error TEXT DEFAULT '' NOT NULL,
	events INTEGER DEFAULT 0 NOT NULL,
	synced_at TEXT DEFAULT '' NOT NULL,
	created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS entries_source ON entries(user_id, source);
-- Notificaciones Web Push: una fila por navegador o dispositivo en el que el alumno las ha
-- activado (endpoint y claves de la suscripción). Se borran si el servicio dice que caducó.
CREATE TABLE IF NOT EXISTS push_subscriptions (
	endpoint TEXT PRIMARY KEY,
	user_id TEXT NOT NULL,
	p256dh TEXT NOT NULL,
	auth TEXT NOT NULL,
	created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions(user_id);
-- Notificaciones ya enviadas (para no repetir): kind exam, tasks, weekly o streak; ref es el día al
-- que se refiere. Se borran a las dos semanas. Lo que elige el alumno va en settings (notifications).
CREATE TABLE IF NOT EXISTS push_sent (
	user_id TEXT NOT NULL,
	kind TEXT NOT NULL,
	ref TEXT NOT NULL,
	sent_at TEXT NOT NULL,
	PRIMARY KEY(user_id, kind, ref)
);
-- Modo concentración: cada bloque de estudio completado (src/lib/focus-store.ts). day es el
-- día en hora de Madrid en que acabó; minutes, los minutos de estudio (sin pausas ni descanso).
CREATE TABLE IF NOT EXISTS focus_sessions (
	user_id TEXT NOT NULL,
	id TEXT NOT NULL,
	subject TEXT NOT NULL,
	minutes INTEGER NOT NULL,
	started_at TEXT NOT NULL,
	ended_at TEXT NOT NULL,
	day TEXT NOT NULL,
	created_at TEXT NOT NULL,
	PRIMARY KEY(user_id, id)
);
CREATE INDEX IF NOT EXISTS focus_sessions_day ON focus_sessions(user_id, day);
-- Racha: días (hora de Madrid) en que el alumno ha hecho algo que cuenta: una sesión de
-- concentración completa, marcar un ejercicio como hecho o completar una tarea (src/lib/streak.ts).
CREATE TABLE IF NOT EXISTS activity_days (
	user_id TEXT NOT NULL,
	day TEXT NOT NULL,
	first_at TEXT NOT NULL,
	PRIMARY KEY(user_id, day)
);
-- Transcripción de los ejercicios de la Biblioteca con la API de Gemini (src/lib/ai/transcribe-store.ts).
-- No son datos de alumnos. Una fila por ejercicio. status: pendiente, hecho, dudoso o error (de la
-- mejor transcripción que hay; en_curso solo en filas antiguas); queue, el orden (asignatura y
-- Biblioteca); images, las rutas en JSON; night, el día del último intento; note, por qué es
-- dudosa o el error. La migración 2026-12-transcripcion-gemini añade: stage (lo que falta:
-- primera, segunda, pdf, revision o fin), exam, pdf y label (asignaturas que van por el PDF del
-- examen), lease (apartada hasta esa hora mientras se transcribe), text y model (primera
-- transcripción), text2 y model2 (segunda, para comparar), agreement (parecido entre las dos,
-- 0-1), review y review_model (la de 3.8 Flash para lo dudoso y Dibujo) y tokens (gastados).
CREATE TABLE IF NOT EXISTS exercise_transcriptions (
	exercise_id TEXT PRIMARY KEY,
	subject TEXT NOT NULL,
	queue INTEGER NOT NULL,
	images TEXT NOT NULL,
	status TEXT NOT NULL,
	text TEXT,
	model TEXT,
	neurons REAL DEFAULT 0 NOT NULL,
	attempts INTEGER DEFAULT 0 NOT NULL,
	night TEXT,
	note TEXT,
	updated_at TEXT
);
CREATE INDEX IF NOT EXISTS exercise_transcriptions_queue ON exercise_transcriptions(status, queue);
-- Asignaturas ya en la cola: exercises es el número de ejercicios de index.json al prepararla.
CREATE TABLE IF NOT EXISTS transcription_subjects (
	subject TEXT PRIMARY KEY,
	exercises INTEGER NOT NULL,
	candidates INTEGER NOT NULL,
	prepared_at TEXT NOT NULL
);
-- Cupos de la API de Gemini por modelo (clave de GEMINI.models): period 'd:AAAA-MM-DD' (día de
-- Google, el de California) o 'm:AAAA-MM-DDTHH:MM' (minuto en UTC; se borran a los 10 minutos).
CREATE TABLE IF NOT EXISTS gemini_quota (
	model TEXT NOT NULL,
	period TEXT NOT NULL,
	requests INTEGER DEFAULT 0 NOT NULL,
	tokens INTEGER DEFAULT 0 NOT NULL,
	PRIMARY KEY(period, model)
);
-- Modelos de Gemini: model, el id de la API que se usa (comprobado con la lista de modelos de la
-- clave; null si no está); blocked_until, hasta cuándo espera tras un 429; tokens_per_item, tokens
-- medidos por ejercicio; items y requests, lo hecho desde siempre.
CREATE TABLE IF NOT EXISTS gemini_models (
	key TEXT PRIMARY KEY,
	model TEXT,
	checked_at TEXT,
	blocked_until TEXT,
	last_error TEXT,
	last_ok TEXT,
	tokens_per_item REAL,
	items INTEGER DEFAULT 0 NOT NULL,
	requests INTEGER DEFAULT 0 NOT NULL
);
-- Ajustes de toda la app que se cambian desde /admin sin tocar código (no son de ningún
-- alumno). ai_limits: límites de la IA (JSON; ver src/lib/ai/limits.ts).
CREATE TABLE IF NOT EXISTS app_settings (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
-- Plantillas de clase de Notas (src/lib/class-templates.ts): las crea el administrador en
-- /admin con un código (2BA…). Solo configuración (categorías, criterios y pruebas), nunca
-- notas: no son datos de ningún alumno. version sube cuando cambian los datos.
CREATE TABLE IF NOT EXISTS class_templates (
	code TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	data TEXT NOT NULL,
	version INTEGER DEFAULT 1 NOT NULL,
	updated_at TEXT NOT NULL
);
-- Cuentas (src/lib/accounts.ts). id es el que usan todas las tablas (user_id): en las de
-- Google, el «sub» de Google de siempre; en las de correo y contraseña, «u-…». email en
-- minúsculas. method: google, password o google,password. password: PBKDF2
-- (pbkdf2-sha256$iteraciones$sal$resumen), vacío si solo entra con Google.
CREATE TABLE IF NOT EXISTS users (
	id TEXT PRIMARY KEY,
	email TEXT NOT NULL,
	name TEXT DEFAULT '' NOT NULL,
	method TEXT NOT NULL,
	google_sub TEXT,
	password TEXT DEFAULT '' NOT NULL,
	email_verified INTEGER DEFAULT 0 NOT NULL,
	disabled INTEGER DEFAULT 0 NOT NULL,
	created_at TEXT NOT NULL,
	last_seen TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email);
CREATE UNIQUE INDEX IF NOT EXISTS users_google ON users(google_sub);
CREATE INDEX IF NOT EXISTS users_created ON users(created_at);
-- Enlaces de un solo uso (verificar el correo y restablecer la contraseña). Solo se guarda
-- el resumen SHA-256 del enlace. purpose: verify o reset. expires en milisegundos.
CREATE TABLE IF NOT EXISTS auth_tokens (
	digest TEXT PRIMARY KEY,
	user_id TEXT NOT NULL,
	purpose TEXT NOT NULL,
	expires INTEGER NOT NULL
);
-- Intentos fallidos de entrar y altas, por correo y por IP (límite de intentos). No son de
-- ningún alumno: la clave es «correo:…», «ip:…» o «registro:…».
CREATE TABLE IF NOT EXISTS auth_attempts (
	key TEXT PRIMARY KEY,
	count INTEGER NOT NULL,
	window_start INTEGER NOT NULL
);
-- Plan de estudio: cada plan (objetivo, asignatura, temas, fecha del examen y tiempo al día).
-- Sus sesiones son filas de entries con id «estudio-<id del plan>-<n>».
CREATE TABLE IF NOT EXISTS study_plans (
	user_id TEXT NOT NULL,
	id TEXT NOT NULL,
	goal TEXT NOT NULL,
	subject TEXT NOT NULL,
	topics TEXT DEFAULT '[]' NOT NULL,
	exam_date TEXT NOT NULL,
	minutes_per_day INTEGER NOT NULL,
	start TEXT DEFAULT '17:00' NOT NULL,
	rest_days TEXT DEFAULT '[]' NOT NULL,
	created_at TEXT NOT NULL,
	PRIMARY KEY (user_id, id)
);
-- Simulacros: ejercicios (reales: id de la Biblioteca; generados: el texto, con su solución),
-- respuestas, corrección de cada ejercicio (JSON por posición) y nota sobre 10 al terminar.
-- origin: real o ia. status: abierto o corregido.
CREATE TABLE IF NOT EXISTS simulacros (
	user_id TEXT NOT NULL,
	id TEXT NOT NULL,
	plan_id TEXT DEFAULT '' NOT NULL,
	subject TEXT NOT NULL,
	topics TEXT DEFAULT '[]' NOT NULL,
	origin TEXT NOT NULL,
	level INTEGER,
	minutes INTEGER NOT NULL,
	exercises TEXT NOT NULL,
	results TEXT DEFAULT '{}' NOT NULL,
	status TEXT DEFAULT 'abierto' NOT NULL,
	score REAL,
	seconds INTEGER,
	created_at TEXT NOT NULL,
	finished_at TEXT,
	PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS simulacros_created ON simulacros(user_id, created_at);
