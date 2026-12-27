const ID_CURRENCY_FORMATTER = new Intl.NumberFormat('id-ID');

/**
 * Memformat label harga / skema cicilan paket secara aman:
 * - Jika hanya berisi digit angka (mis. "500000"), format otomatis ke "Rp 500.000".
 * - Jika sudah berisi teks kustom (mis. "Rp 500.000 (Bisa Cicil 2x)"), tampilkan apa adanya.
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

  return trimmed;
}

/**
 * Memecah teks body paket / promo menjadi blok paragraf dan daftar poin (bullet)
 * secara berurutan tanpa HTML mentah:
 * - Baris kosong memisahkan blok paragraf/daftar.
 * - Baris diawali "- " atau "• " menjadi item daftar poin.
 * - Baris biasa berurutan digabung dengan "\n" agar jeda baris tetap terjaga.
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

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushText();
      flushList();
      continue;
    }

    if (/^(?:-|•)\s+/.test(trimmed)) {
      flushText();
      const itemText = trimmed.replace(/^(?:-|•)\s+/, '').trim();
      if (itemText) {
        listItems.push(itemText);
      }
      continue;
    }

    flushList();
    textLines.push(trimmed);
  }

  flushText();
  flushList();

  return blocks;
}
