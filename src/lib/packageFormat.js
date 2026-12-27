const ID_CURRENCY_FORMATTER = new Intl.NumberFormat('id-ID');

/**
 * Memformat label harga / skema cicilan paket secara aman:
 * - Jika hanya berisi digit angka (mis. "500000"), format otomatis ke "Rp 500.000".
 * - Jika diawali angka diikuti teks (mis. "300.000 per bulan" atau "500000 / paket"),
 *   tambahkan awalan "Rp " secara otomatis (dan format angka murni bila belum bertitik).
 * - Jika sudah diawali "Rp" atau teks kustom lain, tampilkan apa adanya.
 */
export function formatPackagePriceLabel(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return '';
  }

  const trimmed = String(value).trim();
  if (!trimmed) {
    return '';
  }

  if (/^\d+$/.test(trimmed)) {
    const numeric = Number(trimmed);
    if (Number.isSafeInteger(numeric)) {
      return `Rp ${ID_CURRENCY_FORMATTER.format(numeric)}`;
    }
  }

  const leadingNumberMatch = trimmed.match(/^(\d+(?:[.,]\d+)*)(.*)$/);
  if (leadingNumberMatch) {
    const [, rawNumber, remainder] = leadingNumberMatch;
    if (/^\d+$/.test(rawNumber)) {
      const numeric = Number(rawNumber);
      if (Number.isSafeInteger(numeric)) {
        return `Rp ${ID_CURRENCY_FORMATTER.format(numeric)}${remainder}`;
      }
    }
    return `Rp ${trimmed}`;
  }

  return trimmed;
}

function isSubheadingLine(line) {
  if (!line || line.length > 140) {
    return false;
  }
  return /[?:]$/.test(line);
}

function parseListItem(rawText) {
  const cleaned = String(rawText || '').trim();
  const dashMatch = cleaned.match(/^(.+?)\s+—\s+(.+)$/);
  if (dashMatch) {
    const title = dashMatch[1].trim();
    const detail = dashMatch[2].trim();
    if (title && detail) {
      return { title, detail };
    }
  }
  return { title: '', detail: cleaned };
}

/**
 * Memecah teks body paket / promo menjadi blok terstruktur secara aman tanpa HTML mentah:
 * - `subheading`: baris pertanyaan/pengantar daftar berakhiran `?` atau `:`.
 * - `list`: item berawalan `- `, `• `, atau `✅` (termasuk beberapa `✅` dalam satu baris),
 *   dengan pemisahan otomatis `Judul — Penjelasan` untuk penebalan judul.
 * - `location`: baris catatan lokasi/kontak bawah berawalan `📍`.
 * - `text`: paragraf biasa dengan jeda baris terjaga.
 */
export function parsePackageBodyBlocks(body) {
  if (typeof body !== 'string') {
    return [];
  }

  const normalized = body.replace(/\r\n?/g, '\n');
  if (!normalized.trim()) {
    return [];
  }

  const lines = normalized.split('\n');
  const blocks = [];
  let textLines = [];
  let listItems = [];
  let locationLines = [];

  const flushText = () => {
    if (textLines.length > 0) {
      blocks.push({ type: 'text', text: textLines.join('\n') });
      textLines = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: 'list', items: listItems });
      listItems = [];
    }
  };

  const flushLocation = () => {
    if (locationLines.length > 0) {
      blocks.push({ type: 'location', text: locationLines.join('\n') });
      locationLines = [];
    }
  };

  const pushTextOrSubheading = (line) => {
    if (!line) return;
    flushList();
    flushLocation();
    if (isSubheadingLine(line)) {
      flushText();
      blocks.push({ type: 'subheading', text: line });
    } else {
      textLines.push(line);
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushText();
      flushList();
      flushLocation();
      continue;
    }

    if (trimmed.startsWith('📍')) {
      flushText();
      flushList();
      locationLines.push(trimmed);
      continue;
    }

    if (trimmed.includes('✅')) {
      const checkParts = trimmed.split('✅');
      const leading = checkParts[0].trim();
      if (leading) {
        pushTextOrSubheading(leading);
      }

      flushText();
      flushLocation();

      for (const part of checkParts.slice(1)) {
        const cleanPart = part.trim();
        if (!cleanPart) continue;

        const pinIdx = cleanPart.indexOf('📍');
        if (pinIdx !== -1) {
          const beforePin = cleanPart.slice(0, pinIdx).trim();
          const fromPin = cleanPart.slice(pinIdx).trim();
          if (beforePin) {
            listItems.push(parseListItem(beforePin));
          }
          flushList();
          if (fromPin) {
            locationLines.push(fromPin);
          }
        } else {
          listItems.push(parseListItem(cleanPart));
        }
      }
      continue;
    }

    if (/^(?:-|•)\s+/.test(trimmed)) {
      flushText();
      flushLocation();
      const itemText = trimmed.replace(/^(?:-|•)\s+/, '').trim();
      if (itemText) {
        listItems.push(parseListItem(itemText));
      }
      continue;
    }

    pushTextOrSubheading(trimmed);
  }

  flushText();
  flushList();
  flushLocation();

  return blocks;
}
