// Claves VAPID nuevas para las notificaciones Web Push (src/lib/web-push.ts).
// Uso: npm run vapid:keys → copia cada valor en un secreto de Cloudflare con el mismo nombre.
// Si se cambian, las suscripciones de antes dejan de valer: cada alumno tiene que volver a activarlas.
import { generateVapidKeys } from '../src/lib/web-push.ts';

const keys = await generateVapidKeys();
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
