'use strict';

// lake-inode.cjs replaces the editor kernel when written YMD is parsed through the Yuque Open API.
// The JSON reference answers in tasks/json/ are kernel output; the Lake the Open API returned for
// the matching YMD reference answers is cached in test/fixtures/yuque-api-cache/. Both must
// normalize to the same semantic tree.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lakeToINode } = require('../src/lake-inode.cjs');
const { normalizeSemanticINode } = require('../src/semantic-inode.cjs');
const { readCache } = require('../src/yuque-parser.cjs');

const ROOT = path.resolve(__dirname, '../..');
const CACHE = { cacheDir: path.join(__dirname, 'fixtures/yuque-api-cache') };
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tasks/manifest.json'), 'utf8'));

function solution(format, task) {
  const entry = manifest.tasks.find(t => t.format === format && t.task === task);
  return fs.readFileSync(path.join(ROOT, 'tasks', format, task, 'solution', entry.output_file), 'utf8');
}

test('Lake from the Yuque Open API normalizes to the same tree as the kernel JSON reference', () => {
  const tasks = manifest.tasks.filter(t => t.format === 'ymd' && t.kind === 'syntax').map(t => t.task);
  let compared = 0;
  for (const task of tasks) {
    const cached = readCache(CACHE, solution('ymd', task));
    assert.ok(cached && cached.lake, `no cached Open API Lake for ${task}`);
    const fromApi = normalizeSemanticINode(lakeToINode(cached.lake));
    const fromKernel = normalizeSemanticINode(JSON.parse(solution('json', task)));
    assert.deepEqual(fromApi, fromKernel, task);
    compared++;
  }
  assert.equal(compared, 18);
});

test('Lake card names and positions map to kernel node names and card types', () => {
  const doc = lakeToINode(
    '<p>见<card type="inline" name="yuqueinline" value="data:%7B%22src%22%3A%22https%3A%2F%2Fx%22%7D"></card></p>' +
      '<card type="inline" name="audio" value="data:%7B%7D"></card>'
  );
  const [p, audio] = doc.children;
  assert.equal(p.children[1].name, 'yuqueInline');
  assert.equal(p.children[1].attrs.cardType, 'inline');
  assert.deepEqual(p.children[1].attrs.value, { src: 'https://x' });
  assert.equal(audio.attrs.cardType, 'block');
});
