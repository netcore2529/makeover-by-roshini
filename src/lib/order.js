// Moves a row "up" or "down" in a list that has a sort_order column.
// (Used for services, photos, categories, testimonials ... the arrow buttons in the admin.)
const db = require('../db');

/**
 * @param table    internal table name (never user input)
 * @param orderBy  same ORDER BY the public site uses, so arrows match what visitors see
 * @param where    optional SQL filter (e.g. only photos of one category)
 */
function moveRow(table, id, dir, { where = '1=1', params = [], orderBy = 'sort_order, id' } = {}) {
  const tx = db.transaction(() => {
    let rows = db.prepare(`SELECT id, sort_order FROM ${table} WHERE ${where} ORDER BY ${orderBy}`).all(...params);
    const i = rows.findIndex((r) => r.id === Number(id));
    const j = dir === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= rows.length) return;
    const upd = db.prepare(`UPDATE ${table} SET sort_order = ? WHERE id = ?`);
    if (rows[i].sort_order === rows[j].sort_order) {
      // equal numbers cannot be swapped - number the list 1,2,3... first (keeping the current order)
      rows.forEach((r, n) => { upd.run(n + 1, r.id); r.sort_order = n + 1; });
    }
    const a = rows[i];
    const b = rows[j];
    upd.run(b.sort_order, a.id);
    upd.run(a.sort_order, b.id);
  });
  tx();
}

/** Next number for a new row that should appear at the END of a list. */
const nextOrder = (table) => db.prepare(`SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM ${table}`).get().n;
/** Number for a new row that should appear at the TOP of a list. */
const topOrder = (table) => db.prepare(`SELECT COALESCE(MIN(sort_order), 1) - 1 AS n FROM ${table}`).get().n;

module.exports = { moveRow, nextOrder, topOrder };
