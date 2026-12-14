export const bachTracks = ['ciencias', 'tecnologico', 'sociales', 'humanistico'] as const;
export type BachTrack = typeof bachTracks[number];
export const bachTrackLabels: Record<BachTrack, string> = {
  ciencias: 'Ciencias',
  tecnologico: 'Tecnológico',
  sociales: 'Ciencias Sociales',
  humanistico: 'Humanidades',
};

import {firstYearSubjectIds,subjectIds} from './subjects.ts';
export const allSubjects=subjectIds.filter(id=>id!=='general');
const core=['ingles','filosofia','historia','lengua'];
const presets:Record<BachTrack,string[]>={
  tecnologico:['matematicas','fisica','tecnologia','ingles','filosofia','historia'],
  ciencias:['matematicas','biologia','quimica','fisica',...core],
  sociales:['mates-sociales','empresa','geografia','arte',...core],
  humanistico:['arte','geografia',...core],
};
export function suggestedSubjects(track:string):string[]{
  return bachTracks.includes(track as BachTrack)?presets[track as BachTrack]:allSubjects;
}
export function selectedSubjects(track:string,stored?:string):string[]{
  if(stored)try{
    const ids:unknown=JSON.parse(stored);
    if(Array.isArray(ids)){const valid=allSubjects.filter(id=>ids.includes(id));if(valid.length)return valid;}
  }catch{}
  return suggestedSubjects(track);
}

// ---------- 1.º de Bachillerato ----------
/** Curso del alumno (settings «course»). Sin guardar: 2.º, que es lo que eran todos antes. */
export type Course=1|2;
export const parseCourse=(value:unknown):Course=>value==='1'||value===1?1:2;

export const firstYearSubjects:string[]=[...firstYearSubjectIds];
const firstCore=['lengua-1','ingles-1','filosofia-1','educacion-fisica-1'];
const firstPresets:Record<BachTrack,string[]>={
  ciencias:['matematicas-1','fisica-quimica-1','biologia-1',...firstCore],
  tecnologico:['matematicas-1','fisica-quimica-1','tecnologia-1','dibujo-1',...firstCore],
  sociales:['mates-sociales-1','economia-1','historia-mundo-1',...firstCore],
  humanistico:['latin-1','griego-1','historia-mundo-1','literatura-universal-1',...firstCore],
};
export function suggestedFirstYear(track:string):string[]{
  return bachTracks.includes(track as BachTrack)?firstPresets[track as BachTrack]:firstYearSubjects;
}
/** Asignaturas de 1.º elegidas en Ajustes (settings «first_year_subjects»); si no hay, las de la modalidad. */
export function selectedFirstYear(track:string,stored?:string):string[]{
  if(stored)try{
    const ids:unknown=JSON.parse(stored);
    if(Array.isArray(ids)){const valid=firstYearSubjects.filter(id=>ids.includes(id));if(valid.length)return valid;}
  }catch{}
  return suggestedFirstYear(track);
}
