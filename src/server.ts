import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {GET,POST} from './app/api/workspace/route';
const origin=new URL(process.env.PUBLIC_ORIGIN||'http://localhost:3000').origin;
const dev=!process.env.PUBLIC_ORIGIN;
const root=resolve('web');
createServer(async(req,res)=>{
 try{
 const u=new URL(req.url||'/',origin);
 const account=dev?'local-demo':req.headers['x-forwarded-user'];
 if(typeof account!=='string'||!account){res.writeHead(401).end();return}
 if(u.pathname==='/api/workspace'){
 let response;
 if(req.method==='GET')response=await GET(account);
 else if(req.method==='POST'){
 if(req.headers.origin!==origin){res.writeHead(403).end();return}
 let parts=[],n=0;for await(const chunk of req){n+=chunk.length;if(n>30000){res.writeHead(413).end();return}parts.push(chunk)}
 response=await POST(new Request(origin+u.pathname,{method:'POST',headers:{origin},body:Buffer.concat(parts)}),account)
 }else{res.writeHead(405).end();return}
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return
 }
 if(!['GET','HEAD'].includes(req.method||'')){res.writeHead(405).end();return}
 const file=resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
 if(!file.startsWith(root+sep)||!statSync(file,{throwIfNoEntry:false})?.isFile()){res.writeHead(404).end();return}
 const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.pdf':'application/pdf','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
 res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});
 if(req.method==='HEAD')res.end();else createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(500);res.end()}
}).listen(3000,dev?'127.0.0.1':'0.0.0.0');
