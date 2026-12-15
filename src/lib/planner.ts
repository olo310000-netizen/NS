import * as z from "./zod-es.ts";
import { env } from "cloudflare:workers";
import { bachTracks } from "./bach-track";
import { scenarioSchema } from "./pau-scenario";
import { themes } from "./theme";
import {agendaSubjectIds,subjectIds} from './subjects';
import {readGrades} from './grades-store';
import {UserError} from './http';
import {activityDay,activityStatement,entryDoneActivity} from './streak';
export {subjectIds};
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s,"Fecha inválida");
const time=z.string().regex(/^(|([01]\d|2[0-3]):[0-5]\d)$/);
export const entrySchema=z.object({id:z.string().min(1).max(180).optional(),title:z.string().trim().min(1).max(180),subject:z.enum(agendaSubjectIds).default("general"),date:day,start:time.default(""),end:time.default(""),endDate:z.union([day,z.literal("")]).default(""),notes:z.string().max(4000).default(""),kind:z.enum(["study","exam","task","personal"]).default("study")})
 .refine(e=>(!e.start&&!e.end)||(!!e.start&&!!e.end&&e.end>e.start),"Indica inicio y final; el final debe ser posterior.").refine(e=>!e.endDate||e.endDate>=e.date,"La fecha final no puede ser anterior.");
export type EntryInput=z.infer<typeof entrySchema>;
export type Entry=EntryInput&{id:string;status:string;source:string;externalId?:string;updatedAt?:string};
export function db(){if(!env.DB)throw new Error("Almacenamiento no disponible. Inténtalo de nuevo.");return env.DB;}
export async function readWorkspace(userId:string){const [tasks,records,config,grades]=await Promise.all([
 db().prepare('SELECT id,title,subject,date,start,end,end_date AS endDate,notes,kind,status,source,external_id AS externalId,updated_at AS updatedAt FROM entries WHERE user_id=? ORDER BY date,start').bind(userId).all(),
 db().prepare('SELECT id,status FROM progress WHERE user_id=?').bind(userId).all(),
 // Las filas antiguas "grade:*" se quedan en settings, pero la app ya no las lee.
 db().prepare("SELECT key,value FROM settings WHERE user_id=? AND key NOT LIKE 'grade:%'").bind(userId).all(),
 // Si fallan las notas, el resto del espacio se carga igual y Notas muestra un aviso.
 readGrades(db(),userId).catch(e=>{console.error('Notas: no se pudieron leer',e);return null;})]);
 return {entries:tasks.results,progress:Object.fromEntries(records.results.map(r=>[r.id,r.status])),settings:Object.fromEntries(config.results.map(r=>[r.key,r.value])),grades};}
export function entryStatement(userId:string,e:EntryInput,id:string,source="web",externalId=""){return db().prepare(`INSERT INTO entries (user_id,id,title,subject,date,start,end,end_date,notes,kind,status,source,external_id,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'pending',?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET title=excluded.title,subject=excluded.subject,date=excluded.date,start=excluded.start,end=excluded.end,end_date=excluded.end_date,notes=excluded.notes,kind=excluded.kind,source=excluded.source,external_id=excluded.external_id,updated_at=excluded.updated_at WHERE entries.source!='google'`).bind(userId,id,e.title,e.subject,e.date,e.start,e.end,e.endDate,e.notes,e.kind,source,externalId,new Date().toISOString());}
// Los eventos importados de Google Calendar no se cambian desde la app.
export const GOOGLE_READ_ONLY="Este evento viene de tu Google Calendar: cámbialo allí.";
export async function saveEntry(userId:string,input:unknown){const e=entrySchema.parse(input);const id=e.id||crypto.randomUUID();const r=await entryStatement(userId,e,id).run();if(!r.meta.changes)throw new UserError(GOOGLE_READ_ONLY);return id;}
export async function savePlan(userId:string,input:unknown){const plan=z.object({planId:z.string().regex(/^[\w-]{1,80}$/),entries:z.array(entrySchema).min(1).max(100)}).parse(input);await db().batch(plan.entries.map((e,i)=>entryStatement(userId,e,e.id||`plan-${plan.planId}-${i}`,"chatgpt")));return {saved:plan.entries.length,planId:plan.planId};}
// Arrastrar a otro día: solo cambian las fechas. Los eventos importados de Google no se mueven.
export const moveSchema=z.object({id:z.string().min(1).max(180),date:day,endDate:z.union([day,z.literal("")]).default("")}).refine(m=>!m.endDate||m.endDate>=m.date,{message:"El último día no puede ser antes que el primero."});
export async function moveEntry(userId:string,input:unknown){const m=moveSchema.parse(input);const r=await db().prepare("UPDATE entries SET date=?,end_date=?,updated_at=? WHERE user_id=? AND id=? AND source!='google'").bind(m.date,m.endDate,new Date().toISOString(),userId,m.id).run();if(!r.meta.changes)throw new UserError("No se ha podido mover: ese bloque ya no está o no se puede cambiar.");return m;}
// Completar una tarea o marcar un ejercicio como hecho hace que hoy cuente para la racha (src/lib/streak.ts).
export async function statusEntry(userId:string,input:unknown){const a=z.object({id:z.string().max(180),status:z.enum(["pending","done"])}).parse(input);const now=new Date();const statements=[db().prepare("UPDATE entries SET status=?,updated_at=? WHERE user_id=? AND id=? AND source!='google'").bind(a.status,now.toISOString(),userId,a.id)];if(a.status==="done")statements.push(entryDoneActivity(db(),userId,a.id,activityDay(now.getTime()),now));const [r]=await db().batch(statements);if(!r.meta.changes)throw new UserError("No se encontró la tarea.");return a;}
export async function setProgress(userId:string,input:unknown){const a=z.object({id:z.string().min(1).max(200),status:z.enum(["pending","done","review","saved"])}).parse(input);const now=new Date();const statements=[db().prepare('INSERT INTO progress (user_id,id,status,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at').bind(userId,a.id,a.status,now.toISOString())];if(a.status==="done")statements.push(activityStatement(db(),userId,activityDay(now.getTime()),now));await db().batch(statements);return a;}
export async function saveBachTrack(userId:string,input:unknown){
 const value=z.union([z.enum(bachTracks),z.literal("skipped")]).parse(input);
 await db().prepare("INSERT INTO settings (user_id,key,value) VALUES (?,'bach_track',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value").bind(userId,value).run();
 return {bachTrack:value};
}
export async function saveTheme(userId:string,input:unknown){
 const value=z.enum(themes).parse(input);
 await db().prepare("INSERT INTO settings (user_id,key,value) VALUES (?,'theme',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value").bind(userId,value).run();
 return {theme:value};
}
export async function savePauScenario(userId:string,input:unknown){
 const value=JSON.stringify(scenarioSchema.parse(input));
 await db().prepare("INSERT INTO settings (user_id,key,value) VALUES (?,'pau_scenario',?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value").bind(userId,value).run();
 return {saved:true};
}
