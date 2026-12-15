'use client';
import {useState} from 'react';
import {allSubjects,bachTrackLabels,bachTracks,firstYearSubjects,suggestedFirstYear,suggestedSubjects,type Course} from '../lib/bach-track';
import {subjects} from '../lib/subjects';

export type SubjectPreferences={track:string;ids:string[];firstIds:string[];course:'1'|'2'};

/** Ajustes › Curso y asignaturas: curso, modalidad y las asignaturas de 1.º y de 2.º. */
export default function SubjectSettings({track,course,selection,firstSelection,busy,save}:{track:string;course:Course;selection:string[];firstSelection:string[];busy:boolean;save:(value:SubjectPreferences)=>Promise<boolean>}){
  const [mode,setMode]=useState(track||'skipped'),[ids,setIds]=useState(selection),[firstIds,setFirstIds]=useState(firstSelection);
  const [year,setYear]=useState<Course>(course),[notice,setNotice]=useState('');
  function changeMode(value:string){setMode(value);setIds(suggestedSubjects(value));setFirstIds(suggestedFirstYear(value));setNotice('');}
  // Solo se eligen las asignaturas del curso elegido; las del otro curso se quedan como estaban.
  const options=year===1?firstYearSubjects:allSubjects,chosen=year===1?firstIds:ids,setChosen=year===1?setFirstIds:setIds;
  const missing=!chosen.length?'Elige al menos una asignatura.':'';
  return <form className="panel subject-settings" onSubmit={async e=>{
    e.preventDefault();if(missing)return;
    // El servidor pide siempre alguna de 2.º (la Biblioteca y la Calculadora las usan).
    if(await save({track:mode,ids:ids.length?ids:suggestedSubjects(mode),firstIds,course:year===1?'1':'2'}))setNotice('Guardado.');
  }}>
    <div className="settings-row">
      <div className="settings-field"><span id="course-title">Curso</span>
        <div className="segmented" role="radiogroup" aria-labelledby="course-title">{([1,2] as const).map(c=><button key={c} type="button" role="radio" aria-checked={year===c} className={year===c?'selected':''} disabled={busy} onClick={()=>{setYear(c);setNotice('');}}>{c}.º de Bachillerato</button>)}</div>
      </div>
      <label className="settings-field">Modalidad
        <select value={mode} disabled={busy} onChange={e=>changeMode(e.target.value)}>
          <option value="skipped">Personalizada</option>{bachTracks.map(t=><option key={t} value={t}>{bachTrackLabels[t]}</option>)}
        </select>
      </label>
    </div>
    <fieldset disabled={busy}>
      <div className="settings-legend"><legend>Mis asignaturas de {year}.º</legend></div>
      <p>{year===1?'Salen en la Agenda y en Notas.':'Tienen PAU: salen en la Biblioteca, la Calculadora, la Agenda y Notas.'}</p>
      <div className="subject-options">{options.map(id=><label key={id}><input type="checkbox" checked={chosen.includes(id)} onChange={e=>{
        setChosen(e.target.checked?[...chosen,id]:chosen.filter(v=>v!==id));setNotice('');
      }}/>{subjects[id]}</label>)}</div>
    </fieldset>
    <div className="actions"><button className="primary" disabled={busy||!!missing}>Guardar</button><span role="status">{notice||missing}</span></div>
  </form>;
}
