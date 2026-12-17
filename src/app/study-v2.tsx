'use client';
import {useEffect,useState} from 'react';
import PauCalculator from './pau-calculator';
import SubjectSettings from './subject-settings';
import SettingsScreen from './settings';
import CalendarSettings from './calendar-settings';
import type {CalendarStatus} from '../lib/calendar';
import NotificationSettings from './notification-settings';
import MyDataSettings from './my-data-settings';
import AccountSettings,{type AccountInfo} from './account-settings';
import {Guide,WelcomeData} from './welcome';
import type {PushStatus} from '../lib/notifications';
import {parseCourse,selectedFirstYear,selectedSubjects} from '../lib/bach-track';
import BachTrackPicker from './bach-track-picker';
import {Settings,CalendarDays,Library,Plus,X,BookOpen,MessageCircle,GraduationCap,CalendarSync,Bell,Database,Timer,UserRound,ClipboardList} from 'lucide-react';
import {subjects,colors} from '../lib/subjects';
import Grades from './grades';
import Agenda,{isoDay,type AgendaItem as Item,type MoveDates} from './agenda';
import VoiceAdd from './agenda-voice';
import {ConfirmButton} from './grades-ui';
import {apiJson,postJson,errorText} from './api-client';
import {summarizeGrades} from '../lib/grades-model';
import type {GradesData} from '../lib/grades-schema';
import LibraryScreen,{type LibraryTarget} from './library';
import AskScreen from './ai-ask';
import {StudyPlanScreen} from './study-plan';
import ThemeSettings from './theme-settings';
import {applyTheme,storedTheme} from './theme';
import {parseTheme,type Theme} from '../lib/theme';
import {ExerciseHelp} from './ai-exercise';
import type {LibraryExercise} from './pau-library';
import {countdownText,pauCountdown} from '../lib/pau-dates';
import {FocusButton,FocusScreen,FocusSettingsPanel,FocusWeekPill,useFocus} from './focus';
import {parseFocusSettings,type FocusWeek} from '../lib/focus';
import {streakText,type Streak} from '../lib/streak';
const iso=isoDay;
export default function StudyV2({signedIn}:{signedIn:boolean}){
 const [tab,T]=useState('agenda'),[items,I]=useState<Item[]>([]),[progress,P]=useState<Record<string,string>>({}),[busy,B]=useState(false),[error,E]=useState(''),[date,D]=useState(''),[editing,F]=useState<Partial<Item>|null>(null),[help,H]=useState<LibraryExercise|null>(null);
 // Biblioteca: ejercicio que hay que abrir (desde el chat) y clave para volver a empezar en la portada.
 const [libraryTarget,setLibraryTarget]=useState<LibraryTarget>(null),[libraryKey,setLibraryKey]=useState(0);
 const [grades,setGrades]=useState<GradesData|null|undefined>(undefined);
 const [bachTrack,setBachTrack]=useState<string|null>(null),[savedScenario,setSavedScenario]=useState<string|null>(null);
 const [selection,setSelection]=useState<string|undefined>(),[firstSelection,setFirstSelection]=useState<string|undefined>(),[courseSetting,setCourseSetting]=useState<string|undefined>();
 const [theme,setTheme]=useState<Theme>(storedTheme);
 const [calendar,setCalendar]=useState<CalendarStatus|null>(null);
 const [notifications,setNotifications]=useState<PushStatus|null>(null);
 // Conversación del Profesor IA que hay que abrir (la que crea «Seguir en el chat»).
 const [askOpen,setAskOpen]=useState<string|null>(null);
 // Modo concentración: duraciones (Ajustes) y minutos de esta semana por asignatura.
 const [focusSettings,setFocusSettings]=useState(()=>parseFocusSettings(null)),[focusWeek,setFocusWeek]=useState<FocusWeek>([]);
 // Racha (calculada en el servidor, hora de Madrid): días seguidos con algo hecho.
 const [streak,setStreak]=useState<Streak|null>(null);
 // Cuenta (GET /api/account): nombre, correo, si es administrador y en qué paso de la bienvenida está. undefined mientras carga.
 const [account,setAccount]=useState<AccountInfo|null|undefined>(signedIn?undefined:null),[guide,setGuide]=useState(false);
 const focus=useFocus({signedIn,settings:focusSettings,onSaved:saved=>{setFocusWeek(saved.week);setStreak(saved.streak);},onSettings:setFocusSettings});
 const allowed=selectedSubjects(bachTrack||'',selection);
 // Curso (1.º o 2.º) y asignaturas de 1.º, de Ajustes. La Biblioteca y la Calculadora usan siempre las de 2.º.
 const course=parseCourse(courseSetting),firstAllowed=selectedFirstYear(bachTrack||'',firstSelection);
 const courseSubjects=course===1?firstAllowed:allowed;
 const gradeSummary=grades?summarizeGrades(grades,allowed,{course,firstAllowed}):null;
 const secondSummary=grades?summarizeGrades(grades,allowed,{course:2,firstAllowed}):null;
 const visibleItems=items.filter(i=>i.subject==='general'||allowed.includes(i.subject)||firstAllowed.includes(i.subject));
 async function load(){if(!signedIn)return;B(true);try{const j:any=await apiJson('/api/workspace');I(j.entries);setGrades(j.grades??null);P(j.progress);setSelection(j.settings?.selected_subjects);setFirstSelection(j.settings?.first_year_subjects);setCourseSetting(j.settings?.course);setBachTrack(j.settings?.bach_track??'');setSavedScenario(j.settings?.pau_scenario??'');setCalendar(j.calendar??null);setNotifications(j.notifications??null);setFocusSettings(parseFocusSettings(j.settings?.focus));setFocusWeek(j.focus?.week??[]);setStreak(j.streak??null);if(j.settings?.theme){const t=parseTheme(j.settings.theme);setTheme(t);applyTheme(t);}E('');}catch(e){E(errorText(e));}finally{B(false);}}
 useEffect(()=>{D(iso(new Date()));load();if(signedIn)apiJson<AccountInfo>('/api/account').then(setAccount).catch(()=>setAccount(null));},[]);
 // Al cerrar la guía de la primera vez se apunta como vista; la de Ajustes → «Ver guía» no cambia nada.
 function closeGuide(){setGuide(false);if(account?.welcome==='guide'){setAccount({...account,welcome:'done'});void postJson('/api/account',{action:'welcome',step:'done'}).catch(()=>{});}}
 async function mutate(body:any){B(true);try{await postJson('/api/workspace',body);await load();return true;}catch(e){E(errorText(e));return false;}finally{B(false);}}
 // La apariencia se ve al momento y se guarda en tu cuenta sin recargar el resto.
 async function changeTheme(t:Theme){setTheme(t);applyTheme(t);try{await postJson('/api/workspace',{action:'theme',value:t});}catch{E('No se ha podido guardar la apariencia en tu cuenta. En este dispositivo se queda igual.');}}
 function add(d=date){F({title:'',date:d||iso(new Date()),subject:'general',kind:'study',start:'17:00',end:'18:00',notes:''});}
// Arrastrar a otro día: se ve movido al momento y se guarda; si falla, se recarga lo guardado.
 async function moveItem(item:Item,dates:MoveDates){I(list=>list.map(i=>i.id===item.id?{...i,...dates}:i));const ok=await mutate({action:'move',id:item.id,...dates});if(!ok)void load();return ok;}
 // Cuenta atrás de la PAU (fechas en src/lib/pau-dates.ts), en hora de Madrid.
 const countdown=pauCountdown(iso(new Date()));
 function goTab(t:string){T(t);setLibraryTarget(null);setLibraryKey(k=>k+1);setAskOpen(null);}
 function openExercise(card:{subject:string;id:string}){setLibraryTarget({subject:card.subject,exercise:card.id});setLibraryKey(k=>k+1);T('biblioteca');}
 function continueInChat(id:string){H(null);setAskOpen(id);T('profesor');}
 return <div className="app v2"><aside className="rail"><a className="brand" href="/"><img src="/norte-compass.svg" width="40" height="40" alt=""/>Norte Student</a><nav>{[['agenda','Agenda',CalendarDays],['biblioteca','Biblioteca PAU',Library],['calculadora','Calculadora PAU',BookOpen],['notas','Notas',BookOpen],['profesor','Profesor IA',MessageCircle],['plan','Plan de estudio',ClipboardList]].map(([id,label,Icon]:any)=><button key={id} className={tab===id?'active':''} onClick={()=>goTab(id)}><span className="nav-symbol"><Icon size={17}/></span>{label}{tab===id&&<b/>}</button>)}</nav><button className={'settings-link '+(tab==='ajustes'?'active':'')} aria-current={tab==='ajustes'?'page':undefined} onClick={()=>goTab('ajustes')}><span className="nav-symbol"><Settings size={17}/></span>Ajustes</button></aside><main className={tab==='notas'||tab==='profesor'||tab==='agenda'||tab==='biblioteca'||tab==='calculadora'||tab==='plan'?'fit-screen':undefined}><header className="v2-top"><div className="v2-heading"><h1>{tab==='agenda'?'Mi agenda':tab==='biblioteca'?'Biblioteca PAU':tab==='calculadora'?'Calculadora PAU' :tab==='ajustes'?'Ajustes':tab==='profesor'?'Profesor IA':tab==='plan'?'Plan de estudio':'Notas'}</h1>{tab==='agenda'&&course===2&&countdown&&<span className="pau-countdown" title={'PAU de Andalucía · convocatoria '+countdown.phase}>{countdownText(countdown)}</span>}{tab==='agenda'&&!!streak?.days&&<span className="pau-countdown streak" title={'Días seguidos con una sesión de concentración, un ejercicio hecho o una tarea completada.'+(streak.today?'':' Hoy aún no cuenta.')}>{streakText(streak.days)}</span>}{tab==='agenda'&&<FocusWeekPill week={focusWeek}/>}</div><div className="top-actions">{tab==='ajustes'&&<ThemeSettings theme={theme} onChange={changeTheme}/>}<FocusButton focus={focus}/>{tab==='agenda'&&<><VoiceAdd signedIn={signedIn} subjectIds={courseSubjects} onSaved={load} onError={E}/><button disabled={!signedIn||busy} className="primary" onClick={()=>add()}><Plus size={16}/> Añadir</button></>}</div></header>
 {!signedIn&&<div className="banner">Para guardar tu agenda y progreso, <a href="/signin-with-chatgpt?return_to=/" target="_top">entra con ChatGPT ↗</a></div>}{error&&<div className="banner error" role="alert">{error}<button onClick={()=>E('')} aria-label="Cerrar aviso"><X size={16}/></button></div>}
 {tab!=='ajustes'&&signedIn&&bachTrack===''&&account!==undefined&&account?.welcome!=='data'&&<BachTrackPicker busy={busy} onSave={value=>void mutate({action:'bach_track',value})}/>}
 {tab==='ajustes'&&bachTrack!==null&&<SettingsScreen sections={[{id:'curso',label:'Curso y asignaturas',icon:GraduationCap,content:<SubjectSettings track={bachTrack} course={course} selection={allowed} firstSelection={firstAllowed} busy={busy} save={(value)=>mutate({action:'subject_preferences',...value})}/>},{id:'calendario',label:'Calendario',icon:CalendarSync,content:<CalendarSettings status={calendar} signedIn={signedIn} onReload={load}/>},{id:'notificaciones',label:'Notificaciones',icon:Bell,content:<NotificationSettings status={notifications} signedIn={signedIn} onReload={load}/>},{id:'concentracion',label:'Concentración',icon:Timer,content:<FocusSettingsPanel settings={focusSettings} signedIn={signedIn} onSaved={setFocusSettings}/>},{id:'datos',label:'Mis datos',icon:Database,content:<MyDataSettings signedIn={signedIn}/>},{id:'cuenta',label:'Cuenta',icon:UserRound,content:<AccountSettings account={account??null} onChanged={setAccount} onGuide={()=>setGuide(true)}/>}]}/>}
 {tab==='agenda'&&<Agenda items={visibleItems} date={date} onSelect={D} signedIn={signedIn} busy={busy} summary={gradeSummary} mutate={mutate} onAdd={add} onEdit={F} onReload={load} onMove={moveItem} onFocus={item=>focus.show({subject:item.subject,title:item.title})}/>}
 {tab==='biblioteca'&&<LibraryScreen key={libraryKey} target={libraryTarget} signedIn={signedIn} busy={busy} allowed={allowed} progress={progress} mutate={mutate} onHelp={H} paused={!!help} onError={E}/>}
 <div hidden={tab!=='calculadora'} className="calc-screen"><PauCalculator track={bachTrack} allowed={allowed} fromNotes={secondSummary?{second:secondSummary.second,bach:secondSummary.bach}:null} saved={savedScenario}/></div>
 {tab==='notas'&&<Grades allowed={allowed} firstAllowed={firstAllowed} course={course} data={grades} busy={busy} mutate={mutate} agenda={items} pauScenario={savedScenario}/>}
 {tab==='profesor'&&<AskScreen signedIn={signedIn} onOpenExercise={openExercise} openId={askOpen}/>}
 {tab==='plan'&&<StudyPlanScreen signedIn={signedIn} subjectIds={courseSubjects} course={course} onOpenExercise={openExercise} onAgendaChanged={()=>void load()}/>}
 {account?.welcome==='data'&&<WelcomeData initialName={account.name} onSaved={()=>{setAccount({...account,welcome:'guide'});void load();}}/>}
 {(account?.welcome==='guide'||guide)&&<Guide notifications={notifications} onClose={closeGuide}/>}
 {focus.open&&<FocusScreen focus={focus} subjectIds={courseSubjects} week={focusWeek}/>}
 {help&&<ExerciseHelp subject={help.subject} exercise={help} onClose={()=>H(null)} onContinue={continueInChat}/>}
 {editing&&<div className="overlay"><section className="modal" role="dialog" aria-modal="true" aria-label="Editar bloque"><button className="close icon" aria-label="Cerrar" onClick={()=>F(null)}><X/></button><h2>{editing.id?'Editar bloque':'Añadir bloque'}</h2><form onSubmit={async e=>{e.preventDefault();const {id,title,date,subject,start,end,notes,kind,endDate}=editing;if(await mutate({action:'save',entry:{id,title,date,subject,start,end,notes,kind,endDate:endDate||''}}))F(null);}}><label>Título<input required value={editing.title||''} onChange={e=>F({...editing,title:e.target.value})}/></label><div className="form-grid"><label>Asignatura<select value={editing.subject} onChange={e=>F({...editing,subject:e.target.value})}>{Object.entries(subjects).filter(([s])=>s==='general'||courseSubjects.includes(s)||s===editing.subject).map(([s,v])=><option key={s} value={s}>{v}</option>)}</select></label><label>Tipo<select value={editing.kind} onChange={e=>F({...editing,kind:e.target.value})}><option value="study">Estudio</option><option value="exam">Examen</option><option value="task">Tarea</option><option value="personal">Personal</option></select></label><label>Fecha<input type="date" required value={editing.date} onChange={e=>F({...editing,date:e.target.value})}/></label><label>Último día (opcional)<input type="date" min={editing.date} value={editing.endDate||''} onChange={e=>F({...editing,endDate:e.target.value})}/></label><label>Inicio<input type="time" value={editing.start} onChange={e=>F({...editing,start:e.target.value})}/></label><label>Final<input type="time" value={editing.end} onChange={e=>F({...editing,end:e.target.value})}/></label></div><label>Notas<textarea value={editing.notes||''} onChange={e=>F({...editing,notes:e.target.value})}/></label><p className="smallprint">Deja ambas horas vacías para un evento sin hora. Se guarda solo en NORTE.</p><div className="actions">{editing.id&&<ConfirmButton className="danger" label="Eliminar" question="¿Eliminar este bloque?" disabled={busy} onConfirm={async()=>{if(await mutate({action:'delete',id:editing.id}))F(null);}}/>}<button className="primary" disabled={busy||!signedIn}>{busy?'Guardando…':'Guardar'}</button></div></form></section></div>}
 </main></div>;
}
