import test from 'node:test';
import assert from 'node:assert/strict';
import { Crowd, calibrate, detectPitch } from './engine.js';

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
