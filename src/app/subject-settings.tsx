'use client';
import {useState} from 'react';
import {allSubjects,bachTrackLabels,bachTracks,suggestedSubjects} from '../lib/bach-track';
import {subjects} from '../lib/subjects';
export default function SubjectSettings({track,selection,busy,save}:{track:string;selection:string[];busy:boolean;save:(track:string,ids:string[])=>Promise<boolean>}){
  const [mode,setMode]=useState(track||'skipped'), [ids,setIds]=useState(selection),[notice,setNotice]=useState('');
  function changeMode(value:string){setMode(value);setIds(suggestedSubjects(value));setNotice('');}
  return <form className="panel subject-settings" onSubmit={async e=>{
    e.preventDefault();if(await save(mode,ids))setNotice('Asignaturas guardadas.');
  }}>
    <label>Modalidad de Bachillerato
      <select value={mode} disabled={busy} onChange={e=>changeMode(e.target.value)}>
        <option value="skipped">Personalizada</option>{bachTracks.map(t=><option key={t} value={t}>{bachTrackLabels[t]}</option>)}
      </select>
    </label>
    <fieldset disabled={busy}><legend>Mis asignaturas</legend><p>Elige las que quieres ver en tu espacio.</p>
      <div className="subject-options">{allSubjects.map(id=><label key={id}><input type="checkbox" checked={ids.includes(id)} onChange={e=>{
        setIds(e.target.checked?[...ids,id]:ids.filter(v=>v!==id));setNotice('');
      }}/>{subjects[id]}</label>)}</div>
    </fieldset>
    <div className="actions"><button className="primary" disabled={busy||!ids.length}>Guardar ajustes</button><span role="status">{notice||(!ids.length?'Elige al menos una asignatura.':ids.length+' seleccionadas')}</span></div>
  </form>;
}
