import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { run } from './run.mjs';

async function withEndpoint(t, handler, { model = 'openai/test-model', keyEnv = 'OPENAI_API_KEY' } = {}) {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push({ url: request.url, headers: request.headers, body: JSON.parse(body) });
    handler(response);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const directory = await mkdtemp(path.join(os.tmpdir(), 'pi-syntax-test-'));
  const oldKey = process.env[keyEnv];
  process.env[keyEnv] = 'local-test-key-only';
  t.after(async () => {
    if (oldKey === undefined) delete process.env[keyEnv];
    else process.env[keyEnv] = oldKey;
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  return {
    requests, directory,
    input: {
      format: 'ymd',
      model, api: 'openai-completions',
      baseUrl: `http://127.0.0.1:${server.address().port}/v1`,
      instruction: 'Test input only; no reference answer.',
      temperature: 0, maxTokens: 128, timeoutMs: 5000,
    },
  };
}

test('one HTTP request, format-specific output extension, no tools, and exact uncorrected answer', async t => {
  const raw = '{"type":"element","name":"#root"}';
  const { input, requests, directory } = await withEndpoint(t, response => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const chunk = {
      id: 'local', object: 'chat.completion.chunk', model: 'test-model',
      choices: [{ index: 0, delta: { role: 'assistant', content: raw }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 15, completion_tokens: 8, total_tokens: 23 },
    };
    response.end(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`);
  });
  const metrics = await run({ ...input, format: 'json' }, path.join(directory, 'output'), directory);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.reasoning_effort, 'none');
  assert.equal(requests[0].body.tools, undefined);
  assert.match(requests[0].body.messages[0].content, /getDocument\('json'\)/);
  assert.equal(await readFile(path.join(directory, 'output/answer.json'), 'utf8'), raw);
  assert.equal(metrics.outputFile, 'answer.json');
  assert.equal(metrics.llmCalls, 1);
  assert.equal(metrics.usage.input, 15);
  assert.equal(metrics.usage.output, 8);
});

test('mounted syntax skill verifies sha256 and appends into system prompt', async t => {
  const { input, requests, directory } = await withEndpoint(t, response => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const chunk = {
      id: 'local', object: 'chat.completion.chunk', model: 'test-model',
      choices: [{ index: 0, delta: { role: 'assistant', content: ':::callout{kind="info"}\nok\n:::' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 20, completion_tokens: 5, total_tokens: 25 },
    };
    response.end(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`);
  });
  const skillDir = path.join(directory, 'skill');
  await mkdir(skillDir, { recursive: true });
  const skillBody = '# Directive Markdown Reference\nUse :::callout.\n';
  await writeFile(path.join(skillDir, 'SKILL.md'), skillBody);
  const sha256 = createHash('sha256').update(Buffer.from(skillBody)).digest('hex');
  await run({
    ...input,
    format: 'directive-md',
    skill: { name: 'directive-md-syntax', path: skillDir, files: [{ path: 'SKILL.md', sha256 }] },
  }, path.join(directory, 'output'), directory);
  assert.match(requests[0].body.messages[0].content, /<skill name="directive-md-syntax">/);
  assert.equal(await readFile(path.join(directory, 'output/answer.md'), 'utf8'), ':::callout{kind="info"}\nok\n:::');
});

test('429 fails without retry or leaked key', async t => {
  const { input, requests, directory } = await withEndpoint(t, response => {
    response.writeHead(429, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: { message: 'rate limited local-test-key-only', type: 'rate_limit_error' } }));
  });
  await assert.rejects(run(input, path.join(directory, 'output'), directory), /rate limited \[REDACTED\]/);
  assert.equal(requests.length, 1);
  assert.deepEqual(await readdir(path.join(directory, 'output')), []);
});

test('multi-chunk SSE records ttftMs and wrapper-delayed ttfrMs for json AST', async t => {
  const chunks = [
    '{"type":"element","id":"u1","name":"#root","attrs":{},"children":[',
    '{"type":"element","id":"u2","name":"p","attrs":{},"children":[',
    '{"type":"text","id":"u3","name":"#text","attrs":{},"data":"你好"}]}]}',
  ];
  const { input, directory } = await withEndpoint(t, async response => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    for (let i = 0; i < chunks.length; i++) {
      await new Promise(r => setTimeout(r, i === 0 ? 15 : 40));
      const c = {
        id: 'local', object: 'chat.completion.chunk', model: 'test-model',
        choices: [{ index: 0, delta: { ...(i === 0 ? { role: 'assistant' } : {}), content: chunks[i] }, finish_reason: i === chunks.length - 1 ? 'stop' : null }],
        ...(i === chunks.length - 1 ? { usage: { prompt_tokens: 18, completion_tokens: 24, total_tokens: 42 } } : {}),
      };
      response.write(`data: ${JSON.stringify(c)}\n\n`);
    }
    response.end('data: [DONE]\n\n');
  });
  const metrics = await run({ ...input, format: 'json' }, path.join(directory, 'output'), directory);
  assert.ok(metrics.ttftMs >= 10, `expected ttftMs >= 10, got ${metrics.ttftMs}`);
  assert.ok(metrics.ttfrMs >= metrics.ttftMs + 50, `expected ttfrMs (${metrics.ttfrMs}) >= ttftMs (${metrics.ttftMs}) + 50`);
  assert.equal(metrics.renderLagMs, metrics.ttfrMs - metrics.ttftMs);
});


test('thinkingFormat selects the reasoning-off dialect and omit sends no reasoning field', async t => {
  const reply = response => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const chunk = {
      id: 'local', object: 'chat.completion.chunk', model: 'test-model',
      choices: [{ index: 0, delta: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 },
    };
    response.end(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`);
  };
  const { input, requests, directory } = await withEndpoint(t, reply);
  const expected = {
    qwen: body => assert.equal(body.enable_thinking, false),
    zai: body => assert.deepEqual(body.thinking, { type: 'disabled' }),
    deepseek: body => assert.deepEqual(body.thinking, { type: 'disabled' }),
    openrouter: body => assert.equal(body.reasoning?.effort, 'none'),
    omit: body => {
      for (const key of ['reasoning_effort', 'thinking', 'enable_thinking', 'reasoning']) assert.equal(body[key], undefined);
    },
  };
  for (const [thinkingFormat, check] of Object.entries(expected)) {
    await run({ ...input, thinkingFormat }, path.join(directory, 'output'), path.join(directory, thinkingFormat));
    check(requests.at(-1).body);
    const saved = JSON.parse(await readFile(path.join(directory, thinkingFormat, 'request.json'), 'utf8'));
    assert.equal(saved.thinkingFormat, thinkingFormat);
  }
  await assert.rejects(run({ ...input, thinkingFormat: 'bogus' }, path.join(directory, 'output'), directory), /thinkingFormat must be one of/);
});
