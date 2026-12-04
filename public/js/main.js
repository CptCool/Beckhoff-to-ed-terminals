import { MappingDb, ART, normalizeType, findTypes } from "./match.js";
import { parseXlsx, parseCsv, parsePdf, cellText } from "./parse.js";
import { MODELS, aiExtract, aiResearch, estimateUsd } from "./ai.js";
import { exportXlsx } from "./export.js";

const $ = (id) => document.getElementById(id);
const EUR = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const NUM = new Intl.NumberFormat("de-DE");

const store = {
  get(area, k, fallback) { try { const v = window[area].getItem(k); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
  set(area, k, v) { try { window[area].setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: fine */ } },
  del(area, k) { try { window[area].removeItem(k); } catch (e) { /* ignore */ } },
};

const state = {
  db: null,
  positions: [],
  files: [], // { name, file, count, note, needsAi, busy }
  prices: store.get("localStorage", "eled.prices", { alt: {}, ed: {} }),
  tab: "sum",
  abort: null,
};

// ---------------------------------------------------------------- helpers
function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return n;
}

function parsePrice(s) {
  if (s === null || s === undefined) return null;
  let t = String(s).replace(/[€\s]|EUR/gi, "");
  if (!t) return null;
  if (t.includes(",") && t.includes(".")) t = t.replace(/\./g, "").replace(",", ".");
  else if (t.includes(",")) t = t.replace(",", ".");
  const n = parseFloat(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
const fmtPrice = (n) => (n === null || n === undefined ? "" : NUM.format(n));

function savePrices() { store.set("localStorage", "eled.prices", state.prices); }

function apiSettings() {
  const apiKey = $("apiKey").value.trim();
  const model = $("model").value;
  if ($("rememberKey").checked && apiKey) store.set("sessionStorage", "eled.key", apiKey);
  return { apiKey, model };
}

function requireKey() {
  const { apiKey } = apiSettings();
  if (apiKey) return true;
  const d = $("ai");
  d.open = true;
  d.scrollIntoView({ behavior: "smooth", block: "start" });
  $("apiKey").focus();
  aiStatus("Für die KI-Auswertung bitte zuerst einen Claude-API-Key eintragen.", "warn");
  return false;
}

function aiStatus(text, kind = "") {
  const p = $("aiStatus");
  p.textContent = text;
  p.className = "t-c " + (kind ? "msg-" + kind : "");
}

function costText(model, usage) {
  const c = estimateUsd(model, usage);
  const usd = c.usd < 0.01 ? "< 0,01 $" : `ca. ${c.usd.toLocaleString("de-DE", { maximumFractionDigits: 2 })} $`;
  return `${c.from ? "ab " : ""}${usd} (${NUM.format(c.inTok)} Eingabe-, ${NUM.format(c.outTok)} Ausgabe-Tokens`
    + (c.searches ? `, ${c.searches} Websuchen` : "") + ")";
}

// ---------------------------------------------------------------- files
let fileSeq = 0;
async function handleFiles(list) {
  for (const file of list) {
    const entry = { id: ++fileSeq, name: file.name, file, count: 0, note: "wird gelesen …", needsAi: false };
    state.files.push(entry);
    renderFiles();
    try {
      const n = file.name.toLowerCase();
      let res;
      if (n.endsWith(".xlsx") || n.endsWith(".xlsm")) res = await parseXlsx(file);
      else if (n.endsWith(".xls")) throw new Error("Alte .xls-Dateien bitte in Excel als .xlsx oder .csv speichern.");
      else if (n.endsWith(".csv") || n.endsWith(".txt")) res = await parseCsv(file);
      else if (n.endsWith(".pdf")) res = await parsePdf(file);
      else if (/\.(png|jpe?g|webp)$/.test(n)) {
        entry.needsAi = true;
        entry.note = "Bild: nur mit KI-Auswertung lesbar.";
        renderFiles();
        continue;
      } else throw new Error("Dateityp wird nicht unterstützt.");

      for (const p of res.positions) p.fileId = entry.id;
      state.positions.push(...res.positions);
      entry.count = res.positions.length;
      if (n.endsWith(".pdf") && !res.info.textLayer) {
        entry.needsAi = true;
        entry.note = `${res.info.pages} Seite(n), aber kein lesbarer Text (Scan oder Druck-PDF). Mit KI auswerten?`;
      } else if (n.endsWith(".pdf") && !res.positions.length) {
        entry.needsAi = true;
        entry.note = "Keine Beckhoff-Klemmen im Text gefunden. Stromlaufplan? Dann mit KI auswerten.";
      } else {
        entry.note = res.positions.length
          ? `${res.positions.length} Beckhoff-Position(en) gefunden.`
          : "Keine Beckhoff-Positionen gefunden (Spalten Typ/Artikelnummer/Hersteller vorhanden?).";
        if (n.endsWith(".pdf")) entry.aiOptional = true;
      }
    } catch (e) {
      entry.note = "Fehler: " + e.message;
      entry.error = true;
    }
    renderFiles();
  }
  render();
}

function renderFiles() {
  const ul = $("files");
  ul.replaceChildren(...state.files.map((f) => {
    const li = el("li", { class: f.error ? "msg-err" : "" }, el("strong", { text: f.name }), " – ", f.note);
    if ((f.needsAi || f.aiOptional) && !f.busy && !f.aiDone) {
      li.append(" ", el("button", { class: "btn small" + (f.needsAi ? "" : " ghost"), type: "button",
        onclick: () => runAiExtract(f) }, f.needsAi ? "Mit KI auswerten" : "Mit KI gegenprüfen"));
    }
    if (f.busy) li.append(" ", el("button", { class: "btn small ghost", type: "button", onclick: () => state.abort && state.abort.abort() }, "Abbrechen"));
    return li;
  }));
  $("reset").hidden = !state.files.length;
}

async function runAiExtract(f) {
  if (!requireKey()) return;
  const { apiKey, model } = apiSettings();
  const mb = f.file.size / 1048576;
  if (mb > 30) { f.note = "Datei zu groß für die KI-Auswertung (max. ca. 30 MB)."; renderFiles(); return; }
  f.busy = true;
  f.note = "KI liest die Datei … (kann bei Stromlaufplänen einige Minuten dauern)";
  renderFiles();
  state.abort = new AbortController();
  try {
    const { positions, usage, truncated } = await aiExtract(f.file, { apiKey, model, signal: state.abort.signal });
    const mapped = positions
      .map((p) => {
        const typ = normalizeType(findTypes(p.typ)[0] || p.typ);
        return { bmk: p.bmk || "", menge: p.menge > 0 ? p.menge : 1, typ, typRoh: p.typ, artikelnummer: "",
                 bezeichnung: p.bezeichnung || "", hersteller: p.hersteller || "Beckhoff", beckhoff: true,
                 herkunft: `${f.name} / KI${p.seite ? " / Seite " + p.seite : ""}`, fileId: f.id };
      })
      .filter((p) => p.typ);
    // replace what the text parser found in this file, if anything
    state.positions = state.positions.filter((p) => p.fileId !== f.id).concat(mapped);
    f.count = mapped.length;
    f.aiDone = true;
    f.needsAi = false;
    f.note = `${mapped.length} Beckhoff-Position(en) per KI erkannt – bitte stichprobenartig prüfen. Kosten: ${costText(model, usage)}.`
      + (truncated ? " Achtung: Antwort wurde gekürzt, Liste evtl. unvollständig." : "");
  } catch (e) {
    f.note = "KI-Auswertung fehlgeschlagen: " + e.message;
  } finally {
    f.busy = false;
    state.abort = null;
    renderFiles();
    render();
  }
}

// ---------------------------------------------------------------- summary
function buildSummary() {
  const map = new Map();
  for (const p of state.positions) {
    const k = p.typ;
    if (!map.has(k)) map.set(k, { typ: k, menge: 0, count: 0 });
    const g = map.get(k);
    g.menge += p.menge;
    g.count += 1;
  }
  return [...map.values()]
    .map((g) => {
      const s = state.db.suggest(g.typ);
      return { ...g, s, preisAlt: state.prices.alt[g.typ] ?? null, preisEd: s.ed ? state.prices.ed[s.ed] ?? null : null };
    })
    .sort((a, b) => a.typ.localeCompare(b.typ, "de", { numeric: true }));
}

function render() {
  const has = state.positions.length > 0;
  $("result").hidden = !has && !state.files.length;
  if (!has) {
    $("tab-sum").replaceChildren(el("p", { class: "muted", text: "Noch keine Beckhoff-Positionen." }));
    $("tab-use").replaceChildren();
    $("stats").replaceChildren();
    $("research").hidden = true;
    return;
  }
  const summary = buildSummary();
  renderStats(summary);
  renderSummary(summary);
  renderUsage();
}

function renderStats(summary) {
  const withEd = summary.filter((r) => r.s.ed && r.s.art !== "ist-ed");
  const keep = summary.filter((r) => ["keins", "nicht-ed"].includes(r.s.art));
  const unknown = summary.filter((r) => r.s.art === "unbekannt");
  const stat = (n, label, cls = "") => el("div", { class: "stat " + cls }, el("span", { class: "t-a", text: NUM.format(n) }), el("span", { class: "t-c muted", text: label }));
  $("stats").replaceChildren(
    stat(state.positions.reduce((a, p) => a + p.menge, 0), "Beckhoff-Teile"),
    stat(summary.length, "verschiedene Typen"),
    stat(withEd.length, "mit ED-Vorschlag", "ok"),
    stat(keep.length, "bleiben EL/EK", "neutral"),
    stat(unknown.length, "nicht in der Zuordnung", unknown.length ? "warn" : "neutral"),
  );
  const b = $("research");
  b.hidden = unknown.length === 0;
  b.textContent = `${unknown.length} unbekannte${unknown.length === 1 ? "n Typ" : " Typen"} per KI recherchieren`;
  b.dataset.types = unknown.map((r) => r.typ).join(",");
}

function priceInput(value, onChange, label) {
  const inp = el("input", { type: "text", inputmode: "decimal", class: "price", value: fmtPrice(value), "aria-label": label, placeholder: "–" });
  inp.addEventListener("change", () => {
    const v = parsePrice(inp.value);
    inp.value = fmtPrice(v);
    onChange(v);
  });
  return inp;
}

function renderSummary(summary) {
  const head = el("thead", {}, el("tr", {},
    ["Typ (bisher)", "Menge", "Vorschlag ED-Klemme", "Erklärung zum Umstieg", "Preis bisher €/Stk", "Preis ED €/Stk", "Differenz €"]
      .map((h, i) => el("th", { class: i === 1 || i >= 4 ? "num" : "", text: h }))));
  const body = el("tbody");
  const totals = { alt: 0, ed: 0, diff: 0, diffRows: 0 };
  const diffCells = [];

  for (const r of summary) {
    const diffCell = el("td", { class: "num" });
    const update = () => {
      const a = state.prices.alt[r.typ], e = r.s.ed ? state.prices.ed[r.s.ed] : null;
      diffCell.textContent = a !== undefined && a !== null && e !== undefined && e !== null ? EUR.format((e - a) * r.menge) : "";
      diffCell.className = "num " + (e < a ? "good" : e > a ? "bad" : "");
    };
    diffCells.push(update);
    const sug = el("td", {},
      el("div", { class: "ed", text: r.s.ed || "–" }),
      el("span", { class: "badge b-" + r.s.art, text: ART[r.s.art] || r.s.art }),
      r.s.status ? el("div", { class: "t-c muted", text: r.s.status }) : null);
    const expl = el("td", { class: "expl" },
      el("div", { text: r.s.erklaerung || "" }),
      r.s.edBeschreibung ? el("div", { class: "t-c muted", text: r.s.edBeschreibung }) : null,
      r.s.quelle ? el("a", { class: "t-c", href: r.s.quelle, target: "_blank", rel: "noopener", text: "Quelle" }) : null);
    const pAlt = priceInput(r.preisAlt, (v) => { setPrice("alt", r.typ, v); update(); renderTotals(); }, `Preis ${r.typ}`);
    const pEd = r.s.ed ? priceInput(r.preisEd, (v) => { setPrice("ed", r.s.ed, v); refreshEd(r.s.ed); renderTotals(); }, `Preis ${r.s.ed}`) : "";
    if (pEd) pEd.dataset.ed = r.s.ed;
    body.append(el("tr", {}, el("td", { class: "typ", text: r.typ }), el("td", { class: "num", text: NUM.format(r.menge) }),
      sug, expl, el("td", { class: "num" }, pAlt), el("td", { class: "num" }, pEd), diffCell));
    update();
  }
  const foot = el("tfoot", {}, el("tr", {}, el("td", { text: "Summe" }), el("td", { class: "num", text: NUM.format(summary.reduce((a, r) => a + r.menge, 0)) }),
    el("td"), el("td", { class: "t-c muted", text: "Summen nur über Zeilen mit beiden Preisen." }),
    el("td", { class: "num", id: "totAlt" }), el("td", { class: "num", id: "totEd" }), el("td", { class: "num", id: "totDiff" })));
  const table = el("table", { class: "grid" }, head, body, foot);
  $("tab-sum").replaceChildren(table);

  function refreshEd(ed) {
    for (const inp of table.querySelectorAll(`input[data-ed="${CSS.escape(ed)}"]`)) inp.value = fmtPrice(state.prices.ed[ed]);
    diffCells.forEach((u) => u());
  }
  function renderTotals() {
    let alt = 0, edSum = 0, n = 0;
    for (const r of summary) {
      const a = state.prices.alt[r.typ], e = r.s.ed ? state.prices.ed[r.s.ed] : null;
      if (a != null && e != null) { alt += a * r.menge; edSum += e * r.menge; n++; }
    }
    $("totAlt").textContent = n ? EUR.format(alt) : "";
    $("totEd").textContent = n ? EUR.format(edSum) : "";
    $("totDiff").textContent = n ? EUR.format(edSum - alt) : "";
  }
  renderTotals();
}

function setPrice(kind, key, v) {
  if (v === null) delete state.prices[kind][key];
  else state.prices[kind][key] = v;
  savePrices();
}

function renderUsage() {
  const head = el("thead", {}, el("tr", {}, ["BMK", "Menge", "Typ (bisher)", "Vorschlag ED", "Bezeichnung", "Herkunft"]
    .map((h, i) => el("th", { class: i === 1 ? "num" : "", text: h }))));
  const body = el("tbody");
  for (const p of state.positions) {
    const s = state.db.suggest(p.typ);
    body.append(el("tr", {}, el("td", { class: "typ", text: p.bmk }), el("td", { class: "num", text: NUM.format(p.menge) }),
      el("td", { text: p.typ }), el("td", { class: "ed", text: s.ed || "–" }), el("td", { text: p.bezeichnung }),
      el("td", { class: "t-c muted", text: p.herkunft })));
  }
  $("tab-use").replaceChildren(el("table", { class: "grid" }, head, body));
}

// ---------------------------------------------------------------- AI research
async function runResearch() {
  if (!requireKey()) return;
  const types = ($("research").dataset.types || "").split(",").filter(Boolean);
  if (!types.length) return;
  const { apiKey, model } = apiSettings();
  const btn = $("research");
  btn.disabled = true;
  btn.textContent = "KI recherchiert auf beckhoff.com …";
  state.abort = new AbortController();
  try {
    const { results, usage } = await aiResearch(types, [...state.db.cat.keys()], { apiKey, model, signal: state.abort.signal });
    let n = 0;
    for (const r of results) {
      const t = normalizeType(r.el);
      if (!types.includes(t)) continue;
      const ed = r.ed && r.ed !== "null" ? normalizeType(r.ed) : null;
      const info = state.db.edInfo(ed);
      state.db.ai.set(t, {
        ed, art: "ki",
        erklaerung: `${r.erklaerung || ""} (Einstufung der KI: ${r.art || "?"}; ungeprüft.)`.trim(),
        status: r.status || (info ? info.status : ""), edBeschreibung: info ? info.beschreibung : "",
        quelle: /^https:\/\/(www\.)?beckhoff\.com\//.test(r.quelle || "") ? r.quelle : state.db.overview,
      });
      n++;
    }
    aiStatus(`KI-Recherche: ${n} von ${types.length} Typen eingeordnet. Kosten: ${costText(model, usage)}.`, "ok");
  } catch (e) {
    aiStatus("KI-Recherche fehlgeschlagen: " + e.message, "err");
  } finally {
    btn.disabled = false;
    state.abort = null;
    render();
  }
}

// ---------------------------------------------------------------- price list import
async function importPrices(file) {
  let rows = [];
  try {
    if (/\.xlsx$/i.test(file.name)) {
      const wb = new window.ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0];
      ws.eachRow({ includeEmpty: false }, (row) => rows.push(Array.from(row.values).slice(1).map(cellText)));
    } else {
      const text = await file.text();
      const delim = (text.match(/;/g) || []).length >= (text.match(/,/g) || []).length ? ";" : ",";
      rows = text.split(/\r?\n/).map((l) => l.split(delim).map((c) => c.replace(/^"|"$/g, "").trim()));
    }
  } catch (e) {
    alert("Preisliste konnte nicht gelesen werden: " + e.message);
    return;
  }
  let ti = 0, pi = 1, start = 0;
  const h = rows.findIndex((r) => r.some((c) => /preis|price|eur|€/i.test(c)) && r.some((c) => /typ|artikel|bestell|type/i.test(c)));
  if (h !== -1) {
    ti = rows[h].findIndex((c) => /typ|artikel|bestell|type/i.test(c));
    pi = rows[h].findIndex((c) => /preis|price|eur|€/i.test(c));
    start = h + 1;
  }
  let n = 0;
  for (const r of rows.slice(start)) {
    const t = findTypes(r[ti] || "")[0];
    const p = parsePrice(r[pi]);
    if (!t || p === null) continue;
    state.prices[/^E[DFC]\d/.test(t) ? "ed" : "alt"][t] = p;
    n++;
  }
  savePrices();
  render();
  alert(`${n} Preise übernommen. Sie bleiben nur in diesem Browser gespeichert.`);
}

// ---------------------------------------------------------------- init
async function init() {
  try {
    state.db = await MappingDb.load();
  } catch (e) {
    $("load").prepend(el("p", { class: "msg-err", text: "Zuordnungstabelle konnte nicht geladen werden." }));
    return;
  }
  $("stand").textContent = state.db.stand;
  $("model").replaceChildren(...MODELS.map((m) => el("option", { value: m.id, text: m.label })));
  const saved = store.get("sessionStorage", "eled.key", "");
  if (saved) { $("apiKey").value = saved; $("rememberKey").checked = true; }
  $("rememberKey").addEventListener("change", (e) => { if (!e.target.checked) store.del("sessionStorage", "eled.key"); else apiSettings(); });

  $("file").addEventListener("change", (e) => { handleFiles([...e.target.files]); e.target.value = ""; });
  const drop = $("drop");
  for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); });
  for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); });
  drop.addEventListener("drop", (e) => handleFiles([...e.dataTransfer.files]));

  $("sample").addEventListener("click", async () => {
    const r = await fetch("beispiel/beispiel-stueckliste.xlsx");
    const blob = await r.blob();
    handleFiles([new File([blob], "beispiel-stueckliste.xlsx", { type: blob.type })]);
  });
  $("reset").addEventListener("click", () => { state.positions = []; state.files = []; state.db.ai.clear(); renderFiles(); render(); $("result").hidden = true; });
  $("research").addEventListener("click", runResearch);
  $("exportBtn").addEventListener("click", () => exportXlsx({ summary: buildSummary(), positions: state.positions, db: state.db, files: state.files.map((f) => f.name) })
    .catch((e) => alert("Export fehlgeschlagen: " + e.message)));
  $("priceFile").addEventListener("change", (e) => { if (e.target.files[0]) importPrices(e.target.files[0]); e.target.value = ""; });
  $("clearPrices").addEventListener("click", () => { if (confirm("Alle eingetragenen Preise löschen?")) { state.prices = { alt: {}, ed: {} }; savePrices(); render(); } });
  for (const b of document.querySelectorAll(".tabs button")) {
    b.addEventListener("click", () => {
      state.tab = b.dataset.tab;
      for (const x of document.querySelectorAll(".tabs button")) x.setAttribute("aria-selected", String(x === b));
      $("tab-sum").hidden = state.tab !== "sum";
      $("tab-use").hidden = state.tab !== "use";
    });
  }
}

init();
