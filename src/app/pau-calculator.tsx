'use client';
import {useEffect,useState} from 'react';
import {subjects} from '../lib/subjects';
import {coursesMean,emptyScenario as initial,scenarioSchema} from '../lib/pau-scenario';
import type {BachilleratoMean,SecondYearMean} from '../lib/grades-math';
import {errorText,postJson} from './api-client';
import {Pager,Tabs,fitCount,useElementSize,useFitScreen,usePages} from './fit-screen';
// Pasos de la calculadora: uno cada vez, con el resultado siempre a la vista.
const STEPS=[{id:'bachillerato',label:'1 · Bachillerato'},{id:'acceso',label:'2 · Fase de acceso'},{id:'admision',label:'3 · Admisión'},{id:'objetivo',label:'4 · Objetivo'}] as const;
type Step=(typeof STEPS)[number]['id'];
const num=(v:string,max=10)=>v.trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
const fmt=(v:number|null)=>v===null?'—':v.toLocaleString('es-ES',{minimumFractionDigits:3,maximumFractionDigits:3});
export default function PauCalculator({saved,fromNotes,allowed,track}:{allowed:string[];track:string|null;saved:string|null;fromNotes:{second:SecondYearMean;bach:BachilleratoMean}|null}){
 const [draft,S]=useState(initial),[status,T]=useState(''),[saving,setSaving]=useState(false),[notesMsg,NM]=useState<{text:string;warn:boolean}|null>(null);
 const [step,setStep]=useState<Step>('bachillerato');
 const fit=useFitScreen(),[rowsRef,rowsSize]=useElementSize<HTMLDivElement>();
 const loaded=saved!==null;
 useEffect(()=>{if(!saved)return;try{const data=scenarioSchema.safeParse(JSON.parse(saved));if(data.success)S(data.data);}catch{}},[saved]);
 const names=allowed.map(id=>subjects[id]);
 const mathOptions=allowed.filter(id=>id==='matematicas'||id==='mates-sociales').map(id=>subjects[id]);
 if(track==='humanistico')mathOptions.unshift('Latín II');
 const s=mathOptions.includes(draft.mathName)?draft:{...draft,mathName:mathOptions[0]||'',grades:[...draft.grades.slice(0,3),'']};
 const eligibleExtra=(row:{name:string})=>!row.name||names.includes(row.name);
 async function save(){setSaving(true);try{
  await postJson('/api/workspace',{action:'pau_scenario',value:s});T('Escenario guardado en tu cuenta.');
 }catch(e){T(errorText(e,'No se pudo guardar.'));}finally{setSaving(false);}}
 // "Traer de Notas": la media de Bachillerato de Notas como media oficial (o, si aún no hay, la de 2.º).
 function fromGrades(){
  if(!fromNotes)return;const {bach,second:mean2}=fromNotes;
  if(bach.value!==null){
   S({...s,official:bach.value.toFixed(2),mode:'official'});
   const why=[bach.approximate&&'aproximada: falta saber cuántas asignaturas tuviste en 1.º',bach.provisional&&'provisional: aún faltan notas en alguna asignatura'].filter(Boolean);
   NM({warn:why.length>0,text:(why.length?'Ojo: tu media de Bachillerato es '+why.join(', y ')+'. ':'Media de Bachillerato traída de Notas. ')+'Guarda el escenario para conservarla.'});
  }else if(mean2.value!==null){
   S({...s,second:mean2.value.toFixed(2),secondCount:String(mean2.count),mode:'courses'});
   NM({warn:true,text:'En Notas aún no tienes media de Bachillerato (falta la de 1.º). Se ha puesto tu media de 2.º en «Media de segundo».'+(mean2.provisional?' Ojo: es provisional.':'')});
  }else NM({warn:true,text:'En Notas aún no tienes notas para calcular tu media.'});
 }
 const byCourses=coursesMean(s),bach=s.mode==='official'?num(s.official):byCourses.value;
 const g=s.grades.map(v=>num(v)),phase=s.mathName&&g.every(v=>v!==null)?Math.round((g as number[]).reduce((a,b)=>a+b,0)/4*1000)/1000:null;
 const access=bach!==null&&phase!==null?Math.round((bach*.6+phase*.4)*1000)/1000:null;
 const raw=[{name:s.mathName,grade:s.grades[3],weight:s.modality},...s.extra.filter(eligibleExtra)];
 const seen=new Map<string,{name:string;points:number}>();
 for(const row of raw){const n=num(row.grade),w=Number(row.weight),key=row.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^matesii$/,'matematicasii');if(n!==null&&n>=5&&[0,.1,.2].includes(w)&&row.name.trim()){const v={name:row.name,points:n*w};if(!seen.has(key)||seen.get(key)!.points<v.points)seen.set(key,v);}}
 const candidates=[...seen.values()].sort((a,b)=>b.points-a.points);let chosen:typeof candidates=[];
 for(let i=0;i<candidates.length;i++)for(let j=-1;j<i;j++){const pair=j<0?[candidates[i]]:[candidates[i],candidates[j]];if(pair.length===2&&pair.every(r=>/matem[aá]ticas/i.test(r.name))&&pair.every(r=>raw.some(a=>a.name===r.name&&a.weight==='0.2')))continue;if(pair.reduce((a,b)=>a+b.points,0)>chosen.reduce((a,b)=>a+b.points,0))chosen=pair;}
 const bonus=chosen.reduce((a,b)=>a+b.points,0),total=access===null?null:access+bonus,target=num(s.target,14);
 const field=(label:string,value:string,onChange:(v:string)=>void,max=10,step='0.01')=><label>{label}<input type="number" min="0" max={max} step={step} value={value} placeholder="—" onChange={e=>onChange(e.target.value)}/></label>;
 const extraRows=s.extra.map((row,i)=>({row,i})).filter(({row})=>eligibleExtra(row));
 const rows=usePages(extraRows.length,fit&&rowsSize.height>0?fitCount(rowsSize.height,44,8):extraRows.length);
 const setExtra=(i:number,patch:Partial<(typeof s.extra)[number]>)=>S({...s,extra:s.extra.map((r,j)=>j===i?{...r,...patch}:r)});
 const nextStep=STEPS[STEPS.findIndex(x=>x.id===step)+1];
 return <div className="pau-simple pau-steps">
  <section className="panel calc-step">
   <Tabs tabs={STEPS} value={step} onChange={setStep} label="Pasos de la calculadora"/>
   <div className="calc-step-body">
    {step==='bachillerato'&&<>
     <div className="segmented"><button className={s.mode==='courses'?'selected':''} onClick={()=>S({...s,mode:'courses'})}>Estimar por cursos</button><button className={s.mode==='official'?'selected':''} onClick={()=>S({...s,mode:'official'})}>Media oficial</button></div>
     {s.mode==='official'?field('Media oficial',s.official,v=>S({...s,official:v})):<div className="form-grid">{field('Media de 1.º',s.first,v=>S({...s,first:v}))}{field('Asignaturas de 1.º',s.firstCount,v=>S({...s,firstCount:v}),30,'1')}{field('Media de 2.º',s.second,v=>S({...s,second:v}))}{field('Asignaturas de 2.º',s.secondCount,v=>S({...s,secondCount:v}),30,'1')}</div>}
     {fromNotes&&<div className="calc-grade-links"><button className="text-button" onClick={fromGrades}>Traer de Notas</button>{notesMsg&&<p className={'calc-notes-msg'+(notesMsg.warn?' warn':'')} role="status">{notesMsg.text}</p>}</div>}
     <p>{s.mode==='courses'&&byCourses.approximate?'Aproximada: indica cuántas asignaturas tuviste en cada curso.':'La media de Bachillerato es la de todas las asignaturas de los dos cursos.'}</p>
    </>}
    {step==='acceso'&&<>
     <label>Materia de modalidad<select value={s.mathName} onChange={e=>S({...s,mathName:e.target.value,grades:[...s.grades.slice(0,3),'']})}>{!mathOptions.length&&<option value="">Elige la materia en Ajustes</option>}{mathOptions.map(n=><option key={n}>{n}</option>)}</select></label>
     <div className="form-grid">{['Lengua','Inglés','Historia / Filosofía',s.mathName||'Materia de modalidad'].map((name,i)=><div key={i}>{field(name,s.grades[i],v=>S({...s,grades:s.grades.map((g,j)=>i===j?v:g)}))}</div>)}</div>
     <p>Media PAU: {fmt(phase)}. Debe ser ≥ 4, y la nota de acceso ≥ 5.</p>
    </>}
    {step==='admision'&&<>
     <label>Ponderación de {s.mathName||'la materia de modalidad'}<select value={s.modality} onChange={e=>S({...s,modality:e.target.value})}>{['0','0.1','0.2'].map(w=><option key={w}>{w}</option>)}</select></label>
     {extraRows.length>0&&<div className="admission-simple admission-head" aria-hidden="true"><span>Asignatura</span><span>Nota</span><span>Peso</span><span/></div>}
     <div className="admission-rows" ref={rowsRef}>{extraRows.slice(rows.start,rows.end).map(({row:r,i},n)=><div className="admission-simple" key={i}>
      <select aria-label={'Asignatura '+(rows.start+n+1)} value={r.name} onChange={e=>setExtra(i,{name:e.target.value})}><option value="">Elige asignatura</option>{names.map(name=><option key={name}>{name}</option>)}</select>
      <input aria-label={'Nota de '+(r.name||'la asignatura '+(rows.start+n+1))} type="number" min="0" max="10" step="0.01" value={r.grade} placeholder="—" onChange={e=>setExtra(i,{grade:e.target.value})}/>
      <select aria-label={'Peso de '+(r.name||'la asignatura '+(rows.start+n+1))} value={r.weight} onChange={e=>setExtra(i,{weight:e.target.value})}>{['0','0.1','0.2'].map(w=><option key={w}>{w}</option>)}</select>
      <button className="small" aria-label={'Quitar asignatura '+(rows.start+n+1)} onClick={()=>S({...s,extra:s.extra.filter((_,j)=>j!==i)})}>×</button>
     </div>)}</div>
     <div className="calc-rows-foot"><button className="text-button" disabled={s.extra.length>=12} onClick={()=>{S({...s,extra:[...s.extra,{name:'',grade:'',weight:'0.2'}]});rows.setPage(99);}}>+ Añadir asignatura</button><Pager page={rows.page} pages={rows.pages} onChange={rows.setPage} label="Asignaturas de admisión"/></div>
     <p>Solo notas ≥ 5; se eligen las dos mejores aportaciones. Los pesos los introduces tú: verifica los de tu grado. Las dos Matemáticas con peso 0,2 no se suman entre sí en Andalucía.</p>
    </>}
    {step==='objetivo'&&<>
     <label>Carrera<input value={s.degree} onChange={e=>S({...s,degree:e.target.value})}/></label>
     <label>Universidad<input value={s.university} onChange={e=>S({...s,university:e.target.value})}/></label>
     {field('Nota objetivo',s.target,v=>S({...s,target:v}),14)}
     <p>Es una meta personal, no una nota de corte oficial ni garantía de plaza.</p>
    </>}
   </div>
   {nextStep&&<div className="calc-step-foot"><button className="text-button" onClick={()=>setStep(nextStep.id)}>Siguiente: {nextStep.label.replace(/^\d · /,'')} →</button></div>}
  </section>
  <aside className="panel score-simple">
   <div className="score-main"><span className="eyebrow">TU ESCENARIO PAU</span><h2>{fmt(total)} <small>/ 14</small></h2><p>Bachillerato × 0,6: {fmt(bach===null?null:bach*.6)}</p><p>PAU × 0,4: {fmt(phase===null?null:phase*.4)}</p><p>Admisión: +{fmt(bonus)}</p>{chosen.map(r=><p key={r.name}>✓ {r.name}: +{fmt(r.points)}</p>)}</div>
   <div className="score-side">{total!==null&&<p className="goal-simple">{phase!<4||access!<5?'Este escenario no cumple los requisitos de acceso.':target===null?'Introduce tu objetivo':total>=target?'Objetivo alcanzado en la simulación':`Te faltan ${fmt(target-total)} puntos`}</p>}<p>Guarda las notas y el objetivo en tu cuenta para recuperarlos en otro dispositivo.</p><div className="score-actions"><button className="primary" disabled={saving||!loaded||!s.mathName} onClick={save}>Guardar escenario</button><button className="small" onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(s,null,2));T('Escenario copiado');}catch{T('No se pudo copiar');}}}>Copiar escenario</button></div><p role="status">{status}</p><details><summary>Fuentes y fórmula</summary><p>0,6 × Bachillerato + 0,4 × PAU + las dos mejores aportaciones válidas.</p><a href="https://www.juntadeandalucia.es/boja/2025/242/70" target="_blank" rel="noreferrer">Normativa publicada ↗</a><br/><a href="https://www.juntadeandalucia.es/boja/2025/192/58" target="_blank" rel="noreferrer">Ponderaciones ↗</a><p>Simulación orientativa. Confirma la normativa de tu convocatoria 2027.</p></details></div>
  </aside>
 </div>;
}
