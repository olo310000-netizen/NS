import type {PauAnswerKey,PauExam,PauExercise} from '../lib/pau-model';

export function ReadingKey({answerKey,grammar=false}:{answerKey?:PauAnswerKey;grammar?:boolean}){
  if(!answerKey)return null;
  return <details className="solution"><summary>Ver claves oficiales de {grammar?'Use of English':'Reading'} ({Object.keys(answerKey.answers).length})</summary>
    <dl>{Object.entries(answerKey.answers).map(([number,answer])=><div key={number}><dt style={{display:'inline',fontWeight:700}}>{number} · </dt><dd style={{display:'inline',margin:0}}>{answer}</dd></div>)}</dl>
    <a href={answerKey.url} target="_blank" rel="noreferrer">Justificación y variantes en el original</a></details>;
}

/** Tiene una respuesta fuera de la app: solucionario externo o clave oficial de inglés. */
export function hasLinkedAnswer(exercise:PauExercise){
  return Boolean(exercise.solvedLink||exercise.officialKey);
}

export function ExternalAnswer({href,exam=false}:{href?:string;exam?:boolean}){
  return href?<a className="text-button" href={href} target="_blank" rel="noreferrer">{exam?'Solucionario de la convocatoria':'Solución del ejercicio'} · Para cambiar el mundo ↗</a>:null;
}

export function ExamAnswers({exam,exercises}:{exam:PauExam;exercises:PauExercise[]}){
  const solved=exercises.filter(e=>e.solution);
  return <><ReadingKey answerKey={exam.keys?.reading}/><ReadingKey answerKey={exam.keys?.grammar} grammar/>{solved.length>0&&<details className="solution"><summary>Ver apartados resueltos ({solved.length})</summary>
    {solved.map(e=><details key={e.id}><summary>{e.number} · {e.solution!.source}</summary><p style={{whiteSpace:"pre-line"}}>{e.solution!.text}</p>{e.solution!.link&&<a href={e.solution!.link} target="_blank" rel="noreferrer">Abrir solución original ↗</a>}<ol>{e.solution!.steps.map((s,i)=><li key={i}>{s}</li>)}</ol></details>)}</details>}<ExternalAnswer href={exam.solvedLink} exam/>{exam.educaiaLink&&<a className="text-button" href={exam.educaiaLink} rel="noreferrer" target="_blank">Soluciones por ejercicio · EducaIA ↗</a>}</>;
}
