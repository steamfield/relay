// Fixture loading and derived variants. Sources are read from the checked-in
// documents and hashed; variants are derived in code so each derivation is recorded.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fences, parseFlowchart, sha256 } from "./parse.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const read = (rel) => readFileSync(root + rel, "utf8");

export function sources() {
  const platform = read("Examples/platform.md");
  const scenarios = read("Scenarios.md");
  const pf = fences(platform), sf = fences(scenarios);
  return {
    files: {
      "Examples/platform.md": sha256(platform),
      "Scenarios.md": sha256(scenarios),
    },
    blocks: {
      platform: { file: "Examples/platform.md", index: 0, src: pf[0] },
      orders: { file: "Examples/platform.md", index: 1, src: pf[1] },
      payclient: { file: "Examples/platform.md", index: 2, src: pf[2] },
      rr: { file: "Scenarios.md", index: 0, src: sf[0] },
      foreman: { file: "Scenarios.md", index: 1, src: sf[1] },
      billing: { file: "Scenarios.md", index: 2, src: sf[2] },
    },
  };
}

const clone = (g) => ({
  ...g,
  nodes: new Map([...g.nodes].map(([k, v]) => [k, { ...v }])),
  edges: g.edges.map((e) => ({ ...e })),
  groups: g.groups.map((x) => ({ ...x, members: [...x.members] })),
});

// Longer translated names (German), derived from platform. Edit the map, not the source.
const DE = {
  web: "Webanwendung", mobile: "Mobile Anwendung", gateway: "API-Gateway", auth: "Authentifizierung",
  orders: "Bestellungen", catalog: "Produktkatalog", search: "Suche", users: "Benutzerkonten",
  sessions: "Sitzungen", db: "Bestellungen", payments: "Zahlungsabwicklung", products: "Produktkatalog",
  cache: "Zwischenspeicher", index: "Suchindex", fulfil: "Auftragsabwicklung", notify: "Benachrichtigungsdienst",
  indexer: "Indexierungsdienst", warehouse: "Lagerverwaltung", mail: "E-Mail-Versand",
  replica: "Bestellungen (Replikat)", reports: "Berichtswesen",
};

export const VARIANTS = {
  base: (g) => g,
  reversed: (g) => {
    const h = clone(g);
    h.nodes = new Map([...h.nodes].reverse());
    h.edges = [...h.edges].reverse();
    h.groups = [...h.groups].reverse().map((x) => ({ ...x, members: [...x.members].reverse() }));
    return h;
  },
  addedWorker: (g) => {
    const h = clone(g);
    h.nodes.set("audit", { id: "audit", label: "Audit log", shape: "rect", kind: "worker", subtitle: "Go", group: "background" });
    h.groups.find((x) => x.id === "background").members.push("audit");
    h.edges.push({ id: `e${h.edges.length}`, from: "events", to: "audit", style: "dotted", label: null });
    return h;
  },
  translated: (g) => {
    const h = clone(g);
    for (const [id, label] of Object.entries(DE)) if (h.nodes.has(id)) h.nodes.get(id).label = label;
    h.groups.forEach((x) => (x.label = { services: "Dienste", background: "Hintergrundverarbeitung" }[x.id] ?? x.label));
    for (const e of h.edges) if (e.label) e.label = { retry: "erneuter Versuch", replication: "Replikation" }[e.label] ?? e.label;
    return h;
  },
};

export function load(name, variant = "base") {
  const s = sources().blocks[name];
  const g = VARIANTS[variant](parseFlowchart(s.src));
  return { name, variant, digest: sha256(s.src), graph: g };
}
