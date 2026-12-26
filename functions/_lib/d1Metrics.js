/**
 * Wrapper pelacakan metrik baca/tulis Cloudflare D1 per request.
 * Membaca result.meta.rows_read dan result.meta.rows_written secara akurat
 * untuk dilaporkan melalui header diagnostic X-D1-Reads dan X-D1-Writes.
 */

const RAW_STMT = Symbol('rawD1Statement');

function unwrapStatement(stmt) {
  return stmt && stmt[RAW_STMT] ? stmt[RAW_STMT] : stmt;
}

function recordMeta(state, meta, { defaultReads = 0, defaultWrites = 0 } = {}) {
  if (meta && typeof meta === 'object') {
    state.reads += Number.isFinite(Number(meta.rows_read))
      ? Number(meta.rows_read)
      : defaultReads;
    state.writes += Number.isFinite(Number(meta.rows_written))
      ? Number(meta.rows_written)
      : defaultWrites;
    return;
  }
  state.reads += defaultReads;
  state.writes += defaultWrites;
}

function wrapStatement(rawStmt, state) {
  const wrapper = {
    [RAW_STMT]: rawStmt,

    bind(...values) {
      return wrapStatement(rawStmt.bind(...values), state);
    },

    async first(colName) {
      if (typeof rawStmt.all === 'function') {
        const result = await rawStmt.all();
        const rows = Array.isArray(result?.results) ? result.results : [];
        recordMeta(state, result?.meta, { defaultReads: rows.length, defaultWrites: 0 });
        const row = rows.length > 0 ? rows[0] : null;
        if (colName !== undefined) {
          return row ? (row[colName] ?? null) : null;
        }
        return row;
      }

      const row = colName !== undefined
        ? await rawStmt.first(colName)
        : await rawStmt.first();
      state.reads += row !== null && row !== undefined ? 1 : 0;
      return row;
    },

    async all() {
      const result = await rawStmt.all();
      const rows = Array.isArray(result?.results) ? result.results : [];
      recordMeta(state, result?.meta, { defaultReads: rows.length, defaultWrites: 0 });
      return result;
    },

    async run() {
      const result = await rawStmt.run();
      const fallbackWrites = Number.isFinite(Number(result?.meta?.changes))
        ? Number(result.meta.changes)
        : 0;
      recordMeta(state, result?.meta, { defaultReads: 0, defaultWrites: fallbackWrites });
      return result;
    },

    async raw(options) {
      const result = await rawStmt.raw(options);
      const rows = Array.isArray(result) ? result : [];
      state.reads += rows.length;
      return result;
    },
  };

  return wrapper;
}

/**
 * Buat tracker D1 yang membungkus instance `env.DB` (Cloudflare D1Database).
 * Mendukung pola `tracker.prepare(sql).bind(...).first()/all()/run()` dan `tracker.batch([...])`.
 */
export function createD1Tracker(db) {
  const state = { reads: 0, writes: 0 };

  function ensureDb() {
    if (!db || typeof db.prepare !== 'function') {
      throw new Error('Binding Cloudflare D1 (env.DB) tidak tersedia.');
    }
    return db;
  }

  return {
    get reads() {
      return state.reads;
    },
    get writes() {
      return state.writes;
    },

    prepare(sql) {
      return wrapStatement(ensureDb().prepare(sql), state);
    },

    async batch(statements) {
      const database = ensureDb();
      if (!Array.isArray(statements)) {
        throw new Error('Parameter batch D1 harus berupa array statement.');
      }
      if (statements.length === 0) {
        return [];
      }
      const rawStatements = statements.map(unwrapStatement);
      const results = await database.batch(rawStatements);
      if (Array.isArray(results)) {
        for (const result of results) {
          const rows = Array.isArray(result?.results) ? result.results : [];
          const fallbackWrites = Number.isFinite(Number(result?.meta?.changes))
            ? Number(result.meta.changes)
            : 0;
          recordMeta(state, result?.meta, {
            defaultReads: rows.length,
            defaultWrites: fallbackWrites,
          });
        }
      }
      return results;
    },

    async first(stmt, colName) {
      return wrapStatement(unwrapStatement(stmt), state).first(colName);
    },

    async all(stmt) {
      return wrapStatement(unwrapStatement(stmt), state).all();
    },

    async run(stmt) {
      return wrapStatement(unwrapStatement(stmt), state).run();
    },

    async exec(sql) {
      const database = ensureDb();
      if (typeof database.exec !== 'function') {
        throw new Error('Metode exec() tidak didukung pada binding D1 ini.');
      }
      return database.exec(sql);
    },

    getMetrics() {
      return { reads: state.reads, writes: state.writes };
    },

    toHeaders() {
      return {
        'X-D1-Reads': String(state.reads),
        'X-D1-Writes': String(state.writes),
      };
    },
  };
}
