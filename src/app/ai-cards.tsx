/** Ejercicios de la Biblioteca en el chat del Profesor IA: tarjetas de una respuesta y el ejercicio de la conversación. */
import { ArrowUpRight } from 'lucide-react';
import type { ExerciseCard } from '../lib/ai/shared';
import { colors, subjects } from '../lib/subjects';
import { toneStyle } from './tone';

export type OpenExercise = (card: ExerciseCard) => void;

/** Como mucho 3 tarjetas (asignatura, año, tema y miniatura) con «Abrir en la Biblioteca». */
export function ExerciseCards({ cards, onOpen }: { cards: ExerciseCard[]; onOpen: OpenExercise }) {
  return (
    <ul className="ai-cards" aria-label="Ejercicios de la Biblioteca">
      {cards.map(card => (
        <li key={card.id} className="ai-card">
          <span className="ai-card-thumb">{card.image && <img src={card.image} alt="" loading="lazy" />}</span>
          <span className="ai-card-subject tone" style={toneStyle(colors[card.subject])}>
            {subjects[card.subject] ?? card.subject}
          </span>
          <strong>{card.number}</strong>
          <small>
            {card.year} · {card.session}
          </small>
          {card.topic && <small className="ai-card-topic">{card.topic}</small>}
          <button type="button" className="text-button" onClick={() => onOpen(card)}>
            Abrir en la Biblioteca <ArrowUpRight size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** El ejercicio de una conversación abierta con «Seguir en el chat». */
export function ExerciseStrip({ card, onOpen }: { card: ExerciseCard; onOpen: OpenExercise }) {
  return (
    <div className="ask-exercise">
      {card.image && <img src={card.image} alt="" />}
      <div>
        <span className="ai-card-subject tone" style={toneStyle(colors[card.subject])}>
          {subjects[card.subject] ?? card.subject}
        </span>
        <strong>
          {card.number} · {card.year}, {card.session}
        </strong>
      </div>
      <button type="button" className="text-button" onClick={() => onOpen(card)}>
        Abrir en la Biblioteca <ArrowUpRight size={14} />
      </button>
    </div>
  );
}
