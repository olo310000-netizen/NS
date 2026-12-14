import * as z from './zod-es.ts';
import {bachilleratoMean} from './grades-math.ts';

const grade=z.string().max(12);
const weight=z.enum(['0','0.1','0.2']);
export const scenarioSchema=z.object({
 mathName:z.enum(['','Matemáticas II','Matemáticas Aplicadas a las Ciencias Sociales II','Latín II']).default('Matemáticas II'),first:grade,second:grade,official:grade,mode:z.enum(['courses','official']),
 // Número de asignaturas de cada curso, para la media por cursos (los escenarios de antes no lo tienen).
 firstCount:grade.default(''),secondCount:grade.default(''),
 grades:z.array(grade).length(4),modality:weight,
 extra:z.array(z.object({name:z.string().max(100),grade,weight})).max(12),
 degree:z.string().max(120),university:z.string().max(120),target:grade,
});
export const emptyScenario={mathName:'Matemáticas II',first:'',second:'',firstCount:'',secondCount:'',official:'',mode:'courses',grades:['','','',''],modality:'0.2',extra:[{name:'',grade:'',weight:'0.2'}],degree:'',university:'',target:''};
export type Scenario=z.output<typeof scenarioSchema>;

/** Escenario guardado (o uno vacío si no hay o está roto) con la media de Bachillerato como media oficial. */
export function scenarioWithOfficialMean(saved:string|null,mean:number):Scenario{
 let base:Scenario=scenarioSchema.parse(emptyScenario);
 try{const parsed=scenarioSchema.safeParse(JSON.parse(saved||'null'));if(parsed.success)base=parsed.data;}catch{}
 return {...base,official:mean.toFixed(2),mode:'official'};
}

const mark=(v:string)=>v.trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=10?Number(v):null;
const count=(v:string)=>/^\d{1,2}$/.test(v.trim())&&Number(v)>0?Number(v):null;

/**
 * Media de Bachillerato «por cursos», como en Notas: la de todas las asignaturas de los dos cursos.
 * Sin el número de asignaturas de cada curso, media simple de los dos (aproximada).
 */
export function coursesMean(s:{first:string;second:string;firstCount:string;secondCount:string}):{value:number|null;approximate:boolean}{
 const first=mark(s.first),second=mark(s.second),n1=count(s.firstCount),n2=count(s.secondCount);
 if(first===null||second===null)return {value:null,approximate:false};
 const total=n2===null?second:second*n2;
 const mean=bachilleratoMean({mean:first,subjects:n2===null?null:n1},{value:second,provisional:false,count:n2??1,total});
 return {value:mean.value,approximate:mean.approximate};
}
