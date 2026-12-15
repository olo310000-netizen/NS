import {createRoot} from 'react-dom/client';
import Study from './app/study-v2';
createRoot(document.getElementById('root')!).render(<Study signedIn/>);
// Service worker (web/sw.js): solo para las notificaciones; no guarda nada en caché.
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
