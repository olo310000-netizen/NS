/**
 * Pinta las respuestas de la IA: markdown (src/lib/ai/markdown.ts) y fórmulas con KaTeX.
 * KaTeX (web/katex/, copiado de node_modules al compilar) se carga la primera vez que hay
 * una fórmula; mientras, la fórmula se ve en texto.
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import type katexModule from 'katex';
import { parseMarkdown, type Block, type Inline } from '../lib/ai/markdown';

type Katex = typeof katexModule;

let katex: Katex | null = null;
let loading: Promise<Katex> | null = null;

function loadKatex(): Promise<Katex> {
  loading ??= new Promise<Katex>((resolve, reject) => {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/katex/katex.min.css';
    document.head.appendChild(style);
    const script = document.createElement('script');
    script.src = '/katex/katex.min.js';
    script.onload = () => {
      katex = (window as unknown as { katex: Katex }).katex;
      resolve(katex);
    };
    script.onerror = () => {
      loading = null;
      reject(new Error('No se pudo cargar KaTeX'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

function useKatex(): Katex | null {
  const [loaded, setLoaded] = useState(katex);
  useEffect(() => {
    if (!loaded) loadKatex().then(setLoaded, () => {});
  }, [loaded]);
  return loaded;
}

/** Funciones con su nombre en español (sen, tg…), que KaTeX no trae. */
const MACROS = {
  '\\sen': '\\operatorname{sen}',
  '\\tg': '\\operatorname{tg}',
  '\\cotg': '\\operatorname{cotg}',
  '\\cosec': '\\operatorname{cosec}',
  '\\arcsen': '\\operatorname{arcsen}',
  '\\arctg': '\\operatorname{arctg}',
};

// Mientras llega la respuesta se vuelve a pintar muchas veces: se guardan las fórmulas ya hechas.
const rendered = new Map<string, string>();

function MathView({ tex, display }: { tex: string; display: boolean }) {
  const ready = useKatex();
  const key = (display ? 'D' : 'I') + tex;
  let html = rendered.get(key);
  if (!html && ready) {
    html = ready.renderToString(tex, { displayMode: display, throwOnError: false, strict: 'ignore', macros: { ...MACROS } });
    if (rendered.size > 500) rendered.clear();
    rendered.set(key, html);
  }
  if (!html) return <code className="math-raw">{tex}</code>;
  return <span className={display ? 'math-display' : 'math-inline'} dangerouslySetInnerHTML={{ __html: html }} />;
}

function inlines(nodes: Inline[]): ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'text':
        return <Fragment key={i}>{node.text}</Fragment>;
      case 'br':
        return <br key={i} />;
      case 'strong':
        return <strong key={i}>{inlines(node.children)}</strong>;
      case 'em':
        return <em key={i}>{inlines(node.children)}</em>;
      case 'code':
        return <code key={i}>{node.text}</code>;
      case 'math':
        return <MathView key={i} tex={node.tex} display={node.display} />;
    }
  });
}

function blocks(list: Block[]): ReactNode {
  return list.map((block, i) => {
    switch (block.type) {
      case 'paragraph':
        return <p key={i}>{inlines(block.children)}</p>;
      case 'heading': {
        const Tag = block.level <= 2 ? 'h3' : 'h4';
        return <Tag key={i}>{inlines(block.children)}</Tag>;
      }
      case 'list': {
        const items = block.items.map((item, j) => <li key={j}>{blocks(item)}</li>);
        return block.ordered ? (
          <ol key={i} start={block.start}>
            {items}
          </ol>
        ) : (
          <ul key={i}>{items}</ul>
        );
      }
      case 'math':
        return block.open ? (
          <pre key={i} className="math-raw">
            {block.tex}
          </pre>
        ) : (
          <div key={i} className="math-block">
            <MathView tex={block.tex} display />
          </div>
        );
      case 'code':
        return (
          <pre key={i}>
            <code>{block.text}</code>
          </pre>
        );
      case 'quote':
        return <blockquote key={i}>{blocks(block.children)}</blockquote>;
      case 'table':
        return (
          <div key={i} className="md-table">
            <table>
              <thead>
                <tr>
                  {block.head.map((cell, j) => (
                    <th key={j}>{inlines(cell)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, j) => (
                  <tr key={j}>
                    {row.map((cell, k) => (
                      <td key={k}>{inlines(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'hr':
        return <hr key={i} />;
    }
  });
}

export function Markdown({ text }: { text: string }) {
  const tree = useMemo(() => parseMarkdown(text), [text]);
  return <div className="md">{blocks(tree)}</div>;
}
