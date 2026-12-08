'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('node:http');
const { parseYmdViaYuque, YuqueApiError } = require('../src/yuque-parser.cjs');

// A fake Open API: YMD containing "boom" always fails with 500; `down` makes every write fail.
async function fakeYuque(t, { down = false } = {}) {
  const deleted = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => {
      const send = (status, data) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      };
      if (req.method === 'POST') return send(200, { data: { id: 7 } });
      if (req.method === 'DELETE') return deleted.push(req.url), send(200, { data: {} });
      if (req.method === 'GET') return send(200, { data: { body_lake: '<p>ok</p>' } });
      const { yfm } = JSON.parse(body);
      if (down || yfm.includes('boom')) return send(500, { message: 'server error' });
      if (yfm.includes('<callout>')) return send(422, { error: { message: 'Missing closing tag for <callout>.\nadvice' } });
      return send(200, { data: {} });
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yq-cache-'));
  const config = { token: 't', repo: 'u/b', retryDelayMs: 1, baseUrl: `http://127.0.0.1:${server.address().port}`, cacheDir };
  return { config, deleted };
}

test('Accepted YMD returns the Lake and deletes the scratch document', async t => {
  const { config, deleted } = await fakeYuque(t);
  assert.deepEqual(await parseYmdViaYuque('hello', config), { lake: '<p>ok</p>' });
  assert.deepEqual(deleted, ['/repos/u/b/docs/7']);
});

test('A 422 is a rejection with the first line of the reason', async t => {
  const { config } = await fakeYuque(t);
  assert.deepEqual(await parseYmdViaYuque('<callout>', config), { rejected: 'Missing closing tag for <callout>.' });
});

test('A 500 caused by the content is a rejection; a 500 from an outage is an infrastructure error', async t => {
  const { config } = await fakeYuque(t);
  const r = await parseYmdViaYuque('boom', config);
  assert.match(r.rejected, /cannot store this YMD/);

  const outage = await fakeYuque(t, { down: true });
  await assert.rejects(parseYmdViaYuque('anything', outage.config), YuqueApiError);
});
