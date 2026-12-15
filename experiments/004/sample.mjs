export function applyWrites(facts, writes) {
  for (const [id, field, value, detail] of writes) {
    facts[id] = { ...facts[id], [field]: value };
    if (field === 'state') facts[id].detail = detail;
  }
}

export function sample(scene, time) {
  const t = Math.max(0, Math.min(time, scene.total));
  const step = scene.steps.find(step => t < step.end) ?? scene.steps.at(-1);
  let facts = { ...step.checkpoint };
  const outcomes = [];
  let flights = [];
  for (const phase of step.timed) {
    if (t >= phase.arrive) {
      if (scene.format === 'snapshots') facts = phase.after;
      else applyWrites(facts, phase.writes);
      outcomes.push(...phase.transfers);
      continue;
    }
    flights = phase.transfers.map(transfer => {
      const distance = transfer.length * ((t - phase.depart) / (phase.arrive - phase.depart));
      return { ...transfer, distance, routeOffset: transfer.reverse ? transfer.length - distance : distance };
    });
    break;
  }
  return { t, step: step.id, caption: step.caption, settled: t >= step.settle, facts, outcomes, flights };
}
