import {z} from 'zod';

const grade=z.string().max(12);
const weight=z.enum(['0','0.1','0.2']);
export const scenarioSchema=z.object({
 mathName:z.enum(['','Matemáticas II','Matemáticas Aplicadas a las Ciencias Sociales II','Latín II']).default('Matemáticas II'),first:grade,second:grade,official:grade,mode:z.enum(['courses','official']),
 grades:z.array(grade).length(4),modality:weight,
 extra:z.array(z.object({name:z.string().max(100),grade,weight})).max(12),
 degree:z.string().max(120),university:z.string().max(120),target:grade,
});
export const emptyScenario={mathName:'Matemáticas II',first:'',second:'',official:'',mode:'courses',grades:['','','',''],modality:'0.2',extra:[{name:'',grade:'',weight:'0.2'}],degree:'',university:'',target:''};
export type Scenario=z.output<typeof scenarioSchema>;

/** Escenario guardado (o uno vacío si no hay o está roto) con la media de Bachillerato como media oficial. */
export function scenarioWithOfficialMean(saved:string|null,mean:number):Scenario{
 let base:Scenario=scenarioSchema.parse(emptyScenario);
 try{const parsed=scenarioSchema.safeParse(JSON.parse(saved||'null'));if(parsed.success)base=parsed.data;}catch{}
 return {...base,official:mean.toFixed(2),mode:'official'};
}
