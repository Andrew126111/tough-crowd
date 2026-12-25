import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { askQuestion, judgeAnswer, QuestionInput, AnswerInput } from './ai.js';

const PORT = Number(process.env.PORT) || 4823;
// Only these files are served.
const FILES = { '/': ['index.html', 'text/html'], '/engine.js': ['engine.js', 'text/javascript'], '/listen.js': ['listen.js', 'text/javascript'], '/scene.js': ['scene.js', 'text/javascript'], '/crowds.js': ['crowds.js', 'text/javascript'] };
const ROUTES = { '/api/question': [askQuestion, QuestionInput], '/api/answer': [judgeAnswer, AnswerInput] };

const send = (res, status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 100_000) throw new Error('too long');
  }
  return JSON.parse(body);
}

async function api(req, res, [handler, schema]) {
  // Requiring JSON makes browsers block other websites from using this.
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return send(res, 415, { error: 'bad-request' });
  const input = schema.safeParse(await readJson(req).catch(() => null));
  if (!input.success) return send(res, 400, { error: 'bad-request' });
  try {
    send(res, 200, await handler(input.data));
  } catch (error) {
    console.error(error.message);
    send(res, 502, { error: error.code === 'setup' || error.code === 'busy' ? error.code : 'failed' });
  }
}

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (Object.hasOwn(ROUTES, pathname)) return api(req, res, ROUTES[pathname]);
  if (!Object.hasOwn(FILES, pathname)) return send(res, 404, { error: 'not-found' });
  const [file, type] = FILES[pathname];
  res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }).end(await readFile(new URL(file, import.meta.url)));
}).listen(PORT, '127.0.0.1', () => console.log(`Tough Crowd is at http://localhost:${PORT}`));
