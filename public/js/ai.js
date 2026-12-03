// Optional AI features. The browser talks to the Claude API directly with the visitor's own key:
// the key and the file never reach the server this page is hosted on.

const API = "https://api.anthropic.com/v1/messages";
const VERSION = "2026-10-21";

export const MODELS = [
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (empfohlen)", inUsd: 2, outUsd: 10 },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (günstiger, weniger genau)", inUsd: 0.1, outUsd: 0.5, from: true },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (genauer, teurer)", inUsd: 4, outUsd: 20 },
];
const SEARCH_USD = 10 / 1000;

export function estimateUsd(modelId, usage) {
  const m = MODELS.find((x) => x.id === modelId) || MODELS[0];
  const inTok = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0);
  const searches = usage.server_tool_use ? usage.server_tool_use.web_search_requests || 0 : 0;
  return { usd: (inTok * m.inUsd + (usage.output_tokens || 0) * m.outUsd) / 1e6 + searches * SEARCH_USD, from: !!m.from,
           inTok, outTok: usage.output_tokens || 0, searches };
}

function addUsage(a, b) {
  if (!b) return a;
  const out = { ...a };
  for (const k of ["input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"]) out[k] = (a[k] || 0) + (b[k] || 0);
  const sa = a.server_tool_use ? a.server_tool_use.web_search_requests || 0 : 0;
  const sb = b.server_tool_use ? b.server_tool_use.web_search_requests || 0 : 0;
  out.server_tool_use = { web_search_requests: sa + sb };
  return out;
}

async function call(apiKey, body, signal) {
  let res;
  try {
    res = await fetch(API, {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": VERSION,
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    if (e.name === "AbortError") throw new Error("Abgebrochen.");
    throw new Error("Keine Verbindung zur Claude API (Netzwerk, Firewall oder Proxy?).");
  }
  let data = null;
  try { data = await res.json(); } catch (e) { /* ignore */ }
  if (!res.ok) {
    const msg = data && data.error ? data.error.message : res.statusText;
    if (res.status === 401) throw new Error("API-Key ungültig oder abgelaufen.");
    if (res.status === 429) throw new Error("Rate-Limit erreicht – bitte kurz warten und erneut versuchen.");
    if (res.status === 529 || res.status >= 500) throw new Error("Claude API ist gerade überlastet – bitte später erneut versuchen.");
    const err = new Error(`Claude API: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function textOf(resp) {
  return (resp.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
}

function parseJsonLoose(text) {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  const candidates = [fenced && fenced[1], text];
  for (const c of candidates) {
    if (!c) continue;
    try { return JSON.parse(c); } catch (e) { /* try next */ }
    const a = c.indexOf("["), o = c.indexOf("{");
    const start = a === -1 ? o : o === -1 ? a : Math.min(a, o);
    const end = Math.max(c.lastIndexOf("]"), c.lastIndexOf("}"));
    if (start !== -1 && end > start) {
      try { return JSON.parse(c.slice(start, end + 1)); } catch (e) { /* next */ }
    }
  }
  throw new Error("Antwort der KI war kein lesbares JSON.");
}

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const EXTRACT_SCHEMA = {
  type: "object",
  properties: {
    positionen: {
      type: "array",
      items: {
        type: "object",
        properties: {
          bmk: { type: "string" },
          menge: { type: "integer" },
          typ: { type: "string" },
          bezeichnung: { type: "string" },
          hersteller: { type: "string" },
          seite: { type: "string" },
        },
        required: ["bmk", "menge", "typ", "bezeichnung", "hersteller", "seite"],
        additionalProperties: false,
      },
    },
  },
  required: ["positionen"],
  additionalProperties: false,
};

const EXTRACT_PROMPT = `Du bekommst eine Stückliste oder einen Elektro-Stromlaufplan.
Liste jede Verwendung einer Beckhoff-Komponente auf (z. B. EtherCAT-Klemmen EL…, ES…, ED…, EK…, ELM…, EP…, Industrie-PCs C…/CX…, Lizenzen TC…/TF…, Kabel ZB…).
Regeln:
- Nur was im Dokument steht. Nichts ergänzen, nichts schätzen.
- typ: die Beckhoff-Typnummer ohne Herstellerpräfix (z. B. "EL1008", nicht "BEC.EL1008").
- bmk: das Betriebsmittelkennzeichen, wie es dasteht (z. B. "=A1+S1-K3"), sonst "".
- menge: Stückzahl laut Dokument, sonst 1.
- In Stromlaufplänen jede Klemme einzeln aufführen, auch wenn sie auf mehreren Seiten vorkommt, aber nur einmal pro BMK.
- seite: Seiten- oder Blattangabe, wenn erkennbar, sonst "".
- Andere Hersteller weglassen.`;

/** Extracts positions from a PDF or image with Claude. Returns { positions, usage }. */
export async function aiExtract(file, { apiKey, model, signal }) {
  const buf = await file.arrayBuffer();
  const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  const mediaType = isPdf ? "application/pdf" : file.type || "image/png";
  const block = isPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: toBase64(buf) } }
    : { type: "image", source: { type: "base64", media_type: mediaType, data: toBase64(buf) } };
  const base = {
    model, max_tokens: 32000,
    messages: [{ role: "user", content: [block, { type: "text", text: EXTRACT_PROMPT }] }],
  };
  let resp, parsed;
  try {
    resp = await call(apiKey, { ...base, output_config: { format: { type: "json_schema", schema: EXTRACT_SCHEMA } } }, signal);
    parsed = JSON.parse(textOf(resp));
  } catch (e) {
    if (e.status !== 400 && !(e instanceof SyntaxError)) throw e;
    // fallback: plain JSON in the text
    resp = await call(apiKey, { ...base, messages: [{ role: "user", content: [block, { type: "text", text:
      EXTRACT_PROMPT + '\nAntworte nur mit JSON: {"positionen":[{"bmk":"","menge":1,"typ":"","bezeichnung":"","hersteller":"","seite":""}]}' }] }] }, signal);
    parsed = parseJsonLoose(textOf(resp));
  }
  const list = Array.isArray(parsed) ? parsed : parsed.positionen || [];
  return { positions: list, usage: resp.usage || {}, truncated: resp.stop_reason === "max_tokens" };
}

/** Looks up ED counterparts for types that are not in the mapping table. Uses web search on beckhoff.com. */
export async function aiResearch(types, catalogTypes, { apiKey, model, signal }) {
  const prompt = `Prüfe für diese Beckhoff-EtherCAT-Klemmen, ob es in der neuen ED-Serie (Push-in) ein Pendant gibt:
${types.join(", ")}

Bekannte ED-Typen (nicht vollständig): ${catalogTypes.join(", ")}

Suche auf beckhoff.com. Vergleiche Kanalzahl, Signal, Strom/Spannung, Anschlusstechnik und Lieferstatus.
Antworte am Ende ausschließlich mit einem JSON-Block in diesem Format, ein Eintrag je angefragtem Typ:
\`\`\`json
[{"el":"EL1234","ed":"ED1234 oder null","art":"direkt|alternativ|keins","erklaerung":"kurz, deutsch, Unterschiede nennen","status":"lieferbar|angekündigt (Datum)|unbekannt","quelle":"URL der Beckhoff-Seite"}]
\`\`\``;
  let messages = [{ role: "user", content: prompt }];
  const body = {
    model, max_tokens: 16000,
    tools: [{ type: "web_search_20250305", name: "web_search", max_uses: Math.min(4 + types.length * 3, 30), allowed_domains: ["beckhoff.com"] }],
  };
  let usage = {};
  let resp;
  for (let round = 0; round < 5; round++) {
    resp = await call(apiKey, { ...body, messages }, signal);
    usage = addUsage(usage, resp.usage);
    if (resp.stop_reason !== "pause_turn") break;
    messages = [...messages, { role: "assistant", content: resp.content }];
  }
  const list = parseJsonLoose(textOf(resp));
  return { results: Array.isArray(list) ? list : [], usage };
}
