import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { askQuestion, judgeAnswer, run, toSentences } from './ai.js';

const segments = [
  { start: 0, text: 'Plants make food from light. Then the', delivery: 'good' },
  { start: 6, text: 'chlorophyll thing just sort of does it.', delivery: 'quiet' },
];
const reply = { unclear: 'just sort of does it', sentence: 2, why: 'w', question: 'q?' };

test('sentences cut in half are joined, with time and delivery kept', () => {
  const [a, b] = toSentences(segments);
  assert.equal(a.text, 'Plants make food from light.');
  assert.equal(b.text, 'Then the chlorophyll thing just sort of does it.');
  assert.equal(b.delivery, 'quiet');
  assert.ok(b.start > 3 && b.start < 6);
});
test('the quoted words win over a wrong sentence number', async () => {
  let sent;
  const out = await askQuestion({ segments }, async (_, content) => { sent = content; return { ...reply, sentence: 1 }; });
  assert.equal(out.quote, 'Then the chlorophyll thing just sort of does it.');
  assert.match(sent, /2\. .*\(too quiet\)/);
});
test('invented words fall back to the numbered sentence', async () => {
  const out = await askQuestion({ segments }, async () => ({ ...reply, unclear: 'mitochondria' }));
  assert.equal(out.quote, 'Then the chlorophyll thing just sort of does it.');
});
test('a sentence that does not exist is an error', async () => {
  await assert.rejects(askQuestion({ segments }, async () => ({ ...reply, unclear: 'zzz', sentence: 9 })));
});

test('a broken reply is retried once, then reported', async (t) => {
  const replies = ['{"a": "never clos', '{"a": "*fine*"}'];
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ message: { content: replies.shift() ?? '{' } }));
  assert.deepEqual(await run('', '', z.object({ a: z.string() })), { a: 'fine' });
  await assert.rejects(run('', '', z.object({ a: z.string() })));
  assert.equal(fetch.mock.callCount(), 4);
});
test('a one-word answer never counts as an explanation', async () => {
  assert.equal((await judgeAnswer({ quote: '', question: '', answer: 'Um, magnets.' }, () => assert.fail('should not ask'))).verdict, 'lost');
});

test('repeating the vague words never counts, but new words go to the AI', async () => {
  const talk = { quote: 'It grabs the grease in some special way.', question: 'How does soap grab the grease?' };
  assert.equal((await judgeAnswer({ ...talk, answer: 'It just grabs it in a special way.' }, () => assert.fail('should not ask'))).verdict, 'lost');
  const real = { verdict: 'convinced', reaction: 'r', tip: 't' };
  assert.equal((await judgeAnswer({ ...talk, answer: 'One end sticks to the grease.' }, async () => real)).verdict, 'convinced');
});
