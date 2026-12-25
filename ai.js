import { z } from 'zod';
import { CROWDS } from './crowds.js';

// Runs on this computer through Ollama: free, no account, and nothing leaves the machine.
const HOST = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
export const MODEL = process.env.MODEL ?? 'gemma3:4b';

const Question = z.object({ unclear: z.string(), sentence: z.number().int(), why: z.string(), question: z.string() });
const Verdict = z.object({ explains: z.string(), verdict: z.enum(['convinced', 'partly', 'lost']), reaction: z.string(), tip: z.string() });

const ASK = ({ who, voice }) => `You are ${who}. Find the ONE sentence that was explained worst, then ask about it.

A badly explained sentence uses a vague phrase instead of the real idea ("the thing just sort of does it", "it somehow works", "and stuff"), uses a hard word without saying what it means, or makes a claim without a reason. A greeting, or a sentence announcing the topic, is never the worst one. A delivery note like "too quiet" can hint the speaker was unsure, but judge the explanation first. The words come from speech recognition, so ignore small mistakes and grammar.

Reply in JSON, without quotation marks inside the values:
- unclear: the exact vague or unexplained words
- sentence: the number of the sentence they are in
- why: one short sentence to the speaker, starting with "You", saying what was missing
- question: what you ask out loud, in plain language, one question, under 20 words. ${voice} Ask for the exact missing piece, starting with How, Why, or What. Never say "tell me more" or "explain more", and do not answer it yourself.

Example: for "The heart just kind of handles the blood", a good question is "How does the heart actually push the blood around?"`;

const JUDGE = ({ who, voice }) => `You are ${who}. You asked the speaker a question, and they answered out loud. Decide if the answer cleared it up.

- convinced: it says HOW or WHY, with a real step, cause or meaning
- partly: it is on topic, but only says that the thing exists, is important, or is involved, without how or why
- lost: it dodges, says they don't know, is off topic, or only repeats the vague words

Examples, for the question "How does the heart push blood around?":
- "It squeezes like a fist, and that forces blood out through the tubes." is convinced
- "The heart is a really strong muscle." is partly, because it never says how
- "It just pumps it and stuff." is lost, because it repeats the vague idea

Be honest but always kind: never mock them or act shocked. The answer comes from speech recognition, so ignore small mistakes and grammar.

Reply in JSON, without quotation marks inside the values:
- explains: the how or why they gave, in a few words, or "nothing"
- verdict: convinced, partly, or lost
- reaction: what you say back to them, under 12 words, matching your verdict. ${voice}
- tip: one short, specific sentence on how to explain it better next time`;

export async function run(system, content, schema, retries = 1) {
  let res;
  try {
    res = await fetch(`${HOST}/api/chat`, {
      method: 'POST',
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({
        model: MODEL, stream: false, keep_alive: '15m', format: z.toJSONSchema(schema),
        options: { temperature: 0.4, num_predict: 400 },
        messages: [{ role: 'system', content: system }, { role: 'user', content }],
      }),
    });
  } catch (cause) {
    throw Object.assign(new Error('Could not reach Ollama', { cause }), { code: cause.name === 'TimeoutError' ? 'busy' : 'setup' });
  }
  if (res.status === 404) throw Object.assign(new Error(`The model ${MODEL} is not installed`), { code: 'setup' });
  if (!res.ok) throw new Error(`Ollama replied ${res.status}`);
  const reply = (await res.json()).message.content;
  try {
    // Small models like to add *emphasis*, which would show up as stray symbols.
    return schema.parse(JSON.parse(reply.replaceAll('*', '')));
  } catch (error) {
    // Now and then a small model never closes its last sentence. Asking again nearly always works.
    if (!retries) throw error;
    return run(system, content, schema, retries - 1);
  }
}

const crowd = z.enum(Object.keys(CROWDS)).default('classmates');
export const QuestionInput = z.object({
  crowd,
  segments: z.array(z.object({ start: z.number(), text: z.string().max(2000), delivery: z.enum(['good', 'quiet', 'silent', 'monotone']) })).min(1).max(200),
});
export const AnswerInput = z.object({ crowd, quote: z.string().max(2000), question: z.string().max(500), answer: z.string().max(4000) });

// Speech recognition cuts wherever it likes, so rebuild whole sentences and keep when each one began.
export function toSentences(segments) {
  const out = [];
  let open = null;
  segments.forEach((s, i) => {
    const span = (segments[i + 1]?.start ?? s.start + 5) - s.start;
    let at = 0;
    for (const piece of s.text.match(/[^.!?]+[.!?]*\s*/g) ?? []) {
      open ??= { start: s.start + (span * at) / s.text.length, text: '', delivery: s.delivery };
      if (s.delivery !== 'good') open.delivery = s.delivery;
      open.text = `${open.text} ${piece.trim()}`.trim();
      at += piece.length;
      if (/[.!?]\s*$/.test(piece)) { out.push(open); open = null; }
    }
  });
  if (open) out.push(open);
  return out;
}

export async function askQuestion({ segments, crowd = 'classmates' }, ask = run) {
  const note = { good: '', quiet: ' (too quiet)', silent: ' (long pause)', monotone: ' (flat voice)' };
  const sentences = toSentences(segments);
  const out = await ask(ASK(CROWDS[crowd]), sentences.map((s, i) => `${i + 1}. ${s.text}${note[s.delivery]}`).join('\n'), Question);
  // Trust the quoted words over the number: small models miscount. The quote shown is always what was really said.
  const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const words = plain(out.unclear);
  const worst = (words && sentences.find((s) => plain(s.text).includes(words))) || sentences[out.sentence - 1];
  if (!worst) throw new Error('The reply named a sentence that does not exist');
  return { quote: worst.text, why: out.why, question: out.question, time: worst.start };
}

const EMPTY = 'a an the it its is was just um uh like so and of in to because that this kind sort stuff whatever basically really does do'.split(' ');
export async function judgeAnswer({ quote, question, answer, crowd = 'classmates' }, ask = run) {
  if (answer.trim().split(/\s+/).length < 4) return { verdict: 'lost', reaction: "Wait, that's it? I'm still confused.", tip: 'Give one full sentence that says how or why it happens.' };
  // The model is sometimes fooled by the same vague words said twice, so check that without it.
  const list = (text) => text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const heard = new Set([...list(`${quote} ${question}`), ...EMPTY]);
  if (list(answer).every((word) => heard.has(word))) return { verdict: 'lost', reaction: "You said that already. I still don't get it.", tip: 'Swap the vague words for what actually happens, step by step.' };
  const { verdict, reaction, tip } = await ask(JUDGE(CROWDS[crowd]), `They said in the talk: ${quote}\nYou asked: ${question}\nThey answered: ${answer}`, Verdict);
  return { verdict, reaction, tip };
}
