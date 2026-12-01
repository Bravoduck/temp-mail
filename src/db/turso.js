export function tursoValue(v) {
  if (v === null || v === undefined) return { type: "null" };
  if (typeof v === "number") return Number.isInteger(v) ? { type: "integer", value: String(v) } : { type: "float", value: v };
  if (typeof v === "bigint") return { type: "integer", value: String(v) };
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) {
    const bytes = v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return { type: "blob", value: btoa(bin) };
  }
  if (typeof v === "boolean") return { type: "integer", value: v ? "1" : "0" };
  return { type: "text", value: String(v) };
}

export function tursoCell(cell) {
  if (!cell || cell.type === "null") return null;
  if (cell.type === "integer") return Number(cell.value);
  if (cell.type === "float") return cell.value;
  if (cell.type === "blob") {
    const bin = atob(cell.value || "");
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  return cell.value;
}

export function createTursoDb(url, authToken) {
  const base = String(url).replace(/^libsql:\/\//, "https://").replace(/\/+$/, "");
  async function pipeline(stmts) {
    const requests = stmts.map((s) => ({ type: "execute", stmt: { sql: s.sql, args: (s.params || []).map(tursoValue) } }));
    requests.push({ type: "close" });
    const res = await fetch(base + "/v2/pipeline", {
      method: "POST",
      headers: { Authorization: "Bearer " + authToken, "Content-Type": "application/json" },
      body: JSON.stringify({ requests })
    });
    if (!res.ok) throw new Error("Turso request failed (" + res.status + "): " + (await res.text()).slice(0, 200));
    const data = await res.json();
    return (data && data.results) || [];
  }
  function rowsOf(result) {
    const cols = (result.cols || []).map((c) => c.name);
    return (result.rows || []).map((row) => {
      const obj = {};
      cols.forEach((name, i) => { obj[name] = tursoCell(row[i]); });
      return obj;
    });
  }
  function metaOf(result) {
    return { changes: result.affected_row_count || 0, last_row_id: result.last_insert_rowid ? Number(result.last_insert_rowid) : null, rows_read: result.rows_read || 0, rows_written: result.rows_written || 0 };
  }
  async function execute(sql, params) {
    const items = await pipeline([{ sql, params }]);
    const item = items[0];
    if (!item || item.type === "error") throw new Error("Turso error: " + ((item && item.error && item.error.message) || "empty response"));
    return item.response.result;
  }
  async function executeBatch(stmts) {
    const items = await pipeline(stmts);
    return stmts.map((_, i) => {
      const item = items[i];
      if (!item || item.type === "error") return { success: false, error: (item && item.error && item.error.message) || "empty response", results: [], meta: {} };
      const result = item.response.result;
      return { success: true, error: "", results: rowsOf(result), meta: metaOf(result) };
    });
  }
  class Stmt {
    constructor(sql, params) { this.sql = sql; this.params = params || []; }
    bind(...params) { return new Stmt(this.sql, params); }
    async run() {
      const r = await execute(this.sql, this.params);
      return { success: true, results: [], meta: metaOf(r) };
    }
    async first() {
      const rows = await this._rows();
      return rows.length ? rows[0] : null;
    }
    async all() {
      const rows = await this._rows();
      return { success: true, results: rows, meta: {} };
    }
    async _rows() {
      const r = await execute(this.sql, this.params);
      return rowsOf(r);
    }
  }
  return {
    prepare(sql) { return new Stmt(sql); },
    async batch(stmts) {
      const out = await executeBatch(stmts.map((s) => ({ sql: s.sql, params: s.params })));
      const failed = out.find((r) => !r.success);
      if (failed) throw new Error("Turso error: " + failed.error);
      return out;
    },
    async batchLenient(stmts) {
      return await executeBatch(stmts.map((s) => ({ sql: s.sql, params: s.params })));
    }
  };
}

export function applyTursoDb(env) {
  if (env && env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) {
    return Object.assign({}, env, { DB: createTursoDb(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN) });
  }
  return env;
}

export async function dbBatch(env, items) {
  if (env.DB && typeof env.DB.batch === "function") {
    return await env.DB.batch(items.map((it) => it.stmt));
  }
  const out = [];
  for (const it of items) {
    if (it.kind === "rows") {
      const r = await it.stmt.all();
      out.push({ success: true, error: "", results: r.results || [], meta: r.meta || {} });
    } else {
      const r = await it.stmt.run();
      out.push({ success: true, error: "", results: [], meta: r.meta || {} });
    }
  }
  return out;
}

