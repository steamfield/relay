// Navigation state machine for one diagram instance. Pure data, no DOM, no timers.
// The browser harness and the node tests drive the same object.
import { ancestors, breadcrumb, sampleStory, PHASE_MS } from './model.mjs';

export const POLICY = { ancestor: 'truncate', interrupt: 'replace' };

export class Navigator {
  constructor(model, rootPath, { reducedMotion = false, outlineMode = 'closed', policy = {} } = {}) {
    this.model = model;
    this.root = rootPath;
    this.current = rootPath;
    this.stack = []; // [{ view, via }]  histories are scoped to this instance
    this.entering = null; // { from, to } while an entrance is in flight; current is already the destination
    this.reducedMotion = reducedMotion;
    this.outlineMode = outlineMode; // 'closed' (article), 'sheet' (phone), 'persistent' (wide editor)
    this.outlineOpen = outlineMode === 'persistent';
    this.hidden = false;
    this.destroyed = false;
    this.policy = { ...POLICY, ...policy };
    this.live = '';
    this.liveSeq = 0;
    this.focus = null; // pending focus request, consumed by the host
    this.views = new Map(); // per view checkpoint: { mode, t, step }
    this.arrivals = [];
    this.trace = [];
    this.seq = 0;
    for (const v of model.views) if (this.model.byPath.get(v.path)) this.views.set(v.path, this.initial(v));
    this.log('init');
  }

  initial(v) {
    return v.story ? { mode: 'poster', t: 0, step: v.story.posterIndex } : { mode: 'static', t: 0, step: null };
  }
  view(p = this.current) { return this.model.byPath.get(p); }
  vs(p = this.current) { return this.views.get(p); }

  // --- navigation ---------------------------------------------------------------
  // via: { kind: 'diagram' | 'outline' | 'breadcrumb', control: string }
  enter(to, via) {
    if (this.destroyed || !this.model.byPath.has(to) || to === this.current) return false;
    // Acting on a control that lives inside the in-flight destination proves it was on screen: commit it as a visit.
    if (this.entering && via.kind === 'diagram') this.settle();
    if (this.entering) {
      // Otherwise (outline, path) the in-flight destination never settled, so it is not a visit.
      if (this.policy.interrupt === 'replace') {
        this.entering = { from: this.entering.from, to };
      } else {
        this.stack.push({ view: this.current, via });
        this.entering = { from: this.current, to };
      }
    } else {
      this.freeze(this.current);
      this.stack.push({ view: this.current, via });
      this.entering = { from: this.current, to };
    }
    this.current = to;
    this.closeOutlineForNavigation();
    this.focus = null; // decided at settle()
    this.pendingVia = via;
    this.announce();
    this.log(`enter ${to} via ${via.kind}`);
    if (this.reducedMotion) this.settle();
    return true;
  }

  settle() {
    if (!this.entering) return;
    this.entering = null;
    const via = this.pendingVia;
    this.focus = via?.kind === 'outline' && this.outlineMode === 'persistent'
      ? { kind: 'control', view: this.current, control: via.control }
      : { kind: 'heading', view: this.current };
    this.log('settle');
  }

  canBack() { return this.stack.length > 0; }

  back() {
    if (this.destroyed || !this.canBack()) return false;
    const e = this.stack.pop();
    this.freeze(this.current);
    this.entering = null;
    this.current = e.view;
    this.focus = { kind: 'control', view: e.view, control: this.returnControl(e.via) };
    this.announce();
    this.log(`back to ${e.view}`);
    return true;
  }

  // Choosing an ancestor from the path jumps over levels.
  chooseAncestor(path) {
    if (this.destroyed || path === this.current || !ancestors(this.model, this.current).includes(path)) return false;
    this.freeze(this.current);
    this.entering = null;
    const i = this.stack.map((e) => e.view).lastIndexOf(path);
    let via = null;
    if (this.policy.ancestor === 'truncate') {
      if (i >= 0) { via = this.stack[i].via; this.stack = this.stack.slice(0, i); }
    } else {
      this.stack.push({ view: this.current, via: { kind: 'breadcrumb', control: `crumb:${path}` } });
    }
    this.current = path;
    this.focus = via ? { kind: 'control', view: path, control: this.returnControl(via) } : { kind: 'heading', view: path };
    this.announce();
    this.log(`ancestor ${path}`);
    return true;
  }

  returnControl(via) {
    if (via.kind === 'outline' && this.outlineMode !== 'persistent') return 'explore-toggle';
    return via.control;
  }

  closeOutlineForNavigation() { if (this.outlineMode !== 'persistent') this.outlineOpen = false; }
  openOutline() { if (this.outlineMode === 'persistent') return; this.outlineOpen = true; this.log('outline open'); }
  dismissOutline() {
    if (this.outlineMode === 'persistent' || !this.outlineOpen) return false;
    this.outlineOpen = false;
    this.focus = { kind: 'control', view: this.current, control: 'explore-toggle' };
    this.log('outline dismiss');
    return true;
  }

  announce() {
    const b = breadcrumb(this.model, this.current).map((x) => x.title);
    this.liveSeq = (this.liveSeq || 0) + 1;
    this.live = b.length > 1 ? `${b.at(-1)}, inside ${b.slice(0, -1).join(' › ')}` : b[0];
  }

  // --- playback -----------------------------------------------------------------
  freeze(path) {
    const s = this.vs(path);
    if (s.mode === 'playing') s.mode = 'paused';
  }
  canPlay() { return !!this.view().story && !this.entering && !this.destroyed; }
  // Poster -> "Play from start". Paused -> "Continue". Done -> "Replay".
  play() {
    if (!this.canPlay()) return false;
    const s = this.vs();
    if (this.reducedMotion) return false; // continuous playback hidden under reduced motion
    if (s.mode === 'poster' || s.mode === 'done') { s.t = 0; s.step = 0; }
    s.mode = 'playing'; s.selected = undefined;
    this.log('play');
    return true;
  }
  // Instant step selection (reduced motion, or any time): show the step's settled outcome.
  inspect(s, step, i) {
    s.t = step.settleAt;
    s.step = s.selected = i;
    s.mode = 'paused';
  }
  selectStep(i) {
    const story = this.view().story, s = this.vs();
    if (!story || this.entering || this.destroyed || !Number.isInteger(i) || i < 0 || i >= story.steps.length) return false;
    this.inspect(s, story.steps[i], i);
    this.log(`select step ${i}`);
    return true;
  }
  pause() { const s = this.vs(); if (s.mode === 'playing') { s.mode = 'paused'; this.log('pause'); return true; } return false; }

  // Only the visible view advances. Hidden tabs, hidden views and entrances never do.
  tick(dt) {
    if (this.destroyed || this.hidden || this.entering || this.reducedMotion) return 0;
    const s = this.vs();
    const story = this.view().story;
    if (!story || s.mode !== 'playing') return 0;
    const t0 = s.t;
    s.t = Math.min(story.total, s.t + dt);
    for (const st of story.steps) for (const p of st.phases) {
      const at = st.start + p.end;
      if (p.sends.length && t0 < at && s.t >= at) p.sends.forEach((x) => this.arrivals.push({ view: this.current, key: `${st.id}:${x.from}->${x.to}`, at }));
    }
    if (s.t >= story.total) s.mode = 'done';
    return s.t - t0;
  }

  setHidden(h) { this.hidden = h; this.log(h ? 'tab hidden' : 'tab visible'); }

  setReducedMotion(on) {
    if (this.reducedMotion === on) return;
    this.reducedMotion = on;
    for (const [path, s] of this.views) {
      const story = this.view(path).story;
      if (on && story && (s.mode === 'playing' || s.mode === 'paused')) {
        const i = s.selected ?? story.steps.findIndex(x => s.t >= x.start && s.t < x.end);
        if (i >= 0) this.inspect(s, story.steps[i], i);
      }
    }
    this.log(on ? 'reduced motion on' : 'reduced motion off');
  }

  // What a view shows now: a frame (full motion) or a settled step (poster / reduced motion).
  frame(path = this.current) {
    const v = this.view(path), s = this.vs(path);
    if (!v.story) return null;
    if (s.mode === 'poster') return { ...sampleStory(v.story, { settledStep: v.story.posterIndex }), mode: 'poster' };
    if (s.mode === 'done' || s.selected !== undefined) {
      const index = s.mode === 'done' ? v.story.steps.length - 1 : s.selected;
      return { ...sampleStory(v.story, { settledStep: index }), mode: s.mode };
    }
    return { ...sampleStory(v.story, { t: s.t }), mode: s.mode };
  }

  destroy() { this.destroyed = true; this.entering = null; this.log('destroy'); }

  // --- evidence -----------------------------------------------------------------
  snapshot() {
    return {
      current: this.current,
      path: breadcrumb(this.model, this.current).map((x) => x.title).join(' › '),
      stack: this.stack.map((e) => e.view),
      entering: this.entering ? `${this.entering.from} -> ${this.entering.to}` : null,
      views: Object.fromEntries([...this.views].filter(([, s]) => s.mode !== 'static').map(([k, s]) => [k, `${s.mode}@${Math.round(s.t)}`])),
      focus: this.focus ? `${this.focus.kind}:${this.focus.control ?? ''}@${this.focus.view}` : null,
      live: this.live,
    };
  }
  log(action) { this.trace.push({ seq: this.seq++, action, ...this.snapshot() }); }
}

export { PHASE_MS };
