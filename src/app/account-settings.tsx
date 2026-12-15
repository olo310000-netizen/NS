'use client';
// Ajustes → Cuenta: cerrar la sesión en este dispositivo (ya no está en la barra lateral).
import { LogOut } from 'lucide-react';

export default function AccountSettings() {
  return (
    <div className="panel account-settings">
      <section className="settings-block">
        <h3>Sesión</h3>
        <p>Sales de Norte Student en este dispositivo. Tus datos se quedan guardados.</p>
        <div className="settings-actions">
          <a className="small with-icon button-link" href="/oauth2/sign_out">
            <LogOut size={14} />
            Cerrar sesión
          </a>
        </div>
      </section>
    </div>
  );
}
