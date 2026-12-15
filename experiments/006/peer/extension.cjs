exports.activate = () => ({
  extendMarkdownIt(md) {
    md.core.ruler.before('inline', 'peer-diagram-owner', state => {
      for (const token of state.tokens) {
        if (token.type !== 'fence' || token.info.trim() !== 'mermaid' ||
            !token.content.includes('%%@relay 1')) continue;
        if (process.env.RELAY_SPIKE_MODE === 'claim') {
          token.type = 'peer_diagram';
        } else {
          token.attrSet('data-peer-observed', 'true');
        }
      }
    });
    md.renderer.rules.peer_diagram = () =>
      '<pre data-peer-claim="true">PEER_OWNS_MARKED_FENCE</pre>';
    return md;
  },
});
