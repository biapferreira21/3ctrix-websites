const normal = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export function parseCSV(raw: string) {
  const first = raw.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0],
    sep =
      (first.match(/;/g) || []).length > (first.match(/,/g) || []).length
        ? ";"
        : ",";
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') {
      if (quoted && raw[i + 1] === '"') {
        field += '"';
        i++;
      } else if (!field || quoted) quoted = !quoted;
      else field += c;
    } else if (c === sep && !quoted) {
      row.push(field);
      field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && raw[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      field = "";
    } else field += c;
    if (rows.length > 10000) throw Error("Import up to 10,000 rows per file.");
  }
  if (quoted) throw Error("A quoted CSV field is incomplete.");
  row.push(field);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}
const xml = (s: string) => {
  if (/<!DOCTYPE|<!ENTITY/i.test(s))
    throw Error("Unsupported spreadsheet XML.");
  const d = new DOMParser().parseFromString(s, "application/xml");
  if (d.querySelector("parsererror"))
    throw Error("The spreadsheet could not be read.");
  return d;
};
// Read only bounded XML entries. No macros, formulas or external links execute.
export async function parseXLSX(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw Error("Use an .xlsx or CSV file.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true),
    total = 0;
  if (count > 2000) throw Error("This spreadsheet contains too many files.");
  const entries = new Map<
    string,
    { method: number; compressed: number; size: number; offset: number }
  >();
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50)
      throw Error("Invalid spreadsheet archive.");
    const flags = view.getUint16(at + 8, true),
      method = view.getUint16(at + 10, true),
      compressed = view.getUint32(at + 20, true),
      size = view.getUint32(at + 24, true),
      n = view.getUint16(at + 28, true),
      x = view.getUint16(at + 30, true),
      c = view.getUint16(at + 32, true),
      offset = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.slice(at + 46, at + 46 + n));
    at += 46 + n + x + c;
    if (!/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(name))
      continue;
    total += size;
    if (
      flags & 1 ||
      ![0, 8].includes(method) ||
      total > 20000000 ||
      size > 10000000
    )
      throw Error("This spreadsheet is too large or encrypted.");
    entries.set(name, { method, compressed, size, offset });
  }
  async function read(name: string) {
    const e = entries.get(name);
    if (!e) return "";
    if (
      e.offset + 30 > bytes.length ||
      view.getUint32(e.offset, true) !== 0x04034b50
    )
      throw Error("Invalid spreadsheet entry.");
    const start =
      e.offset +
      30 +
      view.getUint16(e.offset + 26, true) +
      view.getUint16(e.offset + 28, true);
    if (start + e.compressed > bytes.length)
      throw Error("Incomplete spreadsheet.");
    let value = bytes.slice(start, start + e.compressed);
    if (e.method === 8) {
      const stream = new Blob([value])
          .stream()
          .pipeThrough(new DecompressionStream("deflate-raw")),
        reader = stream.getReader();
      const chunks: Uint8Array[] = [];
      let length = 0;
      for (;;) {
        const { done, value: part } = await reader.read();
        if (done) break;
        length += part.length;
        if (length > e.size || length > 10000000) {
          await reader.cancel();
          throw Error("Spreadsheet decompression limit exceeded.");
        }
        chunks.push(part);
      }
      value = new Uint8Array(length);
      let off = 0;
      for (const c of chunks) {
        value.set(c, off);
        off += c.length;
      }
    }
    if (value.length !== e.size) throw Error("Incomplete spreadsheet entry.");
    return new TextDecoder("utf-8", { fatal: true }).decode(value);
  }
  const shared = await read("xl/sharedStrings.xml"),
    strings = shared
      ? [...xml(shared).getElementsByTagName("si")].map((e) =>
          [...e.getElementsByTagName("t")]
            .map((n) => n.textContent || "")
            .join(""),
        )
      : [];
  const sheets = [...entries.keys()]
    .filter((k) => k.startsWith("xl/worksheets/"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const result: string[][][] = [];
  for (const name of sheets) {
    const rows: string[][] = [];
    for (const r of xml(await read(name)).getElementsByTagName("row")) {
      const row: string[] = [];
      for (const c of r.getElementsByTagName("c")) {
        const letters =
          (c.getAttribute("r") || "A").match(/^[A-Z]+/)?.[0] || "A";
        let col = 0;
        for (const ch of letters) col = col * 26 + ch.charCodeAt(0) - 64;
        if (col > 100) continue;
        const v = c.getElementsByTagName("v")[0]?.textContent || "",
          type = c.getAttribute("t");
        row[col - 1] =
          type === "s"
            ? strings[Number(v)] || ""
            : type === "inlineStr"
              ? [...c.getElementsByTagName("t")]
                  .map((n) => n.textContent || "")
                  .join("")
              : v;
      }
      if (row.some((v) => v?.trim())) rows.push(row);
      if (rows.length > 10000)
        throw Error("Import up to 10,000 rows per sheet.");
    }
    result.push(rows);
  }
  return result;
}
const aliases: Record<string, string[]> = {
  name: ["name", "event", "eventname", "evento", "nome", "nomedoevento"],
  description: ["description", "descricao", "summary"],
  city: ["city", "cidade"],
  country: ["country", "pais"],
  countryCode: ["countrycode", "codigoiso", "iso2"],
  start: ["start", "startdate", "datainicio", "datadeinicio", "inicio"],
  end: ["end", "enddate", "datafim", "datadefim", "fim"],
  topics: [
    "categories",
    "category",
    "topics",
    "categoria",
    "categorias",
    "temas",
  ],
  website: ["website", "url", "officialwebsite", "siteoficial", "site"],
  format: ["format", "formato"],
  kind: ["type", "kind", "tipo"],
  dateStatus: ["datestatus", "estadodasdatas"],
  venueName: ["venue", "venuename", "local"],
  venueAddress: ["venueaddress", "address", "morada"],
  ticketURL: ["tickets", "ticketurl", "bilhetes"],
  timeZone: ["timezone", "fusohorario"],
};
function dateValue(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (/^\d{5}(\.\d+)?$/.test(value))
    return new Date(
      Date.UTC(1899, 11, 30) + Math.floor(Number(value)) * 86400000,
    )
      .toISOString()
      .slice(0, 10);
  const m = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m
    ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
    : value;
}
export function importEvents(rows: string[][]) {
  const header = rows.findIndex((r) =>
    r.some((h) => aliases.name.includes(normal(h))),
  );
  if (header < 0) return [];
  const fields = Object.fromEntries(
    Object.entries(aliases).map(([field, names]) => [
      field,
      rows[header].findIndex((h) => names.includes(normal(h))),
    ]),
  );
  const category: Record<string, string> = {
    ia: "AI",
    ai: "AI",
    crypto: "Crypto",
    tech: "Tech",
    fintech: "Fintech",
    software: "Software",
    engenhariadesoftware: "Software",
    robotica: "Robotics",
    robotics: "Robotics",
    automacao: "Automation",
    automation: "Automation",
  };
  return rows
    .slice(header + 1)
    .filter((r) => r[fields.name]?.trim())
    .map((r) => {
      const get = (k: string) => String(r[fields[k]] || "").trim();
      return {
        name: get("name"),
        description: get("description"),
        city: get("city") || "TBA",
        country: get("country") || "TBA",
        countryCode: get("countryCode").toUpperCase(),
        start: dateValue(get("start")),
        end: dateValue(get("end")),
        topics: [
          ...new Set(
            (get("topics") || "Tech")
              .split(/[,;|/]/)
              .map((c) => category[normal(c)])
              .filter(Boolean),
          ),
        ],
        website: get("website"),
        format:
          {
            presencial: "In person",
            hybrid: "Hybrid",
            hibrido: "Hybrid",
            online: "Online",
            inperson: "In person",
          }[normal(get("format"))] || "To be confirmed",
        kind: get("kind") || "Event",
        dateStatus:
          get("dateStatus") === "confirmed" ? "confirmed" : "provisional",
        timeZone: get("timeZone"),
        details: {
          venueName: get("venueName"),
          venueAddress: get("venueAddress"),
          ticketURL: get("ticketURL"),
        },
      };
    });
}
export async function readEventImport(file: File) {
  if (file.size > 10000000) throw Error("Use a file smaller than 10 MB.");
  const sheets = /\.xlsx$/i.test(file.name)
    ? await parseXLSX(new Uint8Array(await file.arrayBuffer()))
    : [parseCSV(await file.text())];
  const events = sheets.flatMap(importEvents);
  if (!events.length)
    throw Error("Include a Name column and at least one event.");
  if (events.length > 10000)
    throw Error("Import up to 10,000 events per file.");
  return events;
}
