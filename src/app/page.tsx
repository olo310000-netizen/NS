import StudyApp from './study-v2';
import {chatGPTSignInPath,getChatGPTUser} from './chatgpt-auth';
export const dynamic='force-dynamic';
export default async function Home(){
 const user=await getChatGPTUser();
 if(!user)return <main className="sign-in-page"><section className="panel">
  <div className="signin-brand"><img src="/norte-compass.svg" width="38" height="38" alt=""/>Norte Student</div>
  <h1>Tu espacio de estudio</h1>
  <p>Organiza tu agenda, practica con exámenes de Andalucía y guarda tu progreso.</p>
  <a className="primary" href={chatGPTSignInPath('/')} target="_top">Iniciar sesión con ChatGPT</a>
 </section></main>;
 return <StudyApp signedIn/>;
}
