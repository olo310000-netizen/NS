import {createRoot} from 'react-dom/client';
import Study from './app/study-v2';
import {AuthScreen,ResetScreen} from './app/auth-screens';
import {PrivacyPage} from './app/privacy';
import AdminScreen from './app/admin-screen';
// Una sola página (web/index.html) para todo: el Worker decide quién puede abrir cada ruta.
const path=location.pathname.replace(/\/+$/,'')||'/';
const page=path==='/entrar'?<AuthScreen/>:path==='/restablecer'?<ResetScreen/>:path==='/privacidad'?<PrivacyPage/>:path==='/admin'?<AdminScreen/>:<Study signedIn/>;
createRoot(document.getElementById('root')!).render(page);
// Aviso de instalar de Chrome y Edge: se guarda para el botón «Instalar» de la guía (src/app/welcome.tsx).
addEventListener('beforeinstallprompt',event=>{event.preventDefault();(window as {norteInstall?:Event}).norteInstall=event;});
// Service worker (web/sw.js): solo para las notificaciones; no guarda nada en caché.
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
