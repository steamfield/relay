import { createClock } from 'rfc004:clock';
import { createPlayer, mediaMotion } from './player.mjs';

const svg = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);

export function mount(figure, scene, loop = false) {
  const drawing = figure.querySelector('svg');
  const caption = figure.querySelector('figcaption');
  const play = figure.querySelector('[data-play]');
  const select = figure.querySelector('[data-select]');
  const originalCaption = caption.textContent;
  const layer = svg('g');
  const labels = Object.fromEntries(Object.keys(scene.steps[0].checkpoint).map((id, i) => {
    const node = svg('text');
    node.setAttribute('x', 8);
    node.setAttribute('y', 18 + i * 20);
    layer.append(node);
    return [id, node];
  }));
  const routes = new Map();
  for (const step of scene.steps) for (const phase of step.timed) for (const send of phase.transfers) {
    if (routes.has(send.route)) continue;
    const y = 20 + routes.size * 18;
    const line = svg('line');
    line.setAttribute('x1', 185);
    line.setAttribute('x2', 185 + send.length);
    line.setAttribute('y1', y);
    line.setAttribute('y2', y);
    layer.prepend(line);
    routes.set(send.route, { line, y });
  }
  const packets = Array.from({ length: 3 }, () => {
    const dot = svg('circle');
    dot.setAttribute('r', 5);
    layer.append(dot);
    return dot;
  });
  drawing.append(layer);
  let lastOutcome;
  function paint(frame) {
    const statusKey = frame.step + ':' + frame.outcomes.length;
    if (lastOutcome !== statusKey) {
      lastOutcome = statusKey;
      caption.textContent = frame.caption;
      for (const [id, { state, owner }] of Object.entries(frame.facts)) {
        labels[id].textContent = [id, state, owner].filter(Boolean).join(' ');
      }
      const marks = new Map(frame.outcomes.map(send => [send.route, send.tone ?? 'delivered']));
      for (const [route, { line }] of routes) line.setAttribute('class', marks.get(route) ?? '');
    }
    for (const [index, dot] of packets.entries()) {
      const send = frame.flights[index];
      dot.style.display = send ? '' : 'none';
      if (send) {
        dot.setAttribute('cx', 185 + send.routeOffset);
        dot.setAttribute('cy', routes.get(send.route).y);
      }
    }
  }
  const player = createPlayer(createClock, { scene, sentinel: caption, motion: mediaMotion(), paint, loop });
  const onPlay = () => player.play();
  const onSelect = () => player.select(select.dataset.select);
  play.addEventListener('click', onPlay);
  select.addEventListener('click', onSelect);
  return {
    player,
    destroy() {
      player.destroy();
      play.removeEventListener('click', onPlay);
      select.removeEventListener('click', onSelect);
      layer.remove();
      caption.textContent = originalCaption;
    },
  };
}
