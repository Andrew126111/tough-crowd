import test from 'node:test';
import assert from 'node:assert/strict';
import { askQuestion, toSentences } from './ai.js';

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
