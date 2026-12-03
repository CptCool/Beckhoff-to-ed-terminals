// Reads parts lists from .xlsx, .csv and text PDFs, entirely in the browser.
// Every parser returns { positions: [...], info: { ... } }.
// A position: { bmk, menge, typ, typRoh, artikelnummer, bezeichnung, hersteller, beckhoff, herkunft }

import { findTypes, normalizeType, isTerminalType } from "./match.js";

const ROLE_RE = {
  menge: /^(menge|anzahl|stück|stk\.?|qty|quantity|anz\.?)\b/i,
  bmk: /^(bmk|betriebsmittel|betriebsmittelkennzeichen|kennzeichen|gerätekennzeichen|device tag|tag|bmk \(vollständig\))/i,
  artikel: /(artikelnummer|artikel-nr|artikel nr|art\.?-?nr|teilenummer|part number|article)/i,
  bestell: /(bestellnummer|bestell-nr|bestell nr|order number|ordering)/i,
  typ: /^(typ|typnummer|type|typenbezeichnung|type number)/i,
  hersteller: /(hersteller|manufacturer|lieferant|supplier|fabrikat)/i,
  bezeichnung: /(bezeichnung|beschreibung|benennung|description|text)/i,
};
const ROLE_ORDER = ["menge", "bmk", "artikel", "bestell", "typ", "hersteller", "bezeichnung"];

export function cellText(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join("").trim();
    if ("result" in v) return cellText(v.result);
    if ("text" in v) return cellText(v.text);
    if ("error" in v) return "";
  }
  return String(v).trim();
}

function parseQty(s) {
  if (s === undefined || s === null || s === "") return null;
  const m = String(s).replace(/\s/g, "").match(/^(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  return Number.isFinite(n) && n > 0 && n < 100000 ? n : null;
}

const BMK_RE = /^[=+\-][A-Za-z0-9]/;

function detectHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const roles = {};
    rows[i].cells.forEach((c, idx) => {
      if (!c || c.length > 40) return;
      for (const r of ROLE_ORDER) {
        if (ROLE_RE[r].test(c)) {
          if (r === "bezeichnung" && roles.bezeichnung !== undefined) { if (roles.bezeichnung2 === undefined) roles.bezeichnung2 = idx; }
          else if (roles[r] === undefined) roles[r] = idx;
          break;
        }
      }
    });
    const n = Object.keys(roles).length;
    if (n >= 2 && (roles.typ !== undefined || roles.artikel !== undefined || roles.bestell !== undefined)) return { index: i, roles };
  }
  return null;
}

/** rows: [{ rn, cells: [string] }] */
export function parseTable(rows, source) {
  const positions = [];
  const header = detectHeader(rows);
  const start = header ? header.index + 1 : 0;
  const R = header ? header.roles : {};
  const get = (cells, role) => (R[role] !== undefined ? cells[R[role]] || "" : "");

  for (let i = start; i < rows.length; i++) {
    const { rn, cells } = rows[i];
    if (!cells.some((c) => c)) continue;
    const typCell = get(cells, "typ"), bestCell = get(cells, "bestell"), artCell = get(cells, "artikel");
    const hersteller = get(cells, "hersteller");
    let types = [...findTypes(typCell), ...findTypes(bestCell), ...findTypes(artCell)];
    if (!types.length && !header) types = findTypes(cells.join(" | "));
    if (!types.length && header) {
      // last resort inside a known table: any cell (e.g. type written into the description)
      types = findTypes(cells.join(" | "));
    }
    const beckhoffMaker = /beckhoff/i.test(hersteller) || /^BEC\./i.test(artCell);
    let typ = types[0] || "";
    if (!typ && beckhoffMaker) typ = normalizeType(typCell || bestCell || artCell);
    if (!typ) continue;
    if (!beckhoffMaker && !isTerminalType(typ)) continue;

    let bmk = get(cells, "bmk");
    if (!bmk) bmk = cells.find((c) => BMK_RE.test(c) && c.length < 60 && !c.includes("&")) || "";
    const qty = R.menge !== undefined ? parseQty(get(cells, "menge")) : null;
    const bez = [get(cells, "bezeichnung"), R.bezeichnung2 !== undefined ? cells[R.bezeichnung2] : ""].filter(Boolean).join(" – ");
    positions.push({
      bmk, menge: qty ?? 1, typ, typRoh: typCell || bestCell || artCell || typ,
      artikelnummer: artCell, bezeichnung: bez, hersteller: hersteller || (isTerminalType(typ) ? "Beckhoff" : ""),
      beckhoff: true, herkunft: `${source} / Zeile ${rn}`,
    });
  }
  return { positions, info: { header: !!header } };
}

export async function parseXlsx(file) {
  if (!window.ExcelJS) throw new Error("Excel-Bibliothek nicht geladen.");
  const wb = new window.ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await file.arrayBuffer());
  } catch (e) {
    throw new Error("Datei lässt sich nicht als .xlsx lesen. Alte .xls-Dateien bitte in Excel als .xlsx oder .csv speichern.");
  }
  const positions = [];
  let sheets = 0;
  wb.eachSheet((ws) => {
    sheets++;
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (row, rn) => {
      rows.push({ rn, cells: Array.from(row.values).slice(1).map(cellText) });
    });
    positions.push(...parseTable(rows, `${file.name} / ${ws.name}`).positions);
  });
  return { positions, info: { sheets } };
}

function splitCsv(text) {
  const first = text.split(/\r?\n/, 1)[0] || "";
  const count = (ch) => first.split(ch).length - 1;
  const delim = [";", "\t", ","].sort((a, b) => count(b) - count(a))[0];
  const rows = [];
  let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur.trim()); cur = ""; }
    else if (ch === "\n") { row.push(cur.trim()); rows.push(row); row = []; cur = ""; }
    else if (ch !== "\r") cur += ch;
  }
  if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
  return rows;
}

export async function parseCsv(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder("utf-8").decode(buf);
  if (text.includes("�")) text = new TextDecoder("windows-1252").decode(buf); // EPLAN exports are often ANSI
  const rows = splitCsv(text.replace(/^﻿/, "")).map((cells, i) => ({ rn: i + 1, cells }));
  return parseTable(rows, file.name);
}

let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("../vendor/pdfjs/pdf.min.mjs").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

/** Text PDFs (parts lists exported from EPLAN etc.). Scans and PDFs without a text layer need the AI. */
export async function parsePdf(file) {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const positions = [];
  let chars = 0, readable = 0;
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = [];
    for (const it of tc.items) {
      const s = (it.str || "").trim();
      if (!s) continue;
      chars += s.length;
      readable += (s.match(/[A-Za-z0-9ÄÖÜäöüß]/g) || []).length;
      const tr = pdfjs.Util.transform(vp.transform, it.transform);
      const h = Math.hypot(tr[2], tr[3]) || 8;
      items.push({ s, x: tr[4], y: tr[5], h });
    }
    // group into lines (y grows downwards in viewport space)
    items.sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [];
    for (const it of items) {
      const last = lines[lines.length - 1];
      if (last && Math.abs(it.y - last.y) <= Math.max(2, 0.45 * it.h)) last.items.push(it);
      else lines.push({ y: it.y, h: it.h, items: [it] });
    }
    let prev = null;
    for (const ln of lines) {
      ln.items.sort((a, b) => a.x - b.x);
      const types = [];
      let firstTypeX = Infinity;
      for (const it of ln.items) {
        const ts = findTypes(it.s);
        if (ts.length && firstTypeX === Infinity) firstTypeX = it.x;
        for (const t of ts) if (!types.includes(t)) types.push(t);
      }
      if (!types.length) { prev = null; continue; }
      const bmkItem = ln.items.find((it) => BMK_RE.test(it.s) && !it.s.includes("&") && it.x < firstTypeX);
      const qtyItem = ln.items.find((it) => /^\d{1,4}$/.test(it.s) && it.x < firstTypeX);
      const isContinuation = prev && !bmkItem && !qtyItem && prev.types.join() === types.join()
        && ln.y - prev.y < 2.2 * Math.max(ln.h, prev.h);
      if (isContinuation) { prev = null; continue; }
      const typ = types[0];
      const typeIdx = ln.items.findIndex((it) => findTypes(it.s).length);
      const bez = ln.items.filter((it, i) => i !== typeIdx && it !== bmkItem && it !== qtyItem
        && !findTypes(it.s).length && it.x < firstTypeX && /[A-Za-zÄÖÜäöü]{3}/.test(it.s)).map((it) => it.s).join(" ");
      positions.push({
        bmk: bmkItem ? bmkItem.s : "", menge: qtyItem ? parseInt(qtyItem.s, 10) : 1, typ, typRoh: typ,
        artikelnummer: "", bezeichnung: bez, hersteller: "Beckhoff", beckhoff: true,
        herkunft: `${file.name} / Seite ${p}`,
      });
      prev = { y: ln.y, h: ln.h, types };
    }
  }
  const textLayer = chars > 50 && readable / Math.max(chars, 1) > 0.5;
  return { positions, info: { pages: doc.numPages, textLayer } };
}
