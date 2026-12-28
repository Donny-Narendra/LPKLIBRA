import { Fragment } from 'react';
import { parseInlineTokens, parseMarkdownBlocks } from '../lib/markdownText';

function renderInlineNodes(tokens, keyPrefix) {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-slate-900">
            {renderInlineNodes(token.children, `${key}-s`)}
          </strong>
        );
      case 'em':
        return (
          <em key={key} className="italic">
            {renderInlineNodes(token.children, `${key}-e`)}
          </em>
        );
      case 'code':
        return (
          <code
            key={key}
            className="font-mono text-[0.9em] bg-warm-alt text-navy-primary px-1.5 py-0.5 rounded border border-warm-border"
          >
            {token.value}
          </code>
        );
      case 'link':
        return token.external ? (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-cta-terracotta underline decoration-cta-terracotta/40 hover:text-cta-terracottaDark transition"
          >
            {token.label}
          </a>
        ) : (
          <a
            key={key}
            href={token.href}
            className="font-medium text-navy-primary underline decoration-navy-primary/40 hover:text-cta-terracotta transition"
          >
            {token.label}
          </a>
        );
      case 'text':
      default:
        return <Fragment key={key}>{token.value}</Fragment>;
    }
  });
}

function InlineMarkdown({ text, keyPrefix }) {
  const tokens = parseInlineTokens(text);
  return <>{renderInlineNodes(tokens, keyPrefix)}</>;
}

/**
 * Renderer Markdown aman berbasis React murni (TANPA dangerouslySetInnerHTML).
 * Mendukung heading (#/## -> h2, ### -> h3, #### -> h4), daftar poin, daftar bernomor,
 * kutipan bergaya Warm Tech-Education, tabel responsif, garis pemisah, dan format inline.
 */
export default function MarkdownRenderer({
  content,
  className = '',
  compact = false,
}) {
  const blocks = parseMarkdownBlocks(content);
  if (blocks.length === 0) return null;

  const h2Class = compact
    ? 'font-display text-base sm:text-lg font-bold text-slate-900 mt-4 mb-2 leading-snug'
    : 'font-display text-xl sm:text-2xl font-bold text-slate-900 mt-7 mb-3 leading-snug';
  const h3Class = compact
    ? 'font-display text-sm sm:text-base font-semibold text-slate-900 mt-3 mb-1.5 leading-snug'
    : 'font-display text-lg sm:text-xl font-semibold text-slate-900 mt-5 mb-2';
  const h4Class = compact
    ? 'font-display text-sm font-semibold text-slate-800 mt-3 mb-1'
    : 'font-display text-base font-semibold text-slate-800 mt-4 mb-1.5';
  const pClass = compact
    ? 'text-slate-700 leading-relaxed mb-2.5 last:mb-0'
    : 'text-slate-700 leading-relaxed mb-4 last:mb-0';
  const listClass = compact
    ? 'space-y-1.5 my-2.5 pl-5 text-slate-700 leading-relaxed'
    : 'space-y-2 my-3 pl-5 text-slate-700 leading-relaxed';

  return (
    <div className={className}>
      {blocks.map((block, idx) => {
        const blockKey = `md-b-${idx}`;

        if (block.type === 'heading') {
          if (block.level === 2) {
            return (
              <h2 key={blockKey} className={h2Class}>
                <InlineMarkdown text={block.text} keyPrefix={blockKey} />
              </h2>
            );
          }
          if (block.level === 3) {
            return (
              <h3 key={blockKey} className={h3Class}>
                <InlineMarkdown text={block.text} keyPrefix={blockKey} />
              </h3>
            );
          }
          return (
            <h4 key={blockKey} className={h4Class}>
              <InlineMarkdown text={block.text} keyPrefix={blockKey} />
            </h4>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={blockKey} className={`${listClass} list-disc`}>
              {block.items.map((item, itemIdx) => (
                <li key={`${blockKey}-li-${itemIdx}`}>
                  <InlineMarkdown
                    text={item}
                    keyPrefix={`${blockKey}-li-${itemIdx}`}
                  />
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={blockKey} className={`${listClass} list-decimal`}>
              {block.items.map((item, itemIdx) => (
                <li key={`${blockKey}-li-${itemIdx}`}>
                  <InlineMarkdown
                    text={item}
                    keyPrefix={`${blockKey}-li-${itemIdx}`}
                  />
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={blockKey}
              className="border-l-4 border-cta-terracotta bg-warm-canvas px-4 py-3 my-4 rounded-r-xl text-slate-700 leading-relaxed space-y-1.5"
            >
              {block.lines.map((line, lineIdx) => (
                <p key={`${blockKey}-q-${lineIdx}`} className="italic">
                  <InlineMarkdown
                    text={line}
                    keyPrefix={`${blockKey}-q-${lineIdx}`}
                  />
                </p>
              ))}
            </blockquote>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={blockKey}
              className="my-4 overflow-x-auto rounded-xl border border-warm-border bg-white"
            >
              <table className="min-w-full text-left text-xs sm:text-sm border-collapse">
                <thead className="bg-warm-alt text-navy-primary">
                  <tr>
                    {block.headers.map((header, hIdx) => (
                      <th
                        key={`${blockKey}-th-${hIdx}`}
                        className="px-3.5 py-2.5 font-semibold border-b border-warm-border whitespace-nowrap"
                      >
                        <InlineMarkdown
                          text={header}
                          keyPrefix={`${blockKey}-th-${hIdx}`}
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-warm-border/70 text-slate-700">
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={`${blockKey}-tr-${rIdx}`}
                      className="hover:bg-warm-canvas/60"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={`${blockKey}-td-${rIdx}-${cIdx}`}
                          className="px-3.5 py-2.5 align-top"
                        >
                          <InlineMarkdown
                            text={cell}
                            keyPrefix={`${blockKey}-td-${rIdx}-${cIdx}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'hr') {
          return <hr key={blockKey} className="my-6 border-slate-200" />;
        }

        return (
          <p key={blockKey} className={pClass}>
            <InlineMarkdown text={block.text} keyPrefix={blockKey} />
          </p>
        );
      })}
    </div>
  );
}
