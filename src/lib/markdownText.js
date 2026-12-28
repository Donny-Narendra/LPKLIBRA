/**
 * Parser dan helper Markdown ringan tanpa dependensi eksternal.
 * Aman untuk sisi klien (React) maupun sisi Edge (Cloudflare Pages Functions).
 *
 * - Memetakan `# ` dan `## ` ke level 2 (`<h2>`) demi aturan SEO 1 `<h1>` per halaman.
 * - Validasi ketat URL tautan inline: hanya izinkan `https://`, `http://`, atau `/`.
 * - Menyediakan `stripMarkdown(text)` untuk cuplikan kartu & meta deskripsi bersih.
 */

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*$/;
const HR_RE = /^\s*(?:---+|\*\*\*+|___+)\s*$/;
const UL_ITEM_RE = /^\s*(?:[-*•]|✅)\s+(.+)$/;
const OL_ITEM_RE = /^\s*\d+\.\s+(.+)$/;
const BLOCKQUOTE_RE = /^\s*>\s?(.*)$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{3,}:?(?:\s*\|\s*:?-{3,}:?)*\s*\|?\s*$/;

/**
 * Validasi ketat URL tautan Markdown: hanya izinkan `https://`, `http://`, atau path relatif `/`.
 * Menolak `javascript:`, `data:`, `vbscript:`, protocol-relative `//`, dan skema berbahaya lainnya.
 */
export function isSafeMarkdownUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return false;
  }

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.startsWith('/\\');
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableStart(lines, index) {
  if (index + 1 >= lines.length) return false;
  const headerLine = lines[index];
  const sepLine = lines[index + 1];
  if (!headerLine || !sepLine) return false;
  if (!headerLine.includes('|')) return false;
  if (!TABLE_SEP_RE.test(sepLine)) return false;
  if (!sepLine.includes('|') && !sepLine.trim().startsWith('-')) return false;
  const headerCells = splitTableRow(headerLine);
  const sepCells = splitTableRow(sepLine);
  return headerCells.length > 0 && sepCells.length > 0;
}

function isBlockStart(lines, index) {
  const line = lines[index];
  if (line === undefined) return true;
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (HR_RE.test(line)) return true;
  if (HEADING_RE.test(trimmed)) return true;
  if (UL_ITEM_RE.test(line)) return true;
  if (OL_ITEM_RE.test(line)) return true;
  if (BLOCKQUOTE_RE.test(line)) return true;
  if (isTableStart(lines, index)) return true;
  return false;
}

/**
 * Mengurai teks Markdown menjadi daftar blok terstruktur.
 */
export function parseMarkdownBlocks(rawText) {
  if (rawText == null) return [];
  const source = Array.isArray(rawText) ? rawText.join('\n\n') : String(rawText);
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.trim()) return [];

  const lines = normalized.split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Garis pemisah (---)
    if (HR_RE.test(line)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // 2. Heading (# / ## -> h2, ### -> h3, ####+ -> h4)
    const headingMatch = trimmed.match(HEADING_RE);
    if (headingMatch) {
      const hashLen = headingMatch[1].length;
      const level = hashLen <= 2 ? 2 : hashLen === 3 ? 3 : 4;
      blocks.push({
        type: 'heading',
        level,
        text: headingMatch[2].trim(),
      });
      i += 1;
      continue;
    }

    // 3. Tabel Markdown
    if (isTableStart(lines, i)) {
      const headers = splitTableRow(lines[i]);
      i += 2; // Lewati baris header & separator
      const rows = [];
      while (i < lines.length) {
        const rowLine = lines[i];
        if (!rowLine || !rowLine.trim() || !rowLine.includes('|')) {
          break;
        }
        const cells = splitTableRow(rowLine);
        while (cells.length < headers.length) {
          cells.push('');
        }
        rows.push(cells.slice(0, headers.length));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // 4. Kutipan (> ...)
    if (BLOCKQUOTE_RE.test(line)) {
      const quoteLines = [];
      while (i < lines.length && BLOCKQUOTE_RE.test(lines[i])) {
        const match = lines[i].match(BLOCKQUOTE_RE);
        const content = (match?.[1] || '').trim();
        if (content) {
          quoteLines.push(content);
        }
        i += 1;
      }
      if (quoteLines.length > 0) {
        blocks.push({ type: 'blockquote', lines: quoteLines });
      }
      continue;
    }

    // 5. Daftar poin (-, *, •, ✅)
    if (UL_ITEM_RE.test(line)) {
      const items = [];
      while (i < lines.length && UL_ITEM_RE.test(lines[i])) {
        const match = lines[i].match(UL_ITEM_RE);
        if (match?.[1]) {
          items.push(match[1].trim());
        }
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: 'ul', items });
      }
      continue;
    }

    // 6. Daftar bernomor (1. 2. dst.)
    if (OL_ITEM_RE.test(line)) {
      const items = [];
      while (i < lines.length && OL_ITEM_RE.test(lines[i])) {
        const match = lines[i].match(OL_ITEM_RE);
        if (match?.[1]) {
          items.push(match[1].trim());
        }
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: 'ol', items });
      }
      continue;
    }

    // 7. Paragraf biasa
    const paraLines = [];
    while (i < lines.length && !isBlockStart(lines, i)) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return blocks;
}

/**
 * Tokenizer inline Markdown aman:
 * - `kode`
 * - [label](url) (hanya jika isSafeMarkdownUrl(url))
 * - **tebal**
 * - *miring*
 */
const INLINE_TOKEN_SOURCE =
  '(`[^`\\n]+`)|(\\[[^\\]\\n]+\\]\\([^)\\n]+\\))|(\\*\\*[^*\\n]+?\\*\\*)|(\\*[^*\\n]+?\\*)';

export function parseInlineTokens(text) {
  if (typeof text !== 'string' || !text) return [];
  const regex = new RegExp(INLINE_TOKEN_SOURCE, 'g');
  const tokens = [];
  let lastIndex = 0;

  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    const [full, codeToken, linkToken, strongToken, emToken] = match;
    if (codeToken) {
      tokens.push({ type: 'code', value: codeToken.slice(1, -1) });
    } else if (linkToken) {
      const linkMatch = linkToken.match(/^\[([^\]\n]+)\]\(([^)\n]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1].trim();
        const rawHref = linkMatch[2].trim();
        if (isSafeMarkdownUrl(rawHref)) {
          const external = /^https?:\/\//i.test(rawHref);
          tokens.push({
            type: 'link',
            label,
            href: rawHref,
            external,
          });
        } else {
          // Tolak skema berbahaya seperti javascript: atau data: -> tampilkan teks biasa saja.
          tokens.push({ type: 'text', value: label });
        }
      } else {
        tokens.push({ type: 'text', value: full });
      }
    } else if (strongToken) {
      const inner = strongToken.slice(2, -2);
      tokens.push({ type: 'strong', children: parseInlineTokens(inner) });
    } else if (emToken) {
      const inner = emToken.slice(1, -1);
      tokens.push({ type: 'em', children: parseInlineTokens(inner) });
    } else {
      tokens.push({ type: 'text', value: full });
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
}

/**
 * Membersihkan simbol Markdown (##, **, *, `, - , 1. , > , [label](url), | --- |)
 * untuk kebutuhan cuplikan singkat (excerpt) kartu daftar & meta deskripsi SEO.
 */
export function stripMarkdown(rawText) {
  if (rawText == null) return '';
  const source = Array.isArray(rawText) ? rawText.join(' ') : String(rawText);
  if (!source.trim()) return '';

  const lines = source
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const cleanedLines = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (HR_RE.test(line)) continue;
    if (TABLE_SEP_RE.test(line) && line.includes('-')) continue;

    let clean = trimmed
      .replace(/^#{1,6}\s+/, '')
      .replace(/\s+#+$/, '')
      .replace(/^>\s?/, '')
      .replace(/^(?:[-*•]|✅|\d+\.)\s+/, '');

    // Ganti tautan [label](url) dengan label saja
    clean = clean.replace(/\[([^\]\n]+)\]\([^)\n]+\)/g, '$1');
    // Hapus penanda kode, tebal, miring
    clean = clean
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
      .replace(/__([^_\n]+?)__/g, '$1')
      .replace(/\*([^*\n]+?)\*/g, '$1');

    // Bersihkan pemisah kolom tabel
    if (clean.includes('|')) {
      clean = clean.replace(/\|+/g, ' ');
    }

    clean = clean.replace(/\s+/g, ' ').trim();
    if (clean) {
      cleanedLines.push(clean);
    }
  }

  return cleanedLines.join(' ').replace(/\s+/g, ' ').trim();
}
