import { parsePackageBodyBlocks } from '../lib/packageFormat';

/**
 * Merender teks rincian paket / pesan promo multi-baris, sub-judul, daftar poin,
 * dan catatan lokasi/kontak secara aman tanpa dangerouslySetInnerHTML dan tanpa
 * pemotongan teks (tanpa line-clamp / truncate).
 */
export default function PackageBodyText({
  body,
  className = '',
  textClassName = 'text-sm text-slate-600 leading-relaxed',
  listClassName = 'text-sm text-slate-700 leading-relaxed',
}) {
  const blocks = parsePackageBodyBlocks(body);
  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-2.5 ${className}`.trim()}>
      {blocks.map((block, idx) => {
        if (block.type === 'subheading') {
          return (
            <p
              key={idx}
              className={`${textClassName} font-semibold text-navy-primary break-words`}
            >
              {block.text}
            </p>
          );
        }

        if (block.type === 'list') {
          return (
            <ul key={idx} className={`space-y-2 ${listClassName}`}>
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="text-cta-terracotta font-bold leading-relaxed shrink-0"
                  >
                    •
                  </span>
                  <span className="min-w-0 break-words">
                    {item.title ? (
                      <>
                        <strong className="font-semibold text-navy-primary">
                          {item.title}
                        </strong>
                        {' — '}
                        {item.detail}
                      </>
                    ) : (
                      item.detail
                    )}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'location') {
          return (
            <p
              key={idx}
              className={`${textClassName} whitespace-pre-line break-words pt-2.5 mt-3 border-t border-warm-border/80 text-slate-600`}
            >
              {block.text}
            </p>
          );
        }

        return (
          <p key={idx} className={`${textClassName} whitespace-pre-line break-words`}>
            {block.text}
          </p>
        );
      })}
    </div>
  );
}
