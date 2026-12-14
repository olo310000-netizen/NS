import { db,readWorkspace,saveEntry,moveEntry,statusEntry,setProgress,saveBachTrack,savePauScenario,saveTheme } from "../../../lib/planner";
import {bachTracks} from '../../../lib/bach-track';
import {firstYearSubjectIds,subjectIds} from '../../../lib/subjects';
import {GradesError,gradesAction,isGradesAction} from '../../../lib/grades-store';
import * as z from "../../../lib/zod-es.ts";
import {readBody,UserError} from "../../../lib/http.ts";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(userId:string){const u=userId ? {userId} : null;if(!u)return reply({error:"Inicia sesión para cargar tu espacio."},401);try{return reply(await readWorkspace(u.userId));}catch{return reply({error:"No se pudo cargar tu espacio. Tus datos no se han cambiado."},503);}}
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
 if(body.action==="move")return reply(await moveEntry(u.userId,body));
 if(body.action==="status")return reply(await statusEntry(u.userId,body));
 if(body.action==="progress")return reply(await setProgress(u.userId,body));
 if(body.action==="bach_track")return reply(await saveBachTrack(u.userId,body.value));
 if(body.action==="pau_scenario")return reply(await savePauScenario(u.userId,body.value));
 if(body.action==="theme")return reply(await saveTheme(u.userId,body.value));
 if(body.action==="delete"){const id=z.string().min(1).max(180).parse(body.id);
   // La nota de un examen borrado se queda en Notas: solo se desenlaza.
   await db().batch([db().prepare('DELETE FROM entries WHERE user_id=? AND id=?').bind(u.userId,id),db().prepare("UPDATE grade_items SET entry_id='' WHERE user_id=? AND entry_id=?").bind(u.userId,id)]);return reply({deleted:true});}return reply({error:"Acción no admitida"},400);
 }catch(e){return reply({error:e instanceof GradesError||e instanceof UserError?e.message:e instanceof z.ZodError?e.issues[0]?.message:"No se pudo guardar. Comprueba la conexión y vuelve a intentarlo."},400);}}
