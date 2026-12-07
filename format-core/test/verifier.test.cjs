'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { evaluateAnswer } = require('../src/verifier.cjs');

const ROOT = path.resolve(__dirname, '../..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tasks/manifest.json'), 'utf8'));

test('Manifest lists 17 reading tasks in each of the 4 formats, and every task directory is complete', () => {
  assert.equal(manifest.total_base_tasks, 17);
  assert.equal(manifest.tasks.length, 68);
  for (const fmt of ['ymd', 'json', 'lake']) assert.equal(manifest.oracle_summary[fmt].overall_mean_ceiling, 1);
  assert.equal(manifest.oracle_summary['directive-md'].overall_mean_ceiling, 0.7745);
  for (const entry of manifest.tasks) {
    assert.equal(entry.kind, 'semantics');
    const dir = path.join(ROOT, 'tasks', entry.format, entry.task);
    const spec = JSON.parse(fs.readFileSync(path.join(dir, 'tests/spec.json'), 'utf8'));
    assert.equal(spec.task_kind, 'semantics');
    assert.equal(spec.oracle_ceiling, entry.oracle_ceiling);
    assert.ok(spec.dimensions.length > 0 && spec.dimensions.every(d => d.type === 'llm' && d.rubric));
    for (const file of ['instruction.md', 'tests/reference.txt', 'task.toml']) {
      assert.ok(fs.readFileSync(path.join(dir, file), 'utf8').trim(), `${entry.format}/${entry.task}/${file}`);
    }
  }
});

test('Non-reading task kinds are rejected instead of being scored', async () => {
  await assert.rejects(evaluateAnswer('x', { format: 'ymd', task_name: 'callout-syntax', task_kind: 'syntax' }), /reading tasks only/);
});

test('Semantics task grades cleanly via LLM judge HTTP endpoint across formats', async t => {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        model: 'mock-judge',
        choices: [{ message: { content: '{"passed": true, "reason": "准确解释了结构与字段含义"}' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 50, completion_tokens: 20, total_tokens: 70 },
      })
    );
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  const res = await evaluateAnswer(
    'alert 表示提示块，type="danger" 表示危险警告，内部 p 为正文。',
    {
      format: 'json',
      task_name: 'callout-semantics',
      task_kind: 'semantics',
      oracle_ceiling: 1,
      dimensions: [
        { name: '元素语义', type: 'llm', rubric: '说明提示块含义' },
        { name: '属性语义', type: 'llm', rubric: '说明 danger 含义' },
      ],
    },
    {
      instruction: '测试题干',
      reference: '测试参考',
      judgeConfig: {
        apiKey: 'mock-key',
        url: `http://127.0.0.1:${server.address().port}/chat/completions`,
        model: 'mock-judge',
        timeoutMs: 5000,
      },
    }
  );
  assert.equal(res.reward, 1);
  assert.equal(res.checks.length, 2);
});
