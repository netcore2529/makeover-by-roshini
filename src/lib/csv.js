// Builds a CSV file that opens correctly in Excel (UTF-8 with BOM).
function cell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  // Stop "formula injection": a cell starting with = + - @ would run as a formula in Excel
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
function toCsv(headers, rows) {
  const lines = [headers.map(cell).join(',')];
  for (const r of rows) lines.push(r.map(cell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
module.exports = { toCsv };
