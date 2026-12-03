// Excel export (ExcelJS, in the browser). Prices are written as values, totals as formulas,
// so the file keeps working when someone changes a price in Excel.

import { ART } from "./match.js";

const HEAD_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F3F3" } };
const NEW_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };

function styleHeader(ws, cols, highlight = []) {
  const row = ws.getRow(1);
  row.font = { bold: true };
  row.alignment = { vertical: "top", wrapText: true };
  cols.forEach((_, i) => { row.getCell(i + 1).fill = highlight.includes(i + 1) ? NEW_FILL : HEAD_FILL; });
  ws.views = [{ state: "frozen", ySplit: 1, xSplit: 1 }];
}

export async function exportXlsx({ summary, positions, db, files }) {
  const wb = new window.ExcelJS.Workbook();
  wb.creator = "EL → ED Umstieg (beckhoff-ed.drei-e.tech)";
  wb.created = new Date();

  // --- Summenstückliste
  const s = wb.addWorksheet("Summenstückliste");
  const cols = [
    ["Typ (bisher)", 16], ["Menge", 8], ["Vorschlag ED-Klemme", 18], ["Art", 22], ["Status ED", 20],
    ["Erklärung zum Umstieg", 70], ["Preis bisher €/Stk", 14], ["Preis ED €/Stk", 14],
    ["Summe bisher €", 14], ["Summe ED €", 14], ["Differenz €", 14], ["Beschreibung ED", 50], ["Quelle", 40],
  ];
  s.columns = cols.map(([header, width]) => ({ header, width }));
  styleHeader(s, cols, [3, 6, 7, 8]);
  summary.forEach((r, i) => {
    const n = i + 2;
    const row = s.addRow([
      r.typ, r.menge, r.s.ed || "–", ART[r.s.art] || r.s.art, r.s.status || "", r.s.erklaerung || "",
      r.preisAlt ?? null, r.preisEd ?? null,
      { formula: `IF(G${n}="","",B${n}*G${n})` },
      { formula: `IF(OR(H${n}="",C${n}="–"),"",B${n}*H${n})` },
      { formula: `IF(OR(I${n}="",J${n}=""),"",J${n}-I${n})` },
      r.s.edBeschreibung || "", r.s.quelle ? { text: r.s.quelle, hyperlink: r.s.quelle } : "",
    ]);
    row.alignment = { vertical: "top" };
    row.getCell(6).alignment = { vertical: "top", wrapText: true };
    row.getCell(12).alignment = { vertical: "top", wrapText: true };
  });
  const last = summary.length + 1;
  const tot = s.addRow(["Summe", { formula: `SUM(B2:B${last})` }, "", "", "", "", "", "",
    { formula: `SUM(I2:I${last})` }, { formula: `SUM(J2:J${last})` }, { formula: `SUM(K2:K${last})` }]);
  tot.font = { bold: true };
  for (const c of ["G", "H", "I", "J", "K"]) s.getColumn(c).numFmt = '#,##0.00 "€"';

  // --- Verwendungsstückliste
  const v = wb.addWorksheet("Verwendungsstückliste");
  const vcols = [["BMK", 24], ["Menge", 8], ["Typ (bisher)", 16], ["Vorschlag ED-Klemme", 18], ["Bezeichnung", 50],
    ["Hersteller", 18], ["Artikelnummer", 20], ["Herkunft", 40]];
  v.columns = vcols.map(([header, width]) => ({ header, width }));
  styleHeader(v, vcols, [4]);
  for (const p of positions) {
    const sug = db.suggest(p.typ);
    v.addRow([p.bmk, p.menge, p.typ, sug.ed || "–", p.bezeichnung, p.hersteller, p.artikelnummer, p.herkunft]);
  }

  // --- Hinweise
  const h = wb.addWorksheet("Hinweise");
  h.getColumn(1).width = 28; h.getColumn(2).width = 100;
  const lines = [
    ["Erstellt", new Date().toLocaleString("de-DE")],
    ["Stand der Zuordnung", db.stand],
    ["Quelle", db.overview],
    ["Eingelesene Dateien", files.join(", ")],
    ["Hinweis", "Vorschläge ohne Gewähr. Vor dem Umstieg Datenblätter, Lieferstatus und Verdrahtung prüfen. "
      + "Einträge mit \"KI-Recherche (ungeprüft)\" stammen aus einer automatischen Websuche."],
    ["Preise", "Preise sind Eingaben des Nutzers, keine Listenpreise von Beckhoff."],
    ["Marken", "Kein offizielles Beckhoff-Tool. Beckhoff®, TwinCAT® und EtherCAT® sind eingetragene Marken der "
      + "Beckhoff Automation GmbH bzw. von ihr lizenziert."],
  ];
  for (const l of lines) { const r = h.addRow(l); r.getCell(1).font = { bold: true }; r.getCell(2).alignment = { wrapText: true, vertical: "top" }; }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `EL-ED-Umstieg_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
