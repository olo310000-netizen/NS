import grammarData from '../lib/grammar-keys.json';
import educaiaData from '../lib/educaia-links.json';
import readingData from '../lib/reading-keys.json';
import workedData from '../lib/worked-answers.json';
import historyData from '../lib/history-short.json';
import links from '../lib/solved-links.json';
import {currentSolutions} from './pau-current-solutions';

type Answer={source:string;result:string;steps:string[];review:string;referenceUrl?:string;figurePdf?:string};
type Exercise={id:string;number?:string;title?:string;solution?:Answer;topic?:string;prompt?:string};
type Exam={id:string;exercises?:Exercise[]};
const keys:Record<string,{answers:Record<string,string>;url:string}>=readingData;
const grammarKeys:typeof keys=grammarData;
const educaia:Record<string,string>=educaiaData;
const worked:Record<string,Exercise[]>=workedData;
const history:Record<string,Exercise[]>=historyData;
const examLinks:Record<string,string>=links.exam;
const exerciseLinks:Record<string,string>=links.exercise;

export function mergeExamExercises(existing:Exercise[], originals:Exercise[]){
  const numbers=new Map(existing.filter(e=>e.number).map(e=>[e.number,e]));
  const merged=new Set<string>();
  const exercises=originals.map(original=>{
    const previous=original.number&&numbers.get(original.number);
    if(!previous)return original;
    merged.add(previous.id);
    return {...previous,...original,id:previous.id,solution:previous.solution??original.solution};
  });
  return [...existing.filter(e=>!merged.has(e.id)),...exercises];
}

export function attachAnswers<T extends Exam>(exam:T){
  const extra=[...(history[exam.id]||[]),...(worked[exam.id]||[])];
  const exercises=(exam.exercises||[]).map(e=>{
    const i=extra.findIndex(x=>x.number===e.number);
    if(i<0)return e;
    const [answer]=extra.splice(i,1);
    return {...e,solution:answer.solution};
  });
  return {...exam,exercises:[...exercises,...extra]};
}

export function ReadingKey({id,grammar=false}:{id:string;grammar?:boolean}){
  const key=(grammar?grammarKeys:keys)[id];
  if(!key)return null;
  return <details className="solution"><summary>Ver claves oficiales de {grammar?'Use of English':'Reading'} ({Object.keys(key.answers).length})</summary>
    <dl>{Object.entries(key.answers).map(([number,answer])=><div key={number}><dt style={{display:'inline',fontWeight:700}}>{number} · </dt><dd style={{display:'inline',margin:0}}>{answer}</dd></div>)}</dl>
    <a href={key.url} target="_blank" rel="noreferrer">Justificación y variantes en el original</a></details>;
}

export function hasLinkedAnswer(exerciseId:string,examId:string){
  return Boolean(exerciseLinks[exerciseId] ||
    (exerciseId.endsWith('-comprension-lectora') && keys[examId]) ||
    (exerciseId.endsWith('-gramatica') && grammarKeys[examId]));
}

export function ExternalAnswer({id,exam=false}:{id:string;exam?:boolean}){
  const href=(exam?examLinks:exerciseLinks)[id];
  return href?<a className="text-button" href={href} target="_blank" rel="noreferrer">{exam?'Solucionario de la convocatoria':'Solución del ejercicio'} · Para cambiar el mundo ↗</a>:null;
}

export function ExamAnswers({exam}:{exam:Exam}){
  const solved=(exam.exercises||[]).map(e=>({...e,answer:currentSolutions[e.id]?.solution??e.solution})).filter(e=>e.answer);
  return <><ReadingKey id={exam.id}/><ReadingKey id={exam.id} grammar/>{solved.length>0&&<details className="solution"><summary>Ver apartados resueltos ({solved.length})</summary>
    {solved.map(e=><details key={e.id}><summary>{e.number||e.title} · {e.answer!.source}</summary><p style={{whiteSpace:"pre-line"}}>{e.answer!.result}</p>{e.answer!.referenceUrl&&<a href={e.answer!.referenceUrl} target="_blank" rel="noreferrer">Abrir solución original ↗</a>}<ol>{e.answer!.steps.map((s,i)=><li key={i}>{s}</li>)}</ol></details>)}</details>}<ExternalAnswer id={exam.id} exam/>{educaia[exam.id]&&<a className="text-button" href={educaia[exam.id]} rel="noreferrer" target="_blank">Soluciones por ejercicio · EducaIA ↗</a>}</>;
}
