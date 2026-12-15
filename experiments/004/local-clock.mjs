// Same public surface used by the adapter. Uncapped visible rAF deltas are the clock comparison.
export function createLocalClock(sentinel, { duration, motion, onFrame }) {
  let elapsed = 0;
  let running = false;
  let inView = false;
  let paused = true;
  let reduced = !motion.get();
  let destroyed = false;
  let last;
  let frame;
  const listeners = new Set();
  const getState = () => ({ elapsed, reduced, complete: elapsed >= duration, playing: running });
  const sync = () => {
    const play = !destroyed && !paused && inView && document.visibilityState !== 'hidden' &&
      !reduced && elapsed < duration;
    if (play !== running) {
      running = play;
      last = undefined;
      if (!play && frame !== undefined) {
        cancelAnimationFrame(frame);
        frame = undefined;
      }
    }
    if (running && frame === undefined) frame = requestAnimationFrame(tick);
    if (!destroyed) for (const listener of [...listeners]) listener();
  };
  const seek = ms => {
    if (destroyed) return;
    const next = Math.min(duration, Math.max(0, ms));
    if (next !== elapsed) {
      elapsed = next;
      onFrame(elapsed);
    }
    sync();
  };
  function tick(now) {
    frame = undefined;
    if (!running) return;
    const advance = last === undefined ? 0 : Math.max(0, now - last);
    last = now;
    seek(elapsed + advance);
  }
  const observer = new IntersectionObserver(entries => {
    inView = entries.at(-1).isIntersecting;
    sync();
  });
  const unwatch = motion.subscribe(() => {
    reduced = !motion.get();
    sync();
  });
  observer.observe(sentinel);
  document.addEventListener('visibilitychange', sync);
  return {
    getState,
    play() { paused = false; sync(); },
    pause() { paused = true; sync(); },
    replay() { paused = false; seek(0); },
    seek,
    subscribe(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    destroy() {
      destroyed = true;
      sync();
      listeners.clear();
      observer.disconnect();
      unwatch();
      document.removeEventListener('visibilitychange', sync);
    },
  };
}
