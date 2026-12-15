const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');

const fixtureRanges = {
  'relay-walkthrough.md': [[5, 9], [15, 33], [41, 48]],
  'shop.md': [
    [5, 30, 'shop'], [32, 42, 'shop.payments'],
    [44, 65, 'shop.payments.retry'], [67, 78, 'shop.orders'],
  ],
  'unicode.md': [[1, 5]],
};
const shopPaths = fixtureRanges['shop.md'].map(range => range[2]);
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 32" width="180" height="32" role="img" aria-label="Local diagram placeholder"><rect width="180" height="32" rx="4" fill="#5572b0"/><path d="M20 16h140" stroke="white"/></svg>';

function figure(line, view = '', generation = '') {
  return `<figure data-relay-line="${line}" data-relay-view="${view}" data-generation="${generation}" class="code-line" data-line="${line - 1}">${svg}</figure>`;
}

function extendMarkdownIt(md) {
  if (process.env.RELAY_SPIKE_MODE === 'side-only') return md;
  // Identify all marked top-level sibling fences in a single core pass.
  md.core.ruler.push('relay-owner', state => {
    const byView = new Map();
    for (const token of state.tokens) {
      if (token.type !== 'fence' || token.info.trim() !== 'mermaid' ||
          !/^\s*%%@relay 1\s*$/m.test(token.content)) continue;
      const view = token.content.match(/^\s*%%@view ([\w.]+)/m)?.[1];
      token.meta = {relay: true, view};
      if (view && shopPaths.includes(view)) byView.set(view, token);
    }
    const group = [...byView.values()];
    if (group.length === shopPaths.length &&
        shopPaths.every((view, index) => group[index] === byView.get(view)) &&
        group.every((token, index) => !index ||
          state.tokens.indexOf(token) === state.tokens.indexOf(group[index - 1]) + 1)) {
      group[0].meta.group = group;
      for (const child of group.slice(1)) child.meta.grouped = true;
    }
  });
  const renderFence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, index, ...args) => {
    const token = tokens[index];
    if (!token.meta?.relay) return renderFence(tokens, index, ...args);
    if (token.meta.grouped) return '';
    if (token.meta.group) {
      const children = token.meta.group.map(t => figure(t.map[0] + 1, t.meta.view));
      return `<section data-relay-group="shop">${children.join('')}</section>`;
    }
    return figure(token.map[0] + 1, token.meta.view);
  };
  return md;
}

function activate(context) {
  let panel;
  let generation = 0;
  const trace = [];
  function openSide() {
    const editor = vscode.window.activeTextEditor;
    if (editor?.document.languageId !== 'markdown') return;
    if (!panel) {
      panel = vscode.window.createWebviewPanel('relay-spike', 'Relay Spike', {
        viewColumn: vscode.ViewColumn.Beside, preserveFocus: true,
      }, {enableScripts: true, localResourceRoots: []});
      panel.onDidDispose(() => { panel = undefined; generation++; });
      panel.webview.onDidReceiveMessage(async message => {
        if (message?.type !== 'reveal' || message.generation !== generation) return;
        const document = editorSource?.document;
        if (!document || document.version !== shownVersion || path.basename(document.uri.fsPath) !== 'unicode.md') return;
        const text = document.lineAt(3).text;
        const offset = text.indexOf('INVALID');
        if (offset === -1) return;
        const range = new vscode.Range(3, offset, 3, offset + 'INVALID'.length);
        const source = await vscode.window.showTextDocument(document, editorSource.viewColumn);
        source.selection = new vscode.Selection(range.start, range.end);
        source.revealRange(range);
      });
    }
    schedule(editor);
  }

  let editorSource;
  let shownVersion;
  function schedule(editor) {
    if (!panel) return;
    const target = panel;
    const {document} = editor;
    const revision = document.version;
    const name = path.basename(document.uri.fsPath);
    const ranges = fixtureRanges[name] ?? [];
    const text = document.getText();
    const id = ++generation;
    editorSource = editor;
    // Give the runner time to switch documents while this revision is pending.
    const delay = text.includes('slow-control') ? 1500 : 100;
    setTimeout(() => {
      if (panel !== target) {
        trace.push({result: 'disposed', name, id});
        return;
      }
      if (process.env.RELAY_SPIKE_MODE !== 'stale' &&
          (id !== generation || document.version !== revision)) {
        trace.push({result: 'discarded', name, id});
        return;
      }
      const figures = ranges.map(([line, , view]) => figure(line, view, id)).join('');
      shownVersion = revision;
      const diagnostic = name === 'unicode.md'
        ? '<button id="diagnostic">Reveal Unicode diagnostic</button>' : '';
      target.webview.html = `<!doctype html><html><head><meta charset="UTF-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-relay006'; script-src 'nonce-relay006'">
        <style nonce="relay006">body {color:var(--vscode-editor-foreground);background:var(--vscode-editor-background);}</style>
        </head><body data-source="${name}" data-version="${revision}" data-generation="${id}">
        <h1>Relay preview</h1><section data-relay-group="${name === 'shop.md' ? 'shop' : ''}">${figures}</section>${diagnostic}
        <script nonce="relay006">const api = acquireVsCodeApi(); document.querySelector('#diagnostic')?.addEventListener('click', () => api.postMessage({type:'reveal', generation:${id}}));</script>
        </body></html>`;
      trace.push({result: 'shown', name, id, revision});
    }, delay);
  }
  context.subscriptions.push(
    vscode.commands.registerCommand('relaySpike.preview', openSide),
    vscode.window.onDidChangeActiveTextEditor(editor => {
      if (editor?.document.languageId === 'markdown' && panel && editor.document !== editorSource?.document) schedule(editor);
    }),
    vscode.workspace.onDidChangeTextDocument(({document, contentChanges}) => {
      if (contentChanges.length && document === editorSource?.document) schedule(editorSource);
    }),
    {dispose: () => panel?.dispose()},
  );
  control(context, trace);
  return {extendMarkdownIt};
}

function control(context, trace) {
  const root = process.env.RELAY_SPIKE_ROOT;
  if (!root) return;
  const request = path.join(root, 'request.json');
  const response = path.join(root, 'response.json');
  async function run({command, name, text, theme, order, append}) {
    if (command === 'status') {
      const editor = vscode.window.activeTextEditor;
      return {
        trusted: vscode.workspace.isTrusted,
        version: vscode.version,
        active: editor && path.basename(editor.document.uri.fsPath),
        selection: editor && [editor.selection.start.line, editor.selection.start.character, editor.selection.end.character],
        selectedText: editor?.document.getText(editor.selection),
        builtInActive: vscode.extensions.getExtension('vscode.mermaid-markdown-features')?.isActive,
        theme: vscode.window.activeColorTheme.kind,
        trace,
      };
    }
    if (command === 'activate') {
      const activation = [];
      for (const id of order) {
        const extension = vscode.extensions.getExtension(id);
        await extension.activate();
        activation.push([extension.id, extension.isActive]);
      }
      return activation;
    }
    if (command === 'theme') {
      return vscode.workspace.getConfiguration('workbench').update('colorTheme', theme, true);
    }
    if (name) {
      const uri = vscode.Uri.file(path.join(root, 'workspace', name));
      const doc = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
      if (text) {
        const position = append ? doc.positionAt(doc.getText().length) : new vscode.Position(0, 0);
        await editor.edit(edit => edit.insert(position, text));
      }
      return {version: doc.version, dirty: doc.isDirty};
    }
    return vscode.commands.executeCommand(command);
  }
  const timer = setInterval(async () => {
    if (!fs.existsSync(request)) return;
    const raw = fs.readFileSync(request, 'utf8');
    fs.unlinkSync(request);
    try {
      fs.writeFileSync(response, JSON.stringify({value: await run(JSON.parse(raw))}));
    } catch (error) {
      fs.writeFileSync(response, JSON.stringify({error: String(error.stack ?? error)}));
    }
  }, 75);
  context.subscriptions.push({dispose: () => clearInterval(timer)});
}

exports.activate = activate;
