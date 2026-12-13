import { getChatGPTUser } from "../chatgpt-auth";
import { readWorkspace,savePlan,statusEntry } from "../../lib/planner";
import { z } from "zod";
export const dynamic="force-dynamic";
const tools=[
 {name:"read_planning",description:"Lee la agenda privada NORTE. No implica acceso directo a Google Calendar.",inputSchema:{type:"object",properties:{},additionalProperties:false}},
 {name:"save_planning",description:"Guarda tareas en NORTE solo si el usuario pide guardar el planning. NO escribe en Google Calendar. Reutiliza planId e ids en reintentos para evitar duplicados. Horas Europe/Madrid. No borra otros planes.",inputSchema:{type:"object",required:["planId","entries"],properties:{planId:{type:"string",pattern:"^[\\w-]{1,80}$"},entries:{type:"array",minItems:1,maxItems:100,items:{type:"object",required:["title","date"],properties:{id:{type:"string"},title:{type:"string"},date:{type:"string",description:"YYYY-MM-DD"},start:{type:"string",description:"HH:mm o vacío"},end:{type:"string"},endDate:{type:"string",description:"Último día incluido si ocupa varios días"},subject:{type:"string",enum:["general","matematicas","fisica","tecnologia","ingles","filosofia","historia","lengua"]},kind:{type:"string",enum:["study","exam","task","personal"]},notes:{type:"string"}},additionalProperties:false}}},additionalProperties:false}},
 {name:"mark_task",description:"Marca una tarea NORTE como hecha o pendiente a petición del usuario.",inputSchema:{type:"object",required:["id","status"],properties:{id:{type:"string"},status:{type:"string",enum:["pending","done"]}},additionalProperties:false}},
];
export async function POST(req:Request){let body:any;try{body=await req.json();}catch{return Response.json({error:"Invalid JSON"},{status:400});}const id=body.id??null;const ok=(result:unknown)=>Response.json({jsonrpc:"2.0",id,result});
 if(body.method==="server/discover")return ok({supportedVersions:["2026-07-28"],capabilities:{tools:{}}});
 if(body.method==="initialize")return ok({protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"NORTE · Pelao Bachi",version:"1.0.0"}});
 if(body.method==="notifications/initialized")return new Response(null,{status:202});
 if(body.method==="tools/list")return ok({tools});
 if(body.method!=="tools/call")return Response.json({jsonrpc:"2.0",id,error:{code:-32601,message:"Method not found"}});
 const u=await getChatGPTUser();if(!u)return ok({isError:true,content:[{type:"text",text:"Acceso privado: falta identidad del usuario."}]});
 try{const name=body.params?.name,args=body.params?.arguments??{};let result;if(name==="read_planning")result=await readWorkspace(u.userId);else if(name==="save_planning")result=await savePlan(u.userId,args);else if(name==="mark_task")result=await statusEntry(u.userId,args);else throw new Error("Herramienta no disponible.");return ok({content:[{type:"text",text:JSON.stringify(result)}],structuredContent:result});
 }catch(e){return ok({isError:true,content:[{type:"text",text:e instanceof z.ZodError?e.issues.map(x=>x.message).join("; "):e instanceof Error?e.message:"No se pudo completar."}]});}}
