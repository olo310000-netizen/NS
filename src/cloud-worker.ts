import {GET,POST} from './app/api/workspace/route';
import schema from '../schema.sql';
import {ensureSchema} from './lib/migrations';
import {chooseProvider,handleAi} from './lib/ai/api';
import {handlePlan} from './lib/study-api';
import {calendarFetcher,feedFor,syncDueCalendars} from './lib/calendar';
import {pushFetcher,sendDueNotifications,vapidFromEnv} from './lib/notifications';
import {exportUserData} from './lib/my-data';
import {TRANSCRIBE_CRON} from './lib/ai/transcribe';
import {handleTranscriptions,runTranscription} from './lib/ai/transcribe-store';
import {handleTranscripts} from './lib/transcripts';
import {missingSecrets,missingText} from './lib/secrets';
import {AuthError,createSession,googleSignIn,sessionAccount,touchUser} from './lib/accounts';
import {handleAccount,handleAuth,handleVerify,sessionCookie} from './lib/account-api';
import {handleAdmin} from './lib/admin';
import {mailSender} from './lib/mail';
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
async function hash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('')}
// Páginas de la app que se pueden abrir sin sesión (las pinta el mismo client.js según la ruta).
const PUBLIC_PAGES=new Set(['/entrar','/restablecer','/privacidad']);
function cookie(req:Request,key:string){return (req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(key+'='))?.slice(key.length+1)||''}
function redirect(url:string,cookies:string[]=[]){const h=new Headers({'Location':url,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:302,headers:h})}
const settings='; Secure; HttpOnly; SameSite=Lax; Path=/';
const login='__Host-norte-login',session='__Host-norte-session';
// Cron (wrangler.json, cada 30 minutos): importa los Google Calendar que toca y manda las
// notificaciones. Cada parte va por separado para que, si una falla, la otra siga.
async function cron(env:any,now:Date){
 await ensureSchema(env.DB,schema);
 try{const calendars=await syncDueCalendars(env.DB,(env.CALENDAR_KEY||'').trim(),calendarFetcher(env.CALENDAR_DEV_ORIGIN),now);console.log('cron calendarios',JSON.stringify(calendars))}catch(e){console.error('cron calendarios',e)}
 try{const sent=await sendDueNotifications(env.DB,vapidFromEnv(env),pushFetcher(env.PUSH_DEV_ORIGIN),now);console.log('cron notificaciones',JSON.stringify(sent))}catch(e){console.error('cron notificaciones',e)}
}
// Cron de cada minuto (TRANSCRIBE_CRON), a cualquier hora: transcripción de los ejercicios con la
// API de Gemini (secreto GEMINI_API_KEY), hasta acabar. Ver src/lib/ai/transcribe-store.ts.
// GEMINI_DEV_ORIGIN (solo en local): las peticiones a la API van a ese origen (una API de prueba).
async function transcribe(env:any,now:Date){
 await ensureSchema(env.DB,schema);
 try{const result=await runTranscription({db:env.DB,assets:file=>env.ASSETS.fetch(new Request(new URL(file,'https://assets.local'))),now,apiKey:(env.GEMINI_API_KEY||'').trim(),fetch:(u,i)=>fetch(u,i),origin:env.GEMINI_DEV_ORIGIN||undefined});console.log('cron transcripción',JSON.stringify(result))}catch(e){console.error('cron transcripción',e)}
}
export default {async scheduled(controller:ScheduledController,env:any,ctx:ExecutionContext){const now=new Date(controller.scheduledTime);ctx.waitUntil(controller.cron===TRANSCRIBE_CRON?transcribe(env,now):cron(env,now))},
async fetch(req:Request,env:any,ctx:ExecutionContext){
 const url=new URL(req.url),path=url.pathname,callback=url.origin+'/auth/callback';
 if(path==='/auth/start'){
  const missing=missingSecrets(env,['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET']);if(missing.length)return new Response('Norte Student está instalado, pero falta configurar el acceso con Google. '+missingText(missing),{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  const state=token(),u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'openid email profile',state}).toString();
  return redirect(u.href,[login+'='+state+settings+'; Max-Age=600'])
 }
 // Workers Builds no ejecuta schema.sql: antes de usar D1 por primera vez, el Worker crea lo que falte.
 try{await ensureSchema(env.DB,schema)}catch(e){console.error('No se pudo aplicar el esquema',e);const text='No se pudo conectar con la base de datos. Inténtalo en un momento.';return path.startsWith('/api/')?Response.json({error:text},{status:503,headers:{'Cache-Control':'no-store'}}):new Response(text,{status:503})}
 // Transcripción de ejercicios: progreso y descarga, con el secreto TRANSCRIBE_TOKEN (sin sesión). Ver src/lib/ai/transcribe-store.ts.
 if(path==='/api/transcripciones')return handleTranscriptions(req,env.DB,env.TRANSCRIBE_TOKEN,new Date());
 // Enlace iCal personal y secreto (sin sesión: el token es la llave). Ver src/lib/calendar.ts.
 if(path.startsWith('/ical/')){
  const token=/^\/ical\/([A-Za-z0-9_-]{43})\.ics$/.exec(path)?.[1];
  const ics=token&&req.method==='GET'?await feedFor(env.DB,token,new Date()):null;
  if(!ics)return new Response('No existe ese calendario.',{status:404,headers:{'Cache-Control':'no-store'}});
  return new Response(ics,{headers:{'Content-Type':'text/calendar; charset=utf-8','Cache-Control':'private, max-age=300','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer'}})
 }
 if(path==='/auth/callback'){
  const state=cookie(req,login);if(!state||url.searchParams.get('state')!==state||!url.searchParams.get('code'))return new Response('Acceso cancelado. Vuelve al inicio.',{status:403});
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,code:url.searchParams.get('code')!,grant_type:'authorization_code',redirect_uri:callback})});
  if(!response.ok)return new Response('Google no ha confirmado el acceso.',{status:403});
  const grant:any=await response.json();
  const identity=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+grant.access_token}});
  if(!identity.ok)return new Response('No se pudo confirmar la cuenta.',{status:403});
  const info:any=await identity.json();if(typeof info.sub!=='string'||!info.sub||info.email_verified!==true)return new Response('Cuenta sin verificar.',{status:403});
  // Alta en users la primera vez (también los de antes, con su sub de siempre). Ver src/lib/accounts.ts.
  let user;try{user=await googleSignIn(env.DB,{sub:info.sub,email:String(info.email||''),name:typeof info.name==='string'?info.name:'',emailVerified:true},new Date())}catch(e){if(e instanceof AuthError)return new Response(e.message,{status:403,headers:{'Content-Type':'text/plain; charset=utf-8'}});throw e}
  if(user.disabled)return redirect('/entrar?cuenta=desactivada',[login+'='+settings+'; Max-Age=0']);
  return redirect('/',[sessionCookie(await createSession(env.DB,user.id,new Date())),login+'='+settings+'; Max-Age=0'])
 }
 const accounts={db:env.DB,mail:mailSender(env),waitUntil:(task:Promise<unknown>)=>ctx.waitUntil(task),adminEmails:env.ADMIN_EMAILS};
 // Cuentas con correo y contraseña (src/lib/account-api.ts): sin sesión.
 if(path==='/api/auth')return handleAuth(req,accounts);
 if(path==='/auth/verificar')return handleVerify(url,accounts);
 const raw=cookie(req,session);
 if(path==='/oauth2/sign_out'){if(raw)await env.DB.prepare('DELETE FROM sessions WHERE digest=?').bind(await hash(raw)).run();return redirect('/entrar',[session+'='+settings+'; Max-Age=0'])}
 // La sesión vale si no ha caducado y la cuenta no está desactivada.
 const account=await sessionAccount(env.DB,raw,new Date());
 if(path==='/api/account'){
  if(!account)return Response.json({error:'Inicia sesión.'},{status:401,headers:{'Cache-Control':'no-store'}});
  return handleAccount(req,account,accounts)
 }
 // Panel de administración: solo los correos de ADMIN_EMAILS (src/lib/admin.ts).
 if(path==='/api/admin'){
  if(!account)return Response.json({error:'Inicia sesión.'},{status:401,headers:{'Cache-Control':'no-store'}});
  return handleAdmin(req,account,{db:env.DB,env})
 }
 if(path==='/api/workspace'){
  if(!account)return Response.json({error:'Inicia sesión.'},{status:401,headers:{'Cache-Control':'no-store'}});
  // Último acceso (para /admin): como mucho cada 10 minutos, después de responder.
  if(req.method==='GET'){ctx.waitUntil(touchUser(env.DB,account,new Date()).catch(()=>false));return GET(account);}
  if(req.method==='POST')return POST(req,account);
  return new Response(null,{status:405})
 }
 // Ajustes → Mis datos → Descargar: todo lo del alumno en un JSON (src/lib/my-data.ts).
 if(path==='/api/export'){
  if(!account)return Response.json({error:'Inicia sesión.'},{status:401,headers:{'Cache-Control':'no-store'}});
  if(req.method!=='GET')return new Response(null,{status:405});
  const now=new Date(),data=await exportUserData(env.DB,account,now);
  return new Response(JSON.stringify(data,null,2),{headers:{'Content-Type':'application/json; charset=utf-8','Content-Disposition':`attachment; filename="norte-student-mis-datos-${now.toISOString().slice(0,10)}.json"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
 }
 if(path==='/api/ai'){
  if(!account)return Response.json({error:'Inicia sesión.'},{status:401,headers:{'Cache-Control':'no-store'}});
  return handleAi(req,account,{db:env.DB,provider:chooseProvider(env),assets:file=>env.ASSETS.fetch(new Request(new URL(file,url.origin))),waitUntil:task=>ctx.waitUntil(task)})
 }
 // Enunciados transcritos y fiables de una asignatura, con sus tipos (src/lib/transcripts.ts), para la Biblioteca.
 if(path==='/api/enunciados'){
  if(!account)return Response.json({error:'Inicia sesión.'},{status:401,headers:{'Cache-Control':'no-store'}});
  return handleTranscripts(req,env.DB,new Date())
 }
 // Plan de estudio y simulacros (src/lib/study-api.ts).
 if(path==='/api/plan'){
  if(!account)return Response.json({error:'Inicia sesión.'},{status:401,headers:{'Cache-Control':'no-store'}});
  return handlePlan(req,account,{db:env.DB,provider:chooseProvider(env),assets:file=>env.ASSETS.fetch(new Request(new URL(file,url.origin)))})
 }
 if((path==='/'||path==='/index.html'||path==='/admin')&&!account)return redirect(path==='/admin'?'/entrar?volver=admin':'/entrar');
 if(path==='/entrar'&&account)return redirect('/');
 // Entrar, restablecer la contraseña, privacidad y /admin: la misma página (index.html) con otra pantalla.
 if(PUBLIC_PAGES.has(path)||path==='/admin')return env.ASSETS.fetch(new Request(new URL('/',url),{headers:req.headers}));
 return env.ASSETS.fetch(req)
}};
