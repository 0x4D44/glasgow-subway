// Keeps the picture smooth on a machine that cannot keep up: watches how long frames take and, when they stay slow, draws fewer pixels, then drops the
// ambient occlusion pass. No three.js and no DOM here, so it can be driven by a test with made-up frame times.

/** The steps from best to lightest: the share of the full pixel ratio, whether the occlusion pass runs, and how much of the usual number of full-detail people is drawn
 *  (the rest are their far models, a tenth of the triangles). */
export const LEVELS = {
  high: [{ k: 1, ao: true, people: 1 }, { k: 0.85, ao: true, people: 0.7 }, { k: 0.7, ao: true, people: 0.5 }, { k: 0.7, ao: false, people: 0.35 }, { k: 0.55, ao: false, people: 0.2 }],
  low: [{ k: 1, ao: false, people: 1 }, { k: 0.85, ao: false, people: 0.7 }, { k: 0.7, ao: false, people: 0.4 }],
};
const SLOW = { high: 21, low: 36 };      // ms: slower than this (about 48 and 28 frames a second) and the picture is made lighter
const WINDOW = 80, SETTLE = 25;          // frames judged at a time, and frames let pass after a change (new buffers, new shaders)
const STALL = 250, RUN = 10;              // ms: a hidden tab, a hall loading - not the speed of the machine, unless as many as RUN come one after the other
const LONG = 3000, FEW = 12;             // ms: at a few frames a second a full window would take half a minute, so this long with this many frames will do
const GAIN = 0.06;                       // a step has to buy this much, or it is not the pixels that are slow

export class Governor {
  constructor(quality) { this.steps = LEVELS[quality] || LEVELS.high; this.slow = SLOW[quality] || SLOW.high; this.level = 0; this.held = false; this.idle = 0; this.before = null; this.reset(); }
  reset() { this.t = []; this.sum = 0; this.skip = SETTLE; this.wait = LONG / 2; this.run = this.run || 0; }
  get step() { return this.steps[this.level]; }
  /** One frame's time in ms. Returns the step to change to, or null. */
  frame(ms) {
    if (this.held || !(ms > 0)) return null;
    if (ms > STALL) { if (++this.run < RUN) return null; ms = Math.min(ms, 1000); } else this.run = 0;
    if (this.skip > 0 && this.wait > 0) { this.skip--; this.wait -= ms; return null; }
    this.t.push(ms); this.sum += ms; if (this.t.length < WINDOW && !(this.sum > LONG && this.t.length >= FEW)) return null;
    const m = this.t.sort((a, b) => a - b)[this.t.length >> 1]; this.t = []; this.sum = 0;
    if (this.before !== null) {
      // two steps running that bought nothing: a display locked to a low rate, or the script is what is slow. Give the pixels back and leave it alone
      this.idle = m > this.before * (1 - GAIN) ? this.idle + 1 : 0; this.before = null;
      if (this.idle >= 2 && m > this.slow) { this.level -= 2; this.held = true; return this.step; }
    }
    if (m <= this.slow || this.level >= this.steps.length - 1) return null;
    this.before = m; this.level++; this.reset(); return this.step;
  }
}
