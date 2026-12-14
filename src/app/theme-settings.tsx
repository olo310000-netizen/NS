'use client';
import {themeLabels,themes,type Theme} from '../lib/theme';

/** Ajustes › Apariencia: Claro, Oscuro o Automático. Se aplica y se guarda al pulsar. */
export default function ThemeSettings({theme,onChange}:{theme:Theme;onChange:(theme:Theme)=>void}){
  return <div className="theme-settings">
    <span id="theme-title">Apariencia</span>
    <div className="segmented" role="radiogroup" aria-labelledby="theme-title">
      {themes.map(t=><button key={t} type="button" role="radio" aria-checked={theme===t} className={theme===t?'selected':''} onClick={()=>onChange(t)}>{themeLabels[t]}</button>)}
    </div>
  </div>;
}
