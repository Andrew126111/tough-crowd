// Turns a stream of voice measurements into a crowd mood. No DOM, so it runs in Node tests too.
// A frame is { t: seconds, db: loudness, f0: pitch in Hz or 0 when unvoiced }.

export const median = (xs) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const semitones = (hz) => 12 * Math.log2(hz / 100);

// Spread between the 10th and 90th percentile: ignores the odd octave error from the pitch tracker.
export const pitchSpread = (f0s) => {
  if (f0s.length < 8) return null;
  const s = f0s.map(semitones).sort((a, b) => a - b);
  return s[Math.floor(s.length * 0.9)] - s[Math.floor(s.length * 0.1)];
};

// A frame counts as talking only if it has a pitch, like a voice does, and is not far below this speaker's
// usual loudness. Bumps, typing, fans, and people across the room fail one or the other.
export const talking = (f, cal) => f.f0 > 0 && f.db > Math.max(cal.floor + 6, cal.level - 20);

// Learns what is normal for this speaker, so naturally quiet or low voices are not punished.
// Returns null when no voice was heard. "faint" means the voice barely rose above the room.
export function calibrate(roomFrames, speechFrames) {
  const floor = Math.max(-75, median(roomFrames.map((f) => f.db))); // some mics output pure digital silence
  const voiced = speechFrames.filter((f) => f.f0 && f.db > floor + 6);
  if (voiced.length < 20) return null;
  const level = median(voiced.map((f) => f.db));
  const cal = { floor, level, faint: level < floor + 12 };
  const own = voiced.filter((f) => talking(f, cal));
  // At least 4 semitones, so a flat warm-up does not make a flat talk count as normal.
  return { ...cal, spread: Math.max(4, pitchSpread(own.map((f) => f.f0)) ?? 4), share: own.length / speechFrames.length };
}

// Frame-rate independent autocorrelation pitch tracker. Returns 0 when there is no clear pitch.
export function detectPitch(buf, rate) {
  const step = Math.max(1, Math.floor(rate / 12000));
  const x = [];
  for (let i = 0; i < buf.length; i += step) x.push(buf[i]);
  const r = rate / step;
  const min = Math.floor(r / 400);
  const max = Math.min(Math.floor(r / 70), Math.floor(x.length / 2));
  const n = x.length - max;
  const score = new Float32Array(max + 1);
  let best = 0;
  for (let lag = min; lag <= max; lag++) {
    let xy = 0, xx = 0, yy = 0;
    for (let i = 0; i < n; i++) {
      xy += x[i] * x[i + lag];
      xx += x[i] * x[i];
      yy += x[i + lag] * x[i + lag];
    }
    score[lag] = xy / (Math.sqrt(xx * yy) + 1e-9);
    if (score[lag] > best) best = score[lag];
  }
  if (best < 0.6) return 0;
  // The first strong peak is the true pitch; later ones are multiples of it.
  for (let lag = min + 1; lag < max; lag++) {
    if (score[lag] > best * 0.9 && score[lag] >= score[lag - 1] && score[lag] >= score[lag + 1]) return r / lag;
  }
  return 0;
}

const RATE = { good: 7, silent: -11, quiet: -9, monotone: -6 };

export class Crowd {
  constructor(cal, size = 10, rand = Math.random, { start = 60, rate = {} } = {}) {
    this.rate = rate;
    this.cal = cal;
    this.frames = [];
    this.time = { good: 0, silent: 0, quiet: 0, monotone: 0 };
    this.log = [];
    this.state = 'good';
    this.people = Array.from({ length: size }, () => ({ mood: start + rand() * 15, patience: 0.65 + rand() * 0.8 }));
  }

  get average() {
    return this.people.reduce((sum, p) => sum + p.mood, 0) / this.people.length;
  }

  push(frame) {
    const last = this.frames.at(-1);
    const dt = last ? Math.min(0.25, Math.max(0, frame.t - last.t)) : 0;
    this.start ??= frame.t;
    this.frames.push(frame);
    while (this.frames[0].t < frame.t - 6) this.frames.shift();

    this.state = this.judge(frame.t);
    this.time[this.state] += dt;
    for (const p of this.people) {
      const rate = RATE[this.state] * (this.rate[this.state] ?? 1);
      const change = rate > 0 ? rate / p.patience : rate * p.patience;
      p.mood = Math.min(100, Math.max(0, p.mood + change * dt));
    }
    this.log.push({ t: frame.t - this.start, mood: this.average, state: this.state });
    return this.state;
  }

  judge(t) {
    if (t - this.start < 2) return 'good';
    // How much of the last four seconds was talking, next to how much it was in the warm-up.
    // Shorter pauses are good speaking, not a mistake, so only a big drop counts.
    const window = this.frames.filter((f) => f.t > t - 4);
    const voiced = window.filter((f) => talking(f, this.cal));
    const usual = Math.min(0.5, Math.max(0.25, this.cal.share ?? 0.5));
    if (voiced.length / window.length < usual * 0.4) return 'silent';
    const recent = voiced.filter((f) => f.t > t - 3);
    if (recent.length > 8 && median(recent.map((f) => f.db)) < this.cal.level - 7) return 'quiet';
    if (t - this.start > 5) {
      const spread = pitchSpread(this.frames.filter((f) => talking(f, this.cal)).map((f) => f.f0));
      if (spread !== null && spread < this.cal.spread * 0.55) return 'monotone';
    }
    return 'good';
  }

  // The five seconds in which the crowd's mood fell the most.
  worstMoment() {
    let worst = null;
    let j = 0;
    for (let i = 0; i < this.log.length; i++) {
      while (this.log[i].t - this.log[j].t > 5) j++;
      const drop = this.log[j].mood - this.log[i].mood;
      if (drop > 5 && (!worst || drop > worst.drop)) worst = { t: this.log[j].t, drop, from: j, to: i };
    }
    if (!worst) return null;
    // Name the problem that filled most of the slide, not whatever happened in its last instant.
    const count = {};
    for (const l of this.log.slice(worst.from, worst.to + 1)) if (l.state !== 'good') count[l.state] = (count[l.state] ?? 0) + 1;
    const state = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
    return { t: worst.t, drop: worst.drop, state };
  }
}

// Habits you can only see once the words are known. "Like" and "so" are only counted where they are clearly filler.
const FILLERS = {
  um: /\b(?:um+|uh+|erm?)\b/gi, like: /(?:,\s*like\b,?|\blike,)/gi, 'you know': /\byou know\b(?! (?:what|how|why|that|the|who|where|when|if))/gi,
  'sort of': /\b(?:just )?(?:sort|kind) of\b/gi, basically: /\bbasically\b/gi, 'and stuff': /\band (?:stuff|whatever|everything)\b/gi,
};
export function habits(text, seconds) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const fillers = Object.entries(FILLERS).map(([word, re]) => ({ word, count: (text.match(re) ?? []).length })).filter((f) => f.count).sort((a, b) => b.count - a.count);
  return { pace: seconds >= 10 && words >= 15 ? Math.round((words / seconds) * 60) : null, fillers };
}

// Losing the room caps the grade, however well it started. A few seconds is not enough to grade.
export function grade(held, lost, seconds) {
  if (seconds < 10 && !lost) return 'too short';
  if (lost) return held >= 50 ? 'D' : 'F';
  return held >= 90 ? 'A' : held >= 75 ? 'B' : held >= 55 ? 'C' : held >= 35 ? 'D' : 'F';
}

// Roughly what was being said at a moment. Speech to text only times whole phrases, so this guesses the place inside one.
export function wordsAt(segments, t) {
  const part = segments.filter((s) => s.start <= t).at(-1);
  if (!part || part.end <= part.start) return '';
  const words = part.text.split(/\s+/).filter(Boolean);
  const at = Math.min(words.length, Math.round(((t - part.start) / (part.end - part.start)) * words.length));
  const from = Math.max(0, Math.min(at - 3, words.length - 6));
  return words.slice(from, from + 6).join(' ').replace(/^\W+|\W+$/g, '');
}
