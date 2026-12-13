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
