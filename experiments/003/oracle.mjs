function fieldGraph(direction, nodes, groups, edges) {
  return {
    direction,
    nodes: nodes.sort((a, b) => a.id.localeCompare(b.id, 'en')),
    groups: groups.sort((a, b) => a.id.localeCompare(b.id, 'en')).map(group => ({
      ...group, nodes: [...group.nodes].sort(),
    })),
    edges,
  };
}

export function scannerGraph(graph) {
  return fieldGraph(graph.direction,
    graph.nodes.map(({id, label, shape}) => ({id, label, shape})),
    graph.groups.map(({id, label, nodes}) => ({id, label, nodes})),
    graph.edges.map(({from, to, label, style, weight}) => ({from, to, label, style, weight, arrow: 'arrow_point', length: 1})));
}

export async function loadMermaid(name, withDom) {
  if (withDom) {
    const {JSDOM} = await import('jsdom');
    const {window} = new JSDOM();
    Object.assign(globalThis, {window, document: window.document, Element: window.Element, SVGElement: window.SVGElement});
  }
  const {default: mermaid} = await import(name);
  mermaid.initialize({startOnLoad: false});
  return mermaid;
}

export async function graphFromMermaid(mermaid, source) {
  const {db} = await mermaid.mermaidAPI.getDiagramFromText(source);
  return fieldGraph(db.getDirection(),
    [...db.getVertices()].map(([id, node]) => ({id, label: node.text, shape: node.type ?? 'square'})),
    db.getSubGraphs().map(group => ({id: group.id, label: group.title, nodes: group.nodes})),
    db.getEdges().map(edge => ({
      from: edge.start, to: edge.end, label: edge.text,
      style: edge.stroke === 'thick' || edge.stroke === 'normal' ? 'solid' : edge.stroke,
      weight: edge.stroke === 'thick' ? 'thick' : 'normal', arrow: edge.type, length: edge.length,
    })));
}
