import { db,readWorkspace,saveEntry,moveEntry,statusEntry,setProgress,saveBachTrack,savePauScenario,saveTheme } from "../../../lib/planner";
import {bachTracks} from '../../../lib/bach-track';
import {firstYearSubjectIds,subjectIds} from '../../../lib/subjects';
import {GradesError,gradesAction,isGradesAction} from '../../../lib/grades-store';
import * as z from "../../../lib/zod-es.ts";
import {readBody,UserError} from "../../../lib/http.ts";
import {env} from "cloudflare:workers";
import {calendarFetcher,calendarStatus,connectGoogle,disconnectGoogle,ensureFeed,manualSync} from "../../../lib/calendar.ts";
import {VAPID_SECRETS,pushFetcher,pushStatus,saveNotificationSettings,subscribePush,unsubscribePush,vapidFromEnv} from "../../../lib/notifications.ts";
import {missingSecrets} from "../../../lib/secrets.ts";
import {DELETE_WORD,deleteUserData} from "../../../lib/my-data.ts";
import {focusWeek,saveFocusSession,saveFocusSettings} from "../../../lib/focus-store.ts";
import {readStreak} from "../../../lib/streak.ts";
// Clave para cifrar la dirección de Google Calendar (secreto CALENDAR_KEY); sin ella no se puede importar.
const calendarKey=()=>((env as {CALENDAR_KEY?:string}).CALENDAR_KEY??"").trim();
const download=(input:string,init?:RequestInit)=>calendarFetcher((env as {CALENDAR_DEV_ORIGIN?:string}).CALENDAR_DEV_ORIGIN)(input,init);
// Notificaciones: claves VAPID (secretos); sin ellas no se ofrecen.
const vapid=()=>vapidFromEnv(env as {VAPID_PUBLIC_KEY?:string;VAPID_PRIVATE_KEY?:string;VAPID_SUBJECT?:string});
const push=(url:string,init?:RequestInit)=>pushFetcher((env as {PUSH_DEV_ORIGIN?:string}).PUSH_DEV_ORIGIN)(url,init);
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(userId:string){const u=userId ? {userId} : null;if(!u)return reply({error:"Inicia sesión para cargar tu espacio."},401);try{const now=new Date();const [workspace,calendar,notifications,week,streak]=await Promise.all([readWorkspace(u.userId),calendarStatus(db(),u.userId,!!calendarKey()),pushStatus(db(),u.userId,vapid(),missingSecrets(env as unknown as Record<string,unknown>,VAPID_SECRETS)),focusWeek(db(),u.userId,now),readStreak(db(),u.userId,now)]);return reply({...workspace,calendar,notifications,focus:{week},streak});}catch{return reply({error:"No se pudo cargar tu espacio. Tus datos no se han cambiado."},503);}}
export async function POST(req:Request,userId:string){const u=userId ? {userId} : null;if(!u)return reply({error:"Inicia sesión para guardar."},401);if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Origen no autorizado"},403);try{
 // Tope de 30 KB aunque la petición no diga su tamaño (Content-Length).
 const raw=await readBody(req,30000);if(raw===null)return reply({error:"Demasiados datos de una vez."},413);let body:any;try{body=JSON.parse(raw);}catch{return reply({error:"Los datos no son válidos. Recarga la página y vuelve a intentarlo."},400);}
 if(body.action==="subject_preferences"){
   const track=z.union([z.enum(bachTracks),z.literal('skipped')]).parse(body.track);
   const ids=z.array(z.enum(subjectIds).refine(id=>id!=='general'),{error:'Elige al menos una asignatura de 2.º.'}).min(1,'Elige al menos una asignatura de 2.º.').max(subjectIds.length-1).parse(body.ids);
   // Curso y asignaturas de 1.º: opcionales (las versiones de antes no los mandan).
   const firstIds=z.array(z.enum(firstYearSubjectIds)).max(firstYearSubjectIds.length).optional().parse(body.firstIds);
   const course=z.enum(['1','2']).optional().parse(body.course);
   const stmt="INSERT INTO settings(user_id,key,value) VALUES (?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value";
   const rows:[string,string][]=[['bach_track',track],['selected_subjects',JSON.stringify([...new Set(ids)])]];
   if(firstIds)rows.push(['first_year_subjects',JSON.stringify([...new Set(firstIds)])]);
   if(course)rows.push(['course',course]);
   await db().batch(rows.map(([key,value])=>db().prepare(stmt).bind(u.userId,key,value)));
   return reply({saved:true});
 }
 if(isGradesAction(body.action))return reply(await gradesAction(db(),u.userId,body));
 if(body.action==="save")return reply({id:await saveEntry(u.userId,body.entry)});
 // Calendario: enlace iCal personal e importación de Google Calendar (src/lib/calendar.ts).
 if(body.action==="calendar_feed")return reply({token:await ensureFeed(db(),u.userId,new Date(),body.regenerate===true)});
 if(body.action==="calendar_connect")return reply(await connectGoogle(db(),u.userId,z.string().max(1000).parse(body.url),calendarKey(),download,new Date()));
 if(body.action==="calendar_sync")return reply(await manualSync(db(),u.userId,calendarKey(),download,new Date(),undefined,body.force===true));
 if(body.action==="calendar_disconnect"){await disconnectGoogle(db(),u.userId);return reply(await calendarStatus(db(),u.userId,!!calendarKey()));}
 // Notificaciones: activar o desactivar en un dispositivo y qué recibir (src/lib/notifications.ts).
 if(body.action==="push_subscribe"){if(typeof body.replaces==="string")await unsubscribePush(db(),u.userId,body.replaces);return reply(await subscribePush(db(),u.userId,body.subscription,new Date(),vapid(),push));}
 if(body.action==="push_unsubscribe")return reply(await unsubscribePush(db(),u.userId,body.endpoint));
 if(body.action==="notifications")return reply(await saveNotificationSettings(db(),u.userId,body.value));
 // Modo concentración: bloque de estudio completado y duraciones (src/lib/focus-store.ts).
 if(body.action==="focus_session"){const now=new Date();const saved=await saveFocusSession(db(),u.userId,body.session,now);const [week,streak]=await Promise.all([focusWeek(db(),u.userId,now),readStreak(db(),u.userId,now)]);return reply({...saved,week,streak});}
 if(body.action==="focus_settings")return reply(await saveFocusSettings(db(),u.userId,body.value));
 // Mis datos → Borrar: todo lo del alumno de todas las tablas, también sus sesiones (src/lib/my-data.ts).
 if(body.action==="delete_my_data"){if(body.confirm!==DELETE_WORD)throw new UserError(`Escribe ${DELETE_WORD} para confirmar.`);return reply(await deleteUserData(db(),u.userId));}
 if(body.action==="move")return reply(await moveEntry(u.userId,body));
 if(body.action==="status")return reply(await statusEntry(u.userId,body));
 if(body.action==="progress")return reply(await setProgress(u.userId,body));
 if(body.action==="bach_track")return reply(await saveBachTrack(u.userId,body.value));
 if(body.action==="pau_scenario")return reply(await savePauScenario(u.userId,body.value));
 if(body.action==="theme")return reply(await saveTheme(u.userId,body.value));
 if(body.action==="delete"){const id=z.string().min(1).max(180).parse(body.id);
   // La nota de un examen borrado se queda en Notas: solo se desenlaza.
   const r=await db().batch([db().prepare("DELETE FROM entries WHERE user_id=? AND id=? AND source!='google'").bind(u.userId,id),db().prepare("UPDATE grade_items SET entry_id='' WHERE user_id=? AND entry_id=?").bind(u.userId,id)]);if(!r[0].meta.changes)throw new UserError("No se ha podido eliminar: ese bloque ya no está o viene de Google Calendar.");return reply({deleted:true});}return reply({error:"Acción no admitida"},400);
 }catch(e){return reply({error:e instanceof GradesError||e instanceof UserError?e.message:e instanceof z.ZodError?e.issues[0]?.message:"No se pudo guardar. Comprueba la conexión y vuelve a intentarlo."},400);}}
