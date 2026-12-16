export type CsvCell = string | number | null | undefined;
export type CsvColumn = { key: string; label: string };

const quote = (v: CsvCell) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(columns: CsvColumn[], rows: Record<string, CsvCell>[]): string {
  const lines = [columns.map((c) => quote(c.label)), ...rows.map((r) => columns.map((c) => quote(r[c.key])))];
  return lines.map((cells) => `${cells.join(",")}\r\n`).join("");
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// The drawer and the story are overlays, not filters on the data being downloaded.
const NOT_FILTERS = new Set(["store", "story"]);

export function csvFileName(pathname: string, view: string, search: string): string {
  const page = pathname === "/" ? "overview" : slug(pathname);
  const filters = [...new URLSearchParams(search).entries()]
    .filter(([k]) => !NOT_FILTERS.has(k))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${slug(k)}-${slug(v)}`);
  return `${["demandpulse", page, slug(view), ...filters].join("_")}.csv`;
}

export function downloadCsv(fileName: string, csv: string) {
  // The byte-order mark makes Excel read the file as UTF-8 (otherwise "·" and "–" come out garbled).
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
