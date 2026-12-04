// Type detection and EL -> ED suggestion. No network, no AI: everything comes from data/*.json.

// Longer prefixes first, so that "ELX1052" is not read as "EL..." with a stray X.
const PREFIX = "ELX|ELM|EPP|EPX|EL|ES|ED|EF|EC|EK|EP|EJ|EQ|ER|EM|KL|KS";
const TYPE_RE = new RegExp(`(?:^|[^A-Z0-9])(?:BEC\\.)?((?:${PREFIX})\\d{4}(?:-\\d{4})?)(?![0-9A-Z])`, "gi");

export const ART = {
  direkt: "direkter Nachfolger",
  "gleiche-nummer": "gleiche Typnummer",
  alternativ: "Alternative (Unterschiede beachten)",
  keins: "kein ED-Pendant",
  "ist-ed": "bereits neue Generation (ED/EC)",
  "nicht-ed": "nicht Teil der ED-Serie",
  "keine-klemme": "keine Klemme",
  unbekannt: "nicht in der Zuordnung",
  ki: "KI-Recherche (ungeprüft)",
};

export function normalizeType(t) {
  if (!t) return "";
  let s = String(t).trim().toUpperCase().replace(/^BEC\./, "").replace(/\s+/g, "");
  s = s.replace(/-0000$/, "");
  return s;
}

/** All terminal types found in a string, normalized and de-duplicated, in order of appearance. */
export function findTypes(text) {
  if (!text) return [];
  const out = [];
  const s = String(text).toUpperCase();
  TYPE_RE.lastIndex = 0;
  let m;
  while ((m = TYPE_RE.exec(s))) {
    const t = normalizeType(m[1]);
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

export function isTerminalType(t) {
  return new RegExp(`^(?:${PREFIX})\\d{4}(?:-\\d{4})?$`).test(normalizeType(t));
}

export class MappingDb {
  constructor(mapping, catalog) {
    this.stand = mapping.stand;
    this.overview = mapping.quelle;
    this.byEl = new Map();
    for (const e of mapping.eintraege) for (const el of e.el) this.byEl.set(el, e);
    this.cat = new Map(catalog.typen.map((t) => [t.typ, t]));
    this.ai = new Map(); // type -> suggestion from an AI research run (marked as unchecked)
  }

  static async load(base = "data/") {
    const [m, c] = await Promise.all([
      fetch(base + "mapping.json", { cache: "no-cache" }).then((r) => r.json()),
      fetch(base + "ed-catalog.json", { cache: "no-cache" }).then((r) => r.json()),
    ]);
    return new MappingDb(m, c);
  }

  edInfo(ed) {
    return ed ? this.cat.get(ed) || null : null;
  }

  _fromEntry(e, note = "") {
    const info = this.edInfo(e.ed);
    return {
      ed: e.ed,
      art: e.art,
      erklaerung: (e.erklaerung + (note ? " " + note : "")).trim(),
      status: info ? info.status : "",
      edBeschreibung: info ? info.beschreibung : "",
      quelle: e.quelle,
    };
  }

  /** Suggestion for one (normalized) type. Always returns an object. */
  suggest(type, { isBeckhoff = true } = {}) {
    const t = normalizeType(type);
    const none = (art, erklaerung, quelle = "") => ({ ed: null, art, erklaerung, status: "", edBeschreibung: "", quelle });

    if (this.byEl.has(t)) return this._fromEntry(this.byEl.get(t));
    if (this.ai.has(t)) return this.ai.get(t);

    if (/^E[DFC]\d{4}/.test(t)) {
      const info = this.edInfo(t);
      return { ed: t, art: "ist-ed", erklaerung: t.startsWith("EC") ? "Bereits ein Koppler der EC-Serie." : "Bereits eine Klemme der ED-Serie.",
               status: info ? info.status : "",
               edBeschreibung: info ? info.beschreibung : "", quelle: "https://www.beckhoff.com/" + t.toLowerCase() };
    }

    const m = t.match(/^(EL|ES)(\d{4})(-\d{4})?$/);
    if (m) {
      const [, pre, num, suf = ""] = m;
      const ed = "ED" + num + suf;
      if (this.cat.has(ed)) {
        const info = this.cat.get(ed);
        const es = pre === "ES"
          ? ` ES-Klemmen haben eine steckbare Verdrahtungsebene; in der ED-Serie heißt diese Variante EF${num}${suf} – Verfügbarkeit prüfen.`
          : "";
        return { ed, art: "gleiche-nummer", erklaerung: "Gleiche Typnummer in der ED-Serie – Datenblatt vergleichen." + es,
                 status: info.status, edBeschreibung: info.beschreibung, quelle: info.quelle };
      }
      // ES -> rule of the matching EL type
      if (pre === "ES" && this.byEl.has("EL" + num + suf)) {
        return this._fromEntry(this.byEl.get("EL" + num + suf),
          `(Regel von EL${num}${suf}; ES-Klemmen haben eine steckbare Verdrahtungsebene – ED-Variante mit steckbarer Ebene heißt EF…)`);
      }
      // variant (-00xx) -> rule of the base type, flagged
      if (suf && this.byEl.has(pre + num)) {
        return this._fromEntry(this.byEl.get(pre + num),
          `(Regel des Basistyps ${pre}${num}; Sonderfunktion der Variante ${suf} prüfen.)`);
      }
      return none("unbekannt",
        `Nicht in der Zuordnungstabelle (Stand ${this.stand}). Mit der KI-Recherche prüfen oder EL-Typ beibehalten.`,
        this.overview);
    }

    // couplers: EKxxxx -> ECxxxx with the same number (push-in generation)
    const k = t.match(/^EK(\d{4})(-\d{4})?$/);
    if (k) {
      const ec = "EC" + k[1] + (k[2] || "");
      if (this.cat.has(ec)) {
        const info = this.cat.get(ec);
        return { ed: ec, art: "gleiche-nummer", erklaerung: "Gleiche Nummer in der EC-Koppler-Serie (Push-in) – Datenblatt vergleichen.",
                 status: info.status, edBeschreibung: info.beschreibung, quelle: info.quelle };
      }
      return none("nicht-ed", `Für diesen Koppler ist kein EC-Nachfolger bekannt (Stand ${this.stand}). EK-Koppler funktionieren `
        + "auch mit ED-Klemmen; ED und EL lassen sich im selben Strang mischen.", this.overview);
    }

    if (isTerminalType(t)) {
      return none("nicht-ed", "Diese Baureihe (z. B. Box-, Ex-, Messtechnik- oder Steckmodule) hat kein Pendant in der ED-/EC-Serie. "
        + "ED und EL lassen sich im selben Strang mischen.");
    }
    return none("keine-klemme", isBeckhoff ? "Keine EtherCAT-Klemme – nicht Teil des Umstiegs." : "");
  }
}
