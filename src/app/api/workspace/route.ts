import { db,readWorkspace,saveEntry,statusEntry,setProgress,saveBachTrack,savePauScenario } from "../../../lib/planner";
import {bachTracks} from '../../../lib/bach-track';
import {subjectIds} from '../../../lib/subjects';
import { z } from "zod";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(userId:string){const u=userId ? {userId} : null;if(!u)return reply({error:"Inicia sesión para cargar tu espacio."},401);try{return reply(await readWorkspace(u.userId));}catch{return reply({error:"No se pudo cargar tu espacio. Tus datos no se han cambiado."},503);}}
export async function POST(req:Request,userId:string){const u=userId ? {userId} : null;if(!u)return reply({error:"Inicia sesión para guardar."},401);if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Origen no autorizado"},403);try{
 if(Number(req.headers.get("content-length")||0)>30000)return reply({error:"Solicitud demasiado grande"},413);const body:any=await req.json();
 if(body.action==="subject_preferences"){
   const track=z.union([z.enum(bachTracks),z.literal('skipped')]).parse(body.track);
   const ids=z.array(z.enum(subjectIds).refine(id=>id!=='general')).min(1).max(subjectIds.length-1).parse(body.ids);
   const stmt="INSERT INTO settings(user_id,key,value) VALUES (?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value";
   await db().batch([['bach_track',track],['selected_subjects',JSON.stringify([...new Set(ids)])]].map(([key,value])=>db().prepare(stmt).bind(u.userId,key,value)));
   return reply({saved:true});
 }
 if(body.action==="grade"||body.action==="remove_grade"){
 const id=z.string().uuid().parse(body.id),key='grade:'+id;
 if(body.action==='remove_grade')await db().prepare('DELETE FROM settings WHERE user_id=? AND key=?').bind(u.userId,key).run();
 else {const value=z.object({subject:z.enum(subjectIds).refine(s=>s!=='general'),term:z.number().int().min(1).max(3),title:z.string().trim().min(1).max(120),mark:z.number().min(0).max(10),weight:z.number().positive().max(100)}).parse(body.value);
 await db().prepare('INSERT INTO settings(user_id,key,value) VALUES (?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value').bind(u.userId,key,JSON.stringify(value)).run();}
 return reply({saved:true});}
 if(body.action==="save")return reply({id:await saveEntry(u.userId,body.entry)});
 if(body.action==="status")return reply(await statusEntry(u.userId,body));
 if(body.action==="progress")return reply(await setProgress(u.userId,body));
 if(body.action==="bach_track")return reply(await saveBachTrack(u.userId,body.value));
 if(body.action==="pau_scenario")return reply(await savePauScenario(u.userId,body.value));
 if(body.action==="delete"){const id=z.string().min(1).max(180).parse(body.id);await db().prepare('DELETE FROM entries WHERE user_id=? AND id=?').bind(u.userId,id).run();return reply({deleted:true});}return reply({error:"Acción no admitida"},400);
 }catch(e){return reply({error:e instanceof z.ZodError?e.issues[0]?.message:"No se pudo guardar. Comprueba la conexión y vuelve a intentarlo."},400);}}
