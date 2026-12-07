/**
 * Utilitas CSV kecil untuk impor bahan/produk.
 *
 * Mendukung delimiter `;` (Excel Indonesia) dan `,` (umum), field berkutip,
 * serta angka desimal koma. Header dinormalisasi menjadi huruf kecil dengan
 * spasi diganti underscore agar mudah dicocokkan.
 */

export type ParsedCsv = {
  headers: string[];
  rows: Record<string, string>[];
};

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function detectDelimiter(headerLine: string): string {
  const semicolons = splitCsvLine(headerLine, ";").length;
  const commas = splitCsvLine(headerLine, ",").length;
  return semicolons >= commas ? ";" : ",";
}

export function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

export function parseCsvText(text: string): ParsedCsv {
  const cleaned = text.replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r\n|\n|\r/).filter((line) => line.trim() !== "");

  if (lines.length === 0) return { headers: [], rows: [] };

  const delimiter = detectDelimiter(lines[0]);
  const headers = splitCsvLine(lines[0], delimiter).map(normalizeHeader);

  const rows = lines.slice(1).map((line) => {
    const cells = splitCsvLine(line, delimiter);
    const row: Record<string, string> = {};
    headers.forEach((header, index) => {
      row[header] = (cells[index] ?? "").trim();
    });
    return row;
  });

  return { headers, rows };
}

/**
 * Ubah teks angka (termasuk format Indonesia "1.250,50" atau "0,5") menjadi
 * number. Mengembalikan NaN bila tidak valid.
 */
export function csvNumber(raw: string | undefined): number {
  if (raw === undefined) return Number.NaN;
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!/^[\d.,-]+$/.test(cleaned)) return Number.NaN;

  let normalized: string;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(",")) {
    normalized = cleaned.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }

  return Number(normalized);
}

export function buildCsv(
  headers: string[],
  rows: Array<Array<string | number>>
): string {
  const escapeCell = (value: string | number) => {
    const text = String(value);
    return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFF${[headers, ...rows]
    .map((row) => row.map(escapeCell).join(";"))
    .join("\n")}\n`;
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function pickField(
  row: Record<string, string>,
  names: string[]
): string | undefined {
  for (const name of names) {
    const value = row[name];
    if (value !== undefined && value !== "") return value;
  }
  return undefined;
}

export function parseAktif(raw: string | undefined): boolean {
  if (raw === undefined) return true;
  const v = raw.trim().toLowerCase();
  if (v === "" || v === "ya" || v === "1" || v === "true" || v === "aktif") {
    return true;
  }
  if (v === "tidak" || v === "0" || v === "false" || v === "nonaktif") {
    return false;
  }
  return true;
}
