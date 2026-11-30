/**
 * Turso (libSQL) storage adapter.
 *
 * Exposes the same prepare/bind/run/first/all surface as a Cloudflare D1
 * binding, so the rest of the system talks to one database interface no
 * matter which backend is configured.
 */

function tursoValue(v) {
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

function tursoCell(cell) {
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
  async function execute(sql, params) {
    const res = await fetch(base + "/v2/pipeline", {
      method: "POST",
      headers: { Authorization: "Bearer " + authToken, "Content-Type": "application/json" },
      body: JSON.stringify({ requests: [{ type: "execute", stmt: { sql, args: params.map(tursoValue) } }, { type: "close" }] })
    });
    if (!res.ok) throw new Error("Turso request failed (" + res.status + "): " + (await res.text()).slice(0, 200));
    const data = await res.json();
    const item = data && data.results && data.results[0];
    if (!item || item.type === "error") throw new Error("Turso error: " + ((item && item.error && item.error.message) || "empty response"));
    return item.response.result;
  }
  class Stmt {
    constructor(sql, params) { this.sql = sql; this.params = params || []; }
    bind(...params) { return new Stmt(this.sql, params); }
    async run() {
      const r = await execute(this.sql, this.params);
      return { success: true, results: [], meta: { changes: r.affected_row_count || 0, last_row_id: r.last_insert_rowid ? Number(r.last_insert_rowid) : null, rows_read: r.rows_read || 0, rows_written: r.rows_written || 0 } };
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
      const cols = (r.cols || []).map((c) => c.name);
      return (r.rows || []).map((row) => {
        const obj = {};
        cols.forEach((name, i) => { obj[name] = tursoCell(row[i]); });
        return obj;
      });
    }
  }
  return { prepare(sql) { return new Stmt(sql); } };
}

/**
 * Factory for the Turso-backed database handle.
 */
export class TursoDatabase {
  static connect(url, authToken) {
    return createTursoDb(url, authToken);
  }
}
