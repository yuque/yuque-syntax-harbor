'use strict';

// Parses written YMD through the Yuque Open API when the editor kernel is not installed.
//
// The YMD write endpoint (PUT /api/v2/yfm/docs) parses strictly: a malformed tag, an unquoted
// attribute or an invalid value is rejected with HTTP 422 and a reason, as the kernel's strict
// mode does. An accepted answer is read back as Lake and converted with lake-inode.cjs.
//
// Each parse creates a private scratch document in YUQUE_GRADING_REPO, writes the YMD, reads the
// Lake and deletes the document. Results, rejections included, are cached on disk by content hash,
// so the same YMD is sent once.
//
// Environment: YUQUE_TOKEN (personal token), YUQUE_GRADING_REPO (namespace of a private book used
// only for this, e.g. "<login>/ysh-grading"), optional YUQUE_BASE_URL and YUQUE_PARSE_CACHE.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

class YuqueApiError extends Error {
  constructor(message) {
    super(message);
    this.name = 'YuqueApiError';
  }
}

function yuqueConfig(env = process.env) {
  if (!env.YUQUE_TOKEN || !env.YUQUE_GRADING_REPO) return null;
  return {
    token: env.YUQUE_TOKEN,
    repo: env.YUQUE_GRADING_REPO,
    baseUrl: (env.YUQUE_BASE_URL || 'https://www.yuque.com/api/v2').replace(/\/+$/, ''),
    cacheDir: env.YUQUE_PARSE_CACHE || path.resolve(__dirname, '../../jobs/.yuque-parse-cache'),
  };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function request(config, method, route, body) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(config.baseUrl + route, {
        method,
        headers: { 'X-Auth-Token': config.token, 'Content-Type': 'application/json', 'User-Agent': 'yuque-syntax-harbor' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(60000),
      });
    } catch (err) {
      if (attempt < 4) {
        await sleep((config.retryDelayMs ?? 1000) * 2 ** attempt);
        continue;
      }
      throw new YuqueApiError(`${method} ${route}: ${err.message}`);
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await sleep((config.retryDelayMs ?? 1000) * 2 ** attempt);
      continue;
    }
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      // non-JSON body; handled below
    }
    return { status: res.status, data, text };
  }
}

function cacheKey(ymd) {
  return crypto.createHash('sha256').update('ymd\0' + ymd).digest('hex');
}

function readCache(config, ymd) {
  try {
    return JSON.parse(fs.readFileSync(path.join(config.cacheDir, cacheKey(ymd) + '.json'), 'utf8'));
  } catch {
    return null;
  }
}

function writeCache(config, ymd, entry) {
  fs.mkdirSync(config.cacheDir, { recursive: true });
  const file = path.join(config.cacheDir, cacheKey(ymd) + '.json');
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ymd, ...entry }));
  fs.renameSync(tmp, file);
}

async function endpointHealthy(config, docId) {
  const probe = await request(config, 'PUT', '/yfm/docs', { doc_id: docId, yfm: 'ok' });
  return probe.status === 200;
}

// Returns { lake } for an accepted document or { rejected: reason } for a 422.
// Throws YuqueApiError for anything else (auth, network, quota, an outage): an infrastructure error.
async function parseYmdViaYuque(ymd, config = yuqueConfig()) {
  if (!config) throw new YuqueApiError('YUQUE_TOKEN and YUQUE_GRADING_REPO are not set');
  const cached = readCache(config, ymd);
  if (cached) return cached.rejected ? { rejected: cached.rejected } : { lake: cached.lake };

  const repo = encodeURIComponent(config.repo).replace('%2F', '/');
  const created = await request(config, 'POST', `/repos/${repo}/docs`, { title: 'grading scratch', public: 0, format: 'markdown', body: '-' });
  if (created.status !== 200 || !created.data?.data?.id) {
    throw new YuqueApiError(`create scratch doc: HTTP ${created.status} ${created.text.slice(0, 200)}`);
  }
  const docId = created.data.data.id;
  try {
    const written = await request(config, 'PUT', '/yfm/docs', { doc_id: docId, yfm: ymd });
    if (written.status === 422) {
      // The reason is followed by advice for a different (board) endpoint; keep the reason only.
      const reason = String(written.data?.error?.message || written.text).split('\n')[0].slice(0, 500);
      writeCache(config, ymd, { rejected: reason });
      return { rejected: reason };
    }
    if (written.status >= 500 && (await endpointHealthy(config, docId))) {
      // Some content makes the endpoint fail every time (e.g. <video src="x.mp4">, which is not YMD;
      // the component is <video-card>). When a trivial document still writes, the content is at
      // fault: Yuque cannot store it, so it counts as a rejection, not an infrastructure error.
      const reason = `Yuque Open API cannot store this YMD (HTTP ${written.status} for this content; a trivial document writes)`;
      writeCache(config, ymd, { rejected: reason });
      return { rejected: reason };
    }
    if (written.status !== 200) throw new YuqueApiError(`write YMD: HTTP ${written.status} ${written.text.slice(0, 200)}`);
    const read = await request(config, 'GET', `/repos/${repo}/docs/${docId}`);
    const lake = read.data?.data?.body_lake;
    if (read.status !== 200 || typeof lake !== 'string') throw new YuqueApiError(`read back: HTTP ${read.status} ${read.text.slice(0, 200)}`);
    writeCache(config, ymd, { lake });
    return { lake };
  } finally {
    await request(config, 'DELETE', `/repos/${repo}/docs/${docId}`).catch(() => {});
  }
}

module.exports = { yuqueConfig, parseYmdViaYuque, YuqueApiError, readCache };
