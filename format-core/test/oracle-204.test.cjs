'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { evaluateAnswer } = require('../src/verifier.cjs');

const ROOT = path.resolve(__dirname, '../..');
// Tests that parse YMD / JSON / Lake need the lakex-doc bundle; they are skipped without it.
const KERNEL = (() => {
  try {
    require('../src/codecs.cjs').requireKernel();
    return {};
  } catch {
    return { skip: 'needs the lakex-doc bundle (see README)' };
  }
})();

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tasks/manifest.json'), 'utf8'));

test('Manifest contains all 51 × 4 = 204 materialized tasks and exact lossless ceilings for ymd/json/lake', () => {
  assert.equal(manifest.total_base_tasks, 51);
  assert.equal(manifest.total_materialized_tasks, 204);
  assert.equal(manifest.tasks.length, 204);

  for (const losslessFmt of ['ymd', 'json', 'lake']) {
    assert.equal(manifest.oracle_summary[losslessFmt].overall_mean_ceiling, 1);
    assert.equal(manifest.oracle_summary[losslessFmt].syntax_mean_ceiling, 1);
    assert.equal(manifest.oracle_summary[losslessFmt].semantics_mean_ceiling, 1);
    assert.equal(manifest.oracle_summary[losslessFmt].selection_mean_ceiling, 1);
  }
  assert.ok(manifest.oracle_summary['directive-md'].syntax_mean_ceiling > 0.8);
  assert.ok(manifest.oracle_summary['directive-md'].syntax_mean_ceiling < 0.9);
});

test('All 136 deterministic rule tasks (72 syntax + 64 selection) match exact Oracle scores with parse_passed=true', KERNEL, async () => {
  const ruleTasks = manifest.tasks.filter(t => t.kind === 'syntax' || t.kind === 'selection');
  assert.equal(ruleTasks.length, 136);

  for (const entry of ruleTasks) {
    const taskDir = path.join(ROOT, 'tasks', entry.format, entry.task);
    const spec = JSON.parse(fs.readFileSync(path.join(taskDir, 'tests/spec.json'), 'utf8'));
    const solution = fs.readFileSync(path.join(taskDir, 'solution', entry.output_file), 'utf8');
    const result = await evaluateAnswer(solution, spec);

    assert.equal(
      result.parse_passed,
      true,
      `Expected parse_passed=true for ${entry.format}/${entry.task}, got error=${result.parse_error}`
    );
    assert.equal(
      Number(result.reward.toFixed(4)),
      entry.oracle_ceiling,
      `Oracle score mismatch on ${entry.format}/${entry.task}: got ${result.reward}, expected ${entry.oracle_ceiling}`
    );
  }
});

test('Directive Markdown rule tasks grade without the editor kernel and match their Oracle ceilings', async () => {
  const entries = manifest.tasks.filter(t => t.format === 'directive-md' && t.kind !== 'semantics');
  assert.equal(entries.length, 34);
  for (const entry of entries) {
    const taskDir = path.join(ROOT, 'tasks', entry.format, entry.task);
    const spec = JSON.parse(fs.readFileSync(path.join(taskDir, 'tests/spec.json'), 'utf8'));
    const solution = fs.readFileSync(path.join(taskDir, 'solution', entry.output_file), 'utf8');
    const result = await evaluateAnswer(solution, spec);
    assert.ok(Math.abs(result.reward - entry.oracle_ceiling) < 1e-3, `${entry.task}: ${result.reward} != ${entry.oracle_ceiling}`);
  }
});

// Without the kernel, written YMD goes through the Yuque Open API. The tests read the API's answers
// from a committed cache so they need no network or token (a dummy token is never sent: every
// reference answer is cached).
function withYuqueFixtures(fn) {
  return async () => {
    const saved = { ...process.env };
    process.env.YUQUE_TOKEN = 'offline-fixture';
    process.env.YUQUE_GRADING_REPO = 'offline/fixture';
    process.env.YUQUE_PARSE_CACHE = path.join(__dirname, 'fixtures/yuque-api-cache');
    process.env.YUQUE_BASE_URL = 'http://127.0.0.1:9';
    try {
      await fn();
    } finally {
      for (const k of ['YUQUE_TOKEN', 'YUQUE_GRADING_REPO', 'YUQUE_PARSE_CACHE', 'YUQUE_BASE_URL']) {
        if (k in saved) process.env[k] = saved[k];
        else delete process.env[k];
      }
    }
  };
}

test(
  'Without the kernel, all 136 rule tasks match their Oracle ceilings (YMD via the Yuque Open API, JSON / Lake parsed locally)',
  { skip: KERNEL.skip ? false : 'kernel is installed' },
  withYuqueFixtures(async () => {
    const ruleTasks = manifest.tasks.filter(t => t.kind === 'syntax' || t.kind === 'selection');
    assert.equal(ruleTasks.length, 136);
    for (const entry of ruleTasks) {
      const taskDir = path.join(ROOT, 'tasks', entry.format, entry.task);
      const spec = JSON.parse(fs.readFileSync(path.join(taskDir, 'tests/spec.json'), 'utf8'));
      const solution = fs.readFileSync(path.join(taskDir, 'solution', entry.output_file), 'utf8');
      const result = await evaluateAnswer(solution, spec);
      if (entry.format !== 'directive-md') assert.equal(result.parse_passed, true, `${entry.format}/${entry.task}: ${result.parse_error}`);
      assert.ok(Math.abs(result.reward - entry.oracle_ceiling) < 1e-3, `${entry.format}/${entry.task}: ${result.reward} != ${entry.oracle_ceiling}`);
    }
  })
);

test('Without the kernel or Yuque credentials, a written YMD answer is an infrastructure error, never a score of 0', { skip: KERNEL.skip ? false : 'kernel is installed' }, async () => {
  const saved = { token: process.env.YUQUE_TOKEN, repo: process.env.YUQUE_GRADING_REPO };
  delete process.env.YUQUE_TOKEN;
  delete process.env.YUQUE_GRADING_REPO;
  try {
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tasks/ymd/callout-syntax/tests/spec.json'), 'utf8'));
    await assert.rejects(evaluateAnswer('anything', spec), { name: 'KernelUnavailableError' });
  } finally {
    if (saved.token !== undefined) process.env.YUQUE_TOKEN = saved.token;
    if (saved.repo !== undefined) process.env.YUQUE_GRADING_REPO = saved.repo;
  }
});

test('A YMD answer the Yuque Open API rejects scores 0 with parse_passed=false', { skip: KERNEL.skip ? false : 'kernel is installed' }, withYuqueFixtures(async () => {
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tasks/ymd/callout-syntax/tests/spec.json'), 'utf8'));
  const result = await evaluateAnswer('<callout kind="warning">\n未闭合\n', spec);
  assert.equal(result.parse_passed, false);
  assert.equal(result.reward, 0);
  assert.match(result.parse_error, /closing tag/);
}));
