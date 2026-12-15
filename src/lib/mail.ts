/**
 * Correos de la app: verificar el correo y restablecer la contraseña.
 *
 * Cloudflare Email Service solo manda a direcciones arbitrarias con Workers Paid (en el plan
 * gratuito, solo a direcciones verificadas de la propia cuenta), así que se usa Resend
 * (plan gratuito de 3.000 correos al mes) si están los secretos RESEND_API_KEY y EMAIL_FROM.
 * Sin ellos no se manda nada: el alumno entra igual y el administrador puede darle un enlace
 * para cambiar la contraseña desde /admin. En local, EMAIL_DEV_LOG escribe el correo en el registro.
 */
import { secretValue } from './secrets.ts';

export type Mail = { to: string; subject: string; text: string; html: string };
export type MailSender = (mail: Mail) => Promise<void>;

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export function mailSender(env: Record<string, unknown>, fetcher: Fetcher = fetch): MailSender | null {
  const key = secretValue(env, 'RESEND_API_KEY');
  const from = secretValue(env, 'EMAIL_FROM');
  if (key && from) {
    return async mail => {
      const response = await fetcher('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
      });
      if (!response.ok) throw new Error('Resend respondió ' + response.status);
    };
  }
  if (env.EMAIL_DEV_LOG) return async mail => console.log('correo', JSON.stringify(mail));
  return null;
}

const escape = (text: string) => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

function letter(to: string, subject: string, name: string, lines: string[], action: string, link: string, after: string): Mail {
  const hello = name ? `Hola, ${name}:` : 'Hola:';
  return {
    to,
    subject,
    text: [hello, '', ...lines, '', `${action}: ${link}`, '', after, '', 'Norte Student'].join('\n'),
    html:
      `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#22231e;max-width:520px">` +
      `<p>${escape(hello)}</p>${lines.map(line => `<p>${escape(line)}</p>`).join('')}` +
      `<p><a href="${escape(link)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#c4512a;color:#fff;text-decoration:none;font-weight:600">${escape(action)}</a></p>` +
      `<p style="color:#6b6a62;font-size:13px">${escape(after)}</p><p>Norte Student</p></div>`,
  };
}

export const verifyMail = (to: string, name: string, link: string) =>
  letter(
    to,
    'Confirma tu correo en Norte Student',
    name,
    ['Gracias por crear tu cuenta. Confirma que este correo es tuyo para poder recuperar la contraseña si la olvidas.'],
    'Confirmar mi correo',
    link,
    'Si no has creado tú la cuenta, ignora este correo. El enlace vale 3 días.',
  );

export const resetMail = (to: string, name: string, link: string) =>
  letter(
    to,
    'Cambia tu contraseña de Norte Student',
    name,
    ['Has pedido cambiar la contraseña. Pulsa el botón y elige una nueva.'],
    'Elegir contraseña nueva',
    link,
    'Si no lo has pedido tú, ignora este correo: tu contraseña no cambia. El enlace vale 24 horas y solo se puede usar una vez.',
  );
