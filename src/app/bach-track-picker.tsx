'use client';
import {useState} from 'react';
import {bachTracks,bachTrackLabels,type BachTrack} from '../lib/bach-track';

export default function BachTrackPicker({busy,onSave}:{busy:boolean;onSave:(value:BachTrack|'skipped')=>void}) {
  const [choice,choose]=useState<BachTrack|''>('');
  return <form className="panel track-picker" aria-labelledby="bach-track-title" onSubmit={event=>{
    event.preventDefault();
    if(choice&&!busy)onSave(choice);
  }}>
    <h2 id="bach-track-title">¿Qué itinerario de Bachillerato haces?</h2>
    <p>Opcional. Solo se guarda en tu cuenta.</p>
    <div className="track-picker-actions">
      <select aria-label="Itinerario de Bachillerato" disabled={busy} value={choice} onChange={event=>choose(event.target.value as BachTrack|'')}>
        <option value="">Elige un itinerario</option>
        {bachTracks.map(track=><option key={track} value={track}>{bachTrackLabels[track]}</option>)}
      </select>
      <button type="submit" className="primary" disabled={!choice||busy}>Guardar</button>
      <button type="button" className="text-button" disabled={busy} onClick={()=>onSave('skipped')}>Ahora no</button>
    </div>
  </form>;
}
