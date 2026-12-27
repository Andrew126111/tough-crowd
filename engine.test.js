import test from 'node:test';
import assert from 'node:assert/strict';
import { CROWDS } from './crowds.js';
import { Crowd, calibrate, detectPitch, grade, habits, wordsAt } from './engine.js';

const voice = (from, secs, { db = -25, wobble = 4, base = 140 } = {}) =>
  Array.from({ length: secs * 20 }, (_, i) => {
    const t = from + i / 20;
    return { t, db, f0: base * 2 ** ((Math.sin(t * 2) * wobble) / 24) };
  });
const room = (from, secs) => Array.from({ length: secs * 20 }, (_, i) => ({ t: from + i / 20, db: -65, f0: 0 }));
const run = (frames, cal = calibrate(room(0, 2), voice(0, 6))) => {
  const c = new Crowd(cal, 10, () => 0.5);
  frames.forEach((f) => c.push(f));
  return c;
};

test('lively talking wins the room', () => {
  const c = run(voice(0, 20));
  assert.equal(c.state, 'good');
  assert.ok(c.average > 95);
});
test('mumbling loses the room', () => {
  const c = run(voice(0, 15, { db: -38 }));
  assert.equal(c.state, 'quiet');
  assert.ok(c.average < 20);
});
test('a flat voice loses the room', () => {
  const c = run(voice(0, 25, { wobble: 0.3 }));
  assert.equal(c.state, 'monotone');
  assert.ok(c.average < 20);
});
test('freezing loses the room, a short pause does not', () => {
  assert.equal(run([...voice(0, 8), ...room(8, 2)]).state, 'good');
  assert.equal(run([...voice(0, 8), ...room(8, 5)]).state, 'silent');
});
test('a naturally quiet speaker is judged against themselves', () => {
  const quiet = { db: -42 };
  assert.equal(run(voice(0, 15, quiet), calibrate(room(0, 2), voice(0, 6, quiet))).state, 'good');
});
test('no voice during calibration is reported', () => {
  assert.equal(calibrate(room(0, 2), room(2, 6)), null);
});
test('noise without a voice never holds the room', () => {
  // A thump every two seconds, as loud as talking but with no pitch.
  const thumps = room(0, 25).map((f) => (f.t % 2 < 0.2 ? { ...f, db: -25 } : f));
  assert.equal(run(thumps).state, 'silent');
  // A TV or someone else talking across the room: it has a pitch but is far quieter than you.
  assert.equal(run(voice(0, 25, { db: -48 })).state, 'silent');
});
test('a word here and there is not a talk', () => {
  const words = voice(0, 25).map((f) => (f.t % 2.5 < 0.4 ? f : { ...f, db: -65, f0: 0 }));
  const c = run(words);
  assert.equal(c.state, 'silent');
  assert.ok(c.average < 20);
});
test('a voice drowned out by the room is reported', () => {
  assert.equal(calibrate(room(0, 2), voice(0, 6, { db: -56 })).faint, true);
  assert.equal(calibrate(room(0, 2), voice(0, 6)).faint, false);
});
test('worst moment points at the freeze', () => {
  const w = run([...voice(0, 20), ...room(20, 8), ...voice(28, 10)]).worstMoment();
  assert.equal(w.state, 'silent');
  assert.ok(w.t > 20 && w.t < 25);
});
test('pitch detector finds tones and ignores noise', () => {
  for (const rate of [44100, 48000]) for (const hz of [90, 140, 220, 330]) {
    const buf = Float32Array.from({ length: 2048 }, (_, i) =>
      Math.sin((2 * Math.PI * hz * i) / rate) + 0.5 * Math.sin((4 * Math.PI * hz * i) / rate));
    const got = detectPitch(buf, rate);
    assert.ok(Math.abs(got - hz) / hz < 0.04, `${hz} -> ${got}`);
  }
  assert.equal(detectPitch(Float32Array.from({ length: 2048 }, () => Math.random() - 0.5), 48000), 0);
});

test('worst moment always names a real problem', () => {
  // Recovers just before the end of the slide, which used to leave the tip blank.
  for (let gap = 3; gap < 8; gap += 0.5) {
    const w = run([...voice(0, 12), ...room(12, gap), ...voice(12 + gap, 6)]).worstMoment();
    if (w) assert.equal(w.state, 'silent');
  }
});
test('habits count filler but not normal uses of the same words', () => {
  const h = habits('Um, I like dogs. It was, like, huge and stuff. You know what I mean, it is basically sort of fun for all of us today.', 12);
  assert.deepEqual(Object.fromEntries(h.fillers.map((f) => [f.word, f.count])), { um: 1, like: 1, 'and stuff': 1, basically: 1, 'sort of': 1 });
  assert.equal(h.pace, 130);
  assert.equal(habits('too short', 3).pace, null);
});

test('every crowd can be won over, and silence loses kids first', () => {
  const lost = {};
  const lively = Array.from({ length: 1200 }, (_, i) => ({ t: i / 20, db: -25, f0: 140 * 2 ** (Math.sin(i / 10) / 6) }));
  for (const [id, kind] of Object.entries(CROWDS)) {
    const talk = (frames) => {
      const c = new Crowd({ floor: -65, level: -25, spread: 4 }, 20, () => 0.5, kind);
      for (const f of frames) { c.push(f); if (c.average < 6) break; }
      return c;
    };
    assert.ok(talk(lively).average > 78, `${id} never warmed up`);
    const c = talk(lively.map((f) => (f.t < 10 ? f : { ...f, db: -65, f0: 0 }))); // ten good seconds, then nothing
    assert.ok(c.average < 6, `${id} never left`);
    lost[id] = c.log.at(-1).t;
  }
  assert.ok(lost.kids < lost.classmates, JSON.stringify(lost));
});

test('losing the room can never earn a good grade', () => {
  assert.equal(grade(95, false, 60), 'A');
  assert.equal(grade(80, true, 40), 'D');
  assert.equal(grade(20, true, 8), 'F');
  assert.equal(grade(100, false, 5), 'too short');
});
test('the note quotes what was being said at that moment', () => {
  const segments = [{ start: 0, end: 5, text: 'Plants eat sunlight.' }, { start: 5, end: 15, text: 'Then the chlorophyll thing just sort of does it, and you get sugar.' }];
  assert.equal(wordsAt(segments, 9), 'chlorophyll thing just sort of does');
  assert.equal(wordsAt(segments, 30), 'does it, and you get sugar');
  assert.equal(wordsAt([], 3), '');
});
