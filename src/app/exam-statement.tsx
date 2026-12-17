/**
 * Enunciado transcrito con aspecto de examen de la PAU: cabecera con su puntuación, apartados con
 * la suya a la derecha, fórmulas (KaTeX) y tablas con Markdown, y las imágenes del original donde
 * hay figuras (siempre en Arte y Dibujo). Las piezas salen de src/lib/exam-text.ts.
 */
import { useMemo } from 'react';
import { parseExamText, needsImage } from '../lib/exam-text';
import { Markdown } from './ai-markdown';

export function ExamStatement({ text, subject, images, alt }: { text: string; subject: string; images: string[]; alt: string }) {
  const exam = useMemo(() => parseExamText(text), [text]);
  const pictures = needsImage(subject, text) ? images : [];
  const firstFigure = exam.pieces.findIndex(piece => piece.type === 'figure');
  const gallery = (
    <div className="exam-images">
      {pictures.map(src => (
        <img key={src} src={src} alt={alt} loading="lazy" />
      ))}
    </div>
  );
  return (
    <div className="exam-paper">
      {exam.pieces.map((piece, i) => {
        switch (piece.type) {
          case 'note':
            return (
              <p key={i} className="exam-note">
                {piece.text}
              </p>
            );
          case 'heading':
            return (
              <div key={i} className="exam-heading">
                <strong>{piece.label}</strong>
                {piece.points && <span className="exam-points">{piece.points}</span>}
              </div>
            );
          case 'body':
            return <Markdown key={i} text={piece.text} />;
          case 'part':
            return (
              <div key={i} className="exam-part">
                <strong className="exam-part-label">{piece.label}</strong>
                <Markdown text={piece.text} />
                {piece.points && <span className="exam-points">{piece.points}</span>}
              </div>
            );
          case 'figure':
            // La imagen del original, una vez, en el sitio de la primera figura; sin imagen, su descripción.
            if (pictures.length) return i === firstFigure ? <figure key={i}>{gallery}</figure> : null;
            return (
              <figure key={i} className="exam-figure-text">
                <figcaption>
                  <Markdown text={'Figura: ' + piece.text} />
                </figcaption>
              </figure>
            );
        }
      })}
      {firstFigure < 0 && pictures.length > 0 && gallery}
      {exam.instructions && (
        <details className="exam-instructions">
          <summary>Instrucciones del examen</summary>
          <Markdown text={exam.instructions} />
        </details>
      )}
    </div>
  );
}
