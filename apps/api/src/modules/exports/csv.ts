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

/** Parses CSV text (quotes, escaped quotes, embedded newlines, CRLF or LF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i] ?? "";
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      endField();
    } else if (char === "\r") {
      if (text[i + 1] === "\n") i += 1;
      endRow();
    } else if (char === "\n") {
      endRow();
    } else {
      field += char;
    }
  }
  if (inQuotes) throw new Error("Unterminated quoted CSV field");
  if (field.length > 0 || row.length > 0) endRow();
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

/**
 * Parses CSV text with a header row into records keyed by canonical import
 * fields (aliases: name → fullName). Unknown columns are ignored and blank
 * lines are skipped.
 */
export function parseCsvRows(text: string): Array<Record<string, string>> {
  const rows = parseCsv(text);
  const [header, ...dataRows] = rows;
  if (!header) return [];

  const aliases: Record<string, string> = {
    fullname: "fullName",
    name: "fullName",
    full_name: "fullName",
    email: "email",
    phone: "phone",
    gender: "gender",
    role: "role",
    password: "password",
  };
  const keys = header.map((h) => aliases[h.trim().toLowerCase()] ?? "");

  return dataRows.map((dataRow) => {
    const record: Record<string, string> = {};
    keys.forEach((key, index) => {
      if (key) record[key] = (dataRow[index] ?? "").trim();
    });
    return record;
  });
}

export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [
    headers.map(formatCsvCell).join(","),
    ...rows.map((row) => row.map(formatCsvCell).join(",")),
  ];
  return lines.join("\r\n");
}
