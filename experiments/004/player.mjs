import { sample } from './sample.mjs';

export function mediaMotion() {
  const query = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    get: () => !query.matches,
    subscribe(callback) {
      query.addEventListener('change', callback);
      return () => query.removeEventListener('change', callback);
    },
  };
}

export function createPlayer(createClock, { scene, sentinel, motion, paint, loop = false }) {
  let current = sample(scene, scene.poster);
  let unstarted = true;
  let destroyed = false;
  let internal = false;
  let wasReduced = !motion.get();
  let wantsPlay = false;
  const duration = scene.total + (loop ? 3000 : 0);
  paint(current);
  const render = elapsed => {
    current = sample(scene, elapsed);
    paint(current);
  };
  const clock = createClock(sentinel, {
    autoStart: false, reducedPolicy: 'hold', threshold: 0, duration, motion,
    onFrame(elapsed) {
      if (!internal && !destroyed && elapsed <= scene.total) render(elapsed);
      else if (!internal && !destroyed && current.t < scene.total) render(scene.total);
    },
  });
  function selectTime(ms) {
    internal = true;
    try {
      wantsPlay = false;
      unstarted = false;
      clock.pause();
      clock.seek(ms);
      render(clock.getState().elapsed);
    } finally {
      internal = false;
    }
  }
  const unsubscribe = clock.subscribe(() => {
    if (internal || destroyed) return;
    const state = clock.getState();
    if (state.reduced !== wasReduced) {
      wasReduced = state.reduced;
      if (state.reduced) {
        wantsPlay = false;
        if (unstarted) clock.pause();
        else selectTime(scene.steps.find(step => step.id === current.step).settle);
        return;
      }
    }
    if (loop && wantsPlay && state.complete && !state.reduced) clock.replay();
  });
  return {
    play() {
      if (destroyed || wasReduced) return;
      wantsPlay = true;
      if (unstarted) {
        unstarted = false;
        render(0);
      }
      if (clock.getState().complete) clock.replay();
      else clock.play();
    },
    pause() {
      if (destroyed) return;
      wantsPlay = false;
      clock.pause();
    },
    select(id) {
      if (destroyed) return;
      const step = scene.steps.find(step => step.id === id);
      if (step) selectTime(step.settle);
    },
    seek(ms) {
      if (destroyed || typeof ms !== 'number' || !Number.isFinite(ms)) return;
      selectTime(Math.min(scene.total, Math.max(0, ms)));
    },
    redraw() {
      if (!destroyed) paint(current);
    },
    get sceneTime() { return current.t; },
    get elapsed() { return clock.getState().elapsed; },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribe();
      clock.destroy();
    },
  };
}
