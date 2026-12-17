export type CsvCell = string | number | boolean | null | undefined | Date;

/**
 * RFC 4180 CSV rendering (CRLF line endings, quoted when needed).
 * String cells starting with =, +, -, @, tab or CR are prefix-quoted with a
 * single quote so spreadsheet formula injection cannot trigger on open.
 */
export function formatCsvCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return cell.toISOString();
  if (typeof cell === "boolean") return cell ? "true" : "false";
  if (typeof cell === "number") return String(cell);

  const guarded = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [
    headers.map(formatCsvCell).join(","),
    ...rows.map((row) => row.map(formatCsvCell).join(",")),
  ];
  return lines.join("\r\n");
}
