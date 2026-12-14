'use client';
// Ajustes: un apartado cada vez (pestañas), para que todo quepa en la pantalla.
import { useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export type SettingsSection = { id: string; label: string; icon: LucideIcon; content: ReactNode };

export default function SettingsScreen({ sections }: { sections: SettingsSection[] }) {
  const [current, setCurrent] = useState(sections[0]?.id ?? '');
  const section = sections.find(item => item.id === current) ?? sections[0];
  return (
    <div className="settings-screen">
      <nav className="settings-nav" role="tablist" aria-label="Apartados de Ajustes">
        {sections.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={id === section?.id} className={id === section?.id ? 'active' : ''} onClick={() => setCurrent(id)}>
            <Icon size={16} aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
      <div className="settings-content" role="tabpanel" aria-label={section?.label}>
        {section?.content}
      </div>
    </div>
  );
}
