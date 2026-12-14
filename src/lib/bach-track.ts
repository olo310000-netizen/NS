export const bachTracks = ['ciencias', 'tecnologico', 'sociales', 'humanistico'] as const;
export type BachTrack = typeof bachTracks[number];
export const bachTrackLabels: Record<BachTrack, string> = {
  ciencias: 'Ciencias',
  tecnologico: 'Tecnológico',
  sociales: 'Ciencias Sociales',
  humanistico: 'Humanidades',
};

import {subjectIds} from './subjects.ts';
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
