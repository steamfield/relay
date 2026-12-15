const id = '[A-Za-z][A-Za-z0-9_]*';
const idPattern = new RegExp('^' + id + '$');
const reserved = new Set(['end', 'subgraph', 'graph', 'flowchart', 'direction']);
const nodeKeywords = new Set(['style', 'linkStyle', 'class', 'classDef', 'interpolate', 'click', 'call', 'href']);
const groupKeywords = new Set(['default', 'interpolate']);
function graphId(value, range, keywords) {
  const name = identifier(value, range);
  if (keywords.has(name)) {
    fail('E_UNSUPPORTED', range, 'Mermaid interprets this ID as syntax.', 'Rename the ID and its references, for example to ' + name + '_id. Keep the display label.');
  }
  return name;
}
const commands = new Set('relay view summary kind subtitle rows poster step send then owner state'.split(' '));
const connectors = {
  '-->': ['solid', 'normal'],
  '-.->': ['dotted', 'normal'],
  '==>': ['solid', 'thick'],
};

export function commandLine(line) {
  return /^[ \t]*%%@([^ \t\r\n]+)(?=[ \t\r\n]|$)/.exec(line);
}

export function stripCommands(source) {
  // Keep line breaks and UTF-16 offsets so the same coordinates still index the source.
  return source.replace(/[^\r\n]+/g, line => commands.has(commandLine(line)?.[1]) ? ' '.repeat(line.length) : line);
}

function fail(code, range, message, repair, related) {
  const diagnostic = {code, range, message, repair};
  if (related) diagnostic.related = related;
  throw Object.assign(new Error(message), {diagnostic});
}

function plain(text, range, limit) {
  if (!text.trim() || /[<>\x00-\x1f\x7f]|&(?:#\w+|\w+);|#(?:\d+|\w+);|[*\x60]|__|~~/.test(text)) {
    fail('E_SYNTAX', range, 'Expected nonempty plain text.', 'Remove markup and control characters.');
  }
  if ([...text].length > limit) fail('E_LIMIT', range, 'Text exceeds ' + limit + ' code points.', 'Shorten the text.');
  return text.trim();
}

function identifier(value, range) {
  if (!idPattern.test(value) || reserved.has(value)) {
    fail('E_SYNTAX', range, 'Invalid ID.', 'Use letters, digits or underscores, starting with a letter, and avoid reserved words.');
  }
  return value;
}

export function scan(source) {
  const origin = {start: 0, end: 0, line: 1, column: 1, endColumn: 1};
  if (typeof source !== 'string' || !source.trim()) fail('E_INPUT', origin, 'Expected a graph string.', 'Provide a nonblank flowchart.');
  if (Buffer.byteLength(source) > 32768) fail('E_LIMIT', origin, 'Block exceeds 32 KiB.', 'Split the explanation.');
  const nodes = new Map();
  const groups = new Map();
  const edges = [];
  const commandRows = [];
  const links = new Map();
  let direction;
  let group;
  let groupRange;
  let headerRange;
  let offset = 0;
  let lineNumber = 0;
  for (const original of source.split('\n')) {
    const lineStart = offset;
    offset += original.length + 1;
    lineNumber++;
    const line = original.replace(/\r$/, '');
    const row = line.trim();
    const leading = line.length - line.trimStart().length;
    const range = (at = 0, size = row.length - at) => ({
      start: lineStart + leading + at, end: lineStart + leading + at + size,
      line: lineNumber, column: leading + at + 1, endColumn: leading + at + size + 1,
    });
    if (!row) continue;
    if (row.startsWith('%%{')) fail('E_UNSUPPORTED', range(), 'Mermaid configuration is outside the subset.', 'Remove it or use Mermaid directly.');
    if (row.startsWith('%%@')) {
      const name = commandLine(row)?.[1];
      if (!name) fail('E_SYNTAX', range(), 'Missing Relay command name.', 'Put the command immediately after %%@.');
      if (!direction || group) fail('E_SYNTAX', range(), 'Command before graph completion.', 'Put Relay commands after the graph.');
      commandRows.push({row, name, range: range(), span: rangeForLine(range, lineNumber)});
      continue;
    }
    if (row.startsWith('%%')) continue;
    if (!direction) {
      const match = /^(?:graph|flowchart)[ \t]+(LR|RL|TB|TD|BT)$/.exec(row);
      if (!match) {
        const unsupported = /^(?:---$|sequenceDiagram\b|classDiagram\b|stateDiagram(?:-v2)?\b)/.test(row);
        fail(unsupported ? 'E_UNSUPPORTED' : 'E_SYNTAX', range(), 'Expected a flowchart header.', 'Use flowchart LR or another supported direction.');
      }
      direction = match[1] === 'TD' ? 'TB' : match[1];
      headerRange = range();
      continue;
    }
    if (commandRows.length) fail('E_SYNTAX', range(), 'Graph resumes after commands.', 'Move the statement above %%@relay.');
    if (row === 'end') {
      if (!group) fail('E_SYNTAX', range(), 'Unexpected end.', 'Remove end or add a subgraph.');
      if (!group.nodes.length) fail('E_SYNTAX', range(), 'Empty group.', 'Declare at least one member.');
      group = undefined;
      continue;
    }
    if (/^subgraph(?:[ \t]|$)/.test(row)) {
      const match = new RegExp('^subgraph[ \\t]+(' + id + ')\\[([^\\[\\]]+)\\]$').exec(row);
      if (group || !match) fail('E_UNSUPPORTED', range(), 'Expected a single-level named group.', 'Use subgraph id[Title] with no nesting.');
      const idPosition = row.indexOf(match[1], 8);
      const nameRange = range(idPosition, match[1].length);
      const name = graphId(match[1], nameRange, groupKeywords);
      const prior = groups.get(name) ?? nodes.get(name);
      if (prior) fail('E_CONFLICT', nameRange, 'Group ID already used.', 'Rename this group.', prior.idRange);
      const labelRange = range(idPosition + name.length + 1, match[2].length);
      group = {id: name, label: plain(match[2], labelRange, 80), nodes: [], idRange: nameRange, labelRange, range: range()};
      groupRange = range();
      groups.set(name, group);
      if (groups.size > 6) fail('E_LIMIT', range(), 'Too many groups.', 'Split the explanation.');
      continue;
    }
    if (/^(?:classDef|class|style|linkStyle|click|direction)(?:[ \t]|$)/.test(row) &&
        !/^[A-Za-z]+(?:[ \t]+(?:-->|-\.->|==>)|$)/.test(row)) {
      fail('E_UNSUPPORTED', range(), 'Mermaid graph feature is outside the subset.', 'Remove the rule or use Mermaid directly.');
    }

    let cursor = 0;
    const node = () => {
      const start = cursor;
      const match = new RegExp('^' + id).exec(row.slice(start));
      if (!match) fail('E_SYNTAX', range(start), 'Expected a node ID.', 'Declare or reference a node.');
      const idRange = range(start, match[0].length);
      const name = graphId(match[0], idRange, nodeKeywords);
      cursor += name.length;
      const delimited = [
        ['["', '"]', 'square'], ['[(', ')]', 'cylinder'],
        ['[', ']', 'square'], ['(', ')', 'round'], ['{', '}', 'diamond'],
      ].find(([open]) => row.startsWith(open, cursor));
      if (/^(?:@\{|\[\[|\(\(|\[\s*[/\\]|\{\{|\[\s*&)/.test(row.slice(cursor))) {
        fail('E_UNSUPPORTED', range(cursor), 'Mermaid node shape or attributes are outside the subset.', 'Use a documented node shape.');
      }
      let label = name;
      let shape = 'square';
      let labelRange;
      if (delimited) {
        const [open, close, type] = delimited;
        const labelStart = cursor + open.length;
        const end = row.indexOf(close, labelStart);
        if (end < 0) fail('E_SYNTAX', range(cursor), 'Unclosed node label.', 'Close the label with ' + close + '.');
        const content = row.slice(labelStart, end);
        labelRange = range(labelStart, content.length);
        if ((open === '["' ? /["\x60]/ : /[\[\]{}()|"\x60]/).test(content)) {
          fail('E_SYNTAX', labelRange, 'Unexpected delimiter in label.', 'Use a quoted rectangular label for brackets.');
        }
        label = plain(content, labelRange, 80);
        shape = type;
        cursor = end + close.length;
      }
      if (groups.has(name)) fail('E_REFERENCE', idRange, 'Group used as a node.', 'Connect to a member of the group.');
      const previous = nodes.get(name);
      if (previous && group && previous.group !== group.id) {
        fail('E_CONFLICT', idRange, 'Node already occurs outside this group.', 'Declare group members first and in one group.', previous.idRange);
      }
      if (labelRange && previous?.labelRange) {
        fail('E_CONFLICT', idRange, 'Node already has an explicit declaration.', 'Keep one explicit declaration.', previous.idRange);
      }
      if (!previous && group) group.nodes.push(name);
      if (!previous || labelRange) {
        nodes.set(name, {id: name, label, shape, group: group?.id ?? previous?.group ?? null, idRange, labelRange, range: range(start, cursor - start)});
      }
      if (nodes.size > 24) fail('E_LIMIT', idRange, 'Too many nodes.', 'Split the explanation.');
      return name;
    };

    let from = node();
    while (cursor < row.length) {
      const rest = row.slice(cursor);
      const wire = /^[ \t]+(-->|-\.->|==>)(?:\|([^|]*)\|)?[ \t]+/.exec(rest);
      if (!wire) {
        const unsupported = /^[ \t]*(?:[&;]|---|--[ \t]|<--|==[ \t]|~~~|[A-Za-z]\w*@)/.test(rest);
        fail(unsupported ? 'E_UNSUPPORTED' : 'E_SYNTAX', range(cursor), 'Expected a spaced directed connector.', 'Use a --> b, a -.-> b or a ==> b.');
      }
      const label = wire[2];
      const wireStart = cursor + wire[0].indexOf(wire[1]);
      const wireRange = range(wireStart, wire[1].length + (label === undefined ? 0 : label.length + 2));
      const labelRange = label === undefined ? undefined : range(wireStart + wire[1].length + 1, label.length);
      if (labelRange && /[\[\]{}()"]/.test(label)) fail('E_SYNTAX', labelRange, 'Unexpected delimiter in link label.', 'Use a plain link label.');
      cursor += wire[0].length;
      const to = node();
      const key = from + '>' + to;
      if (from === to || links.has(key)) fail('E_CONFLICT', wireRange, 'Self-link or duplicate directed link.', 'Connect different nodes once per direction.', links.get(key));
      links.set(key, wireRange);
      const [style, weight] = connectors[wire[1]];
      edges.push({from, to, style, weight, label: labelRange ? plain(label, labelRange, 40) : '', range: wireRange, labelRange});
      if (edges.length > 40) fail('E_LIMIT', wireRange, 'Too many links.', 'Split the explanation.');
      from = to;
    }
  }
  if (group) fail('E_SYNTAX', groupRange, 'Group has no end.', 'Add end after its members.');
  if (!nodes.size) fail('E_SYNTAX', headerRange ?? origin, 'Graph has no nodes.', 'Declare a node.');
  const story = parseCommands(commandRows, nodes, links);
  return {direction, headerRange, nodes: [...nodes.values()], groups: [...groups.values()], edges, ...story};
}

// Capture the original coordinates before the scanner moves to the next line.
function rangeForLine(range, line) {
  const {start, column} = range(0, 0);
  return (at, size) => ({start: start + at, end: start + at + size, line, column: column + at, endColumn: column + at + size});
}

function parseCommands(rows, nodes, links) {
  const steps = [];
  const metadata = [];
  const seen = new Map();
  const stepIds = new Map();
  const owners = new Map();
  let step;
  let phase;
  let poster;
  let version;
  const connected = (a, b) => links.has(a + '>' + b) || links.has(b + '>' + a);
  const allowed = {
    kind: ['service', 'client', 'worker', 'queue', 'host', 'gateway', 'external'],
    state: ['idle', 'running', 'waiting', 'done', 'failed'],
    send: ['attention', 'blocked'],
  };

  function finishPhase() {
    if (!phase) return;
    if (step.phases.length > 1 && !phase.sends.size) {
      fail('E_SYNTAX', phase.range, 'A split phase has no send.', 'Add a send or remove the separator.');
    }
    for (const [resource, action] of phase.owners) {
      const holder = action.args[1];
      if (holder === '-') owners.delete(resource);
      else {
        for (const send of phase.sends.values()) {
          if (send.args[0] === holder && send.args[2] === resource && send.args[4] === 'blocked') {
            fail('E_CONFLICT', action.range, 'A blocked send cannot grant ownership.', 'Remove the grant or put a successful acquisition in a later phase.', send.range);
          }
        }
        owners.set(resource, action.args[1]);
      }
    }
    phase.holds = Object.fromEntries(owners);
  }

  function finishStep() {
    if (!step) return;
    finishPhase();
    const travel = step.phases.filter(item => item.sends.size).length * 700;
    if (step.duration !== null && step.duration < travel + 800) {
      fail('E_SYNTAX', step.range, 'Duration leaves too little reading time.', 'Use at least ' + (travel + 800) + 'ms.');
    }
  }

  for (const {row, name, range, span} of rows) {
    const syntax = repair => fail('E_SYNTAX', range, 'Malformed or misplaced ' + name + ' command.', repair);
    if (!commands.has(name)) fail('E_UNSUPPORTED', span(3, name.length), 'Unknown Relay command.', 'Use a documented Relay command.');
    if (name !== 'relay' && version === undefined) syntax('Put %%@relay 1 before Relay commands.');
    const args = [];
    let cursor = 3 + name.length;
    while (cursor < row.length) {
      const arg = /^[ \t]+("(?:[^"\\]|\\["\\])*"|[^" \t]+)(?=[ \t]|$)/.exec(row.slice(cursor));
      if (!arg) {
        const badStart = cursor + (/^[ \t]*/.exec(row.slice(cursor))[0].length);
        fail('E_SYNTAX', span(badStart, row.length - badStart), 'Malformed command argument.', 'Use double quotes and escape only quotes and backslashes.');
      }
      const text = arg[1];
      const at = cursor + arg[0].length - text.length;
      args.push({text, range: span(at, text.length)});
      cursor += arg[0].length;
    }
    const count = (min, max = min) => {
      if (args.length < min || args.length > max) syntax('Check the number and order of arguments.');
    };
    const value = index => args[index]?.text;
    const token = index => args[index]?.range ?? range;
    const quoted = (index, limit) => {
      const raw = value(index);
      if (!raw?.startsWith('"')) syntax('Use a double-quoted string.');
      return plain(raw.slice(1, -1).replace(/\\(["\\])/g, '$1'), token(index), limit);
    };
    const ref = index => {
      const name = identifier(value(index), token(index));
      if (!nodes.has(name)) fail('E_REFERENCE', token(index), 'Unknown node ' + name + '.', 'Use one of: ' + [...nodes.keys()].join(', ') + '.');
      return name;
    };
    const enumValue = index => {
      if (!allowed[name].includes(value(index))) {
        if (value(index)?.startsWith('"')) syntax('Use an unquoted value.');
        fail('E_UNSUPPORTED', token(index), 'Unsupported ' + name + ' value.', 'Choose ' + allowed[name].join(', ') + '.');
      }
    };
    const unique = (map, key, at = range) => {
      const previous = map.get(key);
      if (previous) fail('E_CONFLICT', at, 'Duplicate ' + name + '.', 'Keep one declaration or write per phase.', previous.range ?? previous);
    };
    const newPhase = () => ({range, sends: new Map(), states: new Map(), owners: new Map()});
    const action = {name, args: args.map(arg => arg.text), range, argumentRanges: args.map(arg => arg.range)};
    if (name === 'relay') {
      count(1);
      unique(seen, name);
      if (!/^[0-9]+$/.test(value(0))) syntax('Use %%@relay 1.');
      if (value(0) !== '1') fail('E_UNSUPPORTED', token(0), 'Unsupported Relay version.', 'Use version 1.');
      version = 1;
      seen.set(name, range);
    } else if (name === 'step') {
      count(2, 4);
      finishStep();
      const stepId = identifier(value(0), token(0));
      unique(stepIds, stepId, token(0));
      let duration = null;
      if (args.length !== 2) {
        if (args.length !== 4 || value(2) !== 'for' || !/^\d+ms$/.test(value(3))) syntax('Use for 4000ms after the caption.');
        duration = Number(value(3).slice(0, -2));
        if (duration < 1500 || duration > 15000) syntax('Use 1500ms through 15000ms.');
      }
      phase = newPhase();
      step = {id: stepId, caption: quoted(1, 140), duration, range, phases: [phase]};
      stepIds.set(stepId, token(0));
      steps.push(step);
      if (steps.length > 40) fail('E_LIMIT', range, 'Too many steps.', 'Split the explanation.');
    } else if (['send', 'then', 'owner', 'state'].includes(name)) {
      if (!phase) syntax('Start a step before actions.');
      if (name === 'then') {
        count(0);
        if (!phase.sends.size) syntax('Put a send in each split phase.');
        finishPhase();
        phase = newPhase();
        step.phases.push(phase);
        if (step.phases.length > 4) fail('E_LIMIT', range, 'Too many phases.', 'Start another step.');
      } else if (name === 'send') {
        count(3, 5);
        const from = ref(0);
        const to = ref(2);
        if (value(1) !== '->') syntax('Use sender -> receiver.');
        if (!connected(from, to)) fail('E_REFERENCE', token(2), 'Send has no graph link.', 'Declare a link between these nodes.');
        if (args.length > 3) quoted(3, 40);
        if (args.length === 5) enumValue(4);
        const forward = from + '>' + to;
        const link = links.has(forward) ? forward : to + '>' + from;
        unique(phase.sends, link);
        phase.sends.set(link, action);
        if (phase.sends.size > 6) fail('E_LIMIT', range, 'Too many simultaneous sends.', 'Split the phase.');
      } else if (name === 'owner') {
        count(2);
        const resource = ref(0);
        unique(phase.owners, resource);
        const holder = value(1) === '-' ? '-' : ref(1);
        if (holder !== '-' && holder !== resource && !connected(resource, holder)) {
          fail('E_REFERENCE', token(1), 'Holder has no graph link to the resource.', 'Connect the two nodes.');
        }
        if (holder === resource || (holder === '-' ? !owners.has(resource) : owners.has(resource))) {
          fail('E_CONFLICT', token(1), 'Invalid hold transition.', 'Acquire a free resource or release an existing hold.');
        }
        phase.owners.set(resource, action);
      } else {
        count(2, 3);
        const target = ref(0);
        enumValue(1);
        if (args.length === 3) quoted(2, 40);
        unique(phase.states, target);
        phase.states.set(target, action);
      }
    } else {
      if (step) syntax('Put metadata before the first step.');
      let key = name;
      if (name === 'view') {
        if (metadata.length) syntax('Put view immediately after the marker.');
        count(1, 2);
        const path = value(0).split('.');
        for (const segment of path) identifier(segment, token(0));
        if (path.length === 1) {
          count(2);
          quoted(1, 80);
        } else count(1);
      } else if (name === 'summary') {
        count(1);
        quoted(0, 300);
      } else if (name === 'poster') {
        count(1);
        poster = {id: identifier(value(0), token(0)), range: token(0)};
      } else {
        count(2, name === 'rows' ? 7 : 2);
        const target = ref(0);
        key += ':' + target;
        if (name === 'subtitle') quoted(1, 40);
        else {
          if (!['square', 'round'].includes(nodes.get(target).shape)) {
            fail('E_UNSUPPORTED', token(0), 'Metadata requires a rectangular or rounded node.', 'Choose a node of a supported shape.');
          }
          if (name === 'kind') enumValue(1);
          else {
            const neighbors = new Map();
            for (let index = 1; index < args.length; index++) {
              const neighbor = ref(index);
              if (!connected(target, neighbor)) fail('E_REFERENCE', token(index), 'Row target is not a direct neighbor.', 'Choose a connected node.');
              unique(neighbors, neighbor, token(index));
              neighbors.set(neighbor, token(index));
            }
          }
        }
      }
      unique(seen, key);
      seen.set(key, range);
      metadata.push(action);
    }
  }
  finishStep();
  if (poster && !stepIds.has(poster.id)) fail('E_REFERENCE', poster.range, 'Poster step is missing.', 'Choose a declared step.');
  return {version, metadata, steps};
}

export function emphasis({nodes, edges, steps}) {
  const explicit = edges.filter(edge => edge.weight === 'thick');
  const key = edge => edge.from + '>' + edge.to;
  if (steps.length) {
    return {
      resting: [],
      alignment: explicit.map(key),
      holds: steps.map(step => step.phases.map(phase => phase.holds)),
    };
  }
  if (explicit.length) return {resting: explicit.map(key)};
  if (nodes.length < 2 || edges.length !== nodes.length - 1 || edges.some(edge => edge.style !== 'solid')) return {resting: []};
  const outgoing = new Map(edges.map(edge => [edge.from, edge.to]));
  const incoming = new Set(edges.map(edge => edge.to));
  if (outgoing.size !== edges.length || incoming.size !== edges.length) return {resting: []};
  const start = nodes.find(node => !incoming.has(node.id));
  const visited = new Set();
  for (let current = start?.id; current && !visited.has(current); current = outgoing.get(current)) {
    visited.add(current);
  }
  return {resting: visited.size === nodes.length ? edges.map(key) : []};
}
