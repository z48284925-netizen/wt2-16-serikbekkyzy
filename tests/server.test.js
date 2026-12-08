import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
let dir, child, base;
const query = 'bpm=120&timeSignature=4%2F4&bars=4';

async function start() {
  child = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: dir, env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stderr.resume();
  await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Server startup timed out')), 5000);
    child.on('error', err => { clearTimeout(timer); reject(err); });
    child.on('exit', code => { clearTimeout(timer); reject(new Error(`Server exited: ${code}`)); });
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/Server listening on http:\/\/localhost:(\d+)/);
      if (match) {
        base = `http://127.0.0.1:${match[1]}`;
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    await new Promise(resolve => { child.once('exit', resolve); child.kill(); });
  }
}

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wt2-a1-'));
  await fs.cp(path.join(root, 'public'), path.join(dir, 'public'), { recursive: true });
  await start();
});

after(async () => {
  await stop();
  if (dir) await fs.rm(dir, { recursive: true, force: true });
});

const request = (route, options) => fetch(base + route, options);
const form = body => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });

test('form, CSS and about routes return the correct content types', async () => {
  for (const route of ['/', '/about']) {
    const res = await request(route);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^text\/html/);
    assert.match(await res.text(), /251056/);
  }
  const res = await request('/style.css');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/css/);
});

test('valid form and API calculations save records, return correct outputs', async () => {
  const html = await request('/calculate', form(query));
  assert.equal(html.status, 200);
  assert.match(await html.text(), /Last 10 calculations/);
  const api = await request('/api/calculate?' + query);
  assert.equal(api.status, 200);
  const data = await api.json();
  assert.equal(data.result.totalLengthSeconds, 8);
  assert.ok(data.calculatedAt);
  const history = await (await request('/api/history')).json();
  assert.equal(history.length, 2);
  assert.match(history[0].id, /^[a-f0-9-]{36}$/);
});

test('invalid HTML and API requests return all errors and preserve input', async () => {
  const bad = 'bpm=241&timeSignature=9%2F8&bars=2.5';
  const html = await request('/calculate', form(bad));
  assert.equal(html.status, 400);
  const text = await html.text();
  for (const value of ['241', '9/8', '2.5']) assert.ok(text.includes(value));
  const api = await request('/api/calculate?' + bad);
  assert.equal(api.status, 400);
  const data = await api.json();
  assert.equal(data.error, 'ValidationError');
  assert.equal(Object.keys(data.details).length, 3);
});

test('oversized body with content-length returns 413', async () => {
  const res = await request('/calculate', form('x'.repeat(10241)));
  assert.equal(res.status, 413);
  assert.match(await res.text(), /Payload Too Large/);
});

test('oversized chunked body returns 413 without resetting connection', async () => {
  const status = await new Promise((resolve, reject) => {
    const req = http.request(base + '/calculate', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('HTTP timeout')));
    req.write('x'.repeat(6000));
    req.write('y'.repeat(5000));
    req.end();
  });
  assert.equal(status, 413);
});

test('exactly 10 KB is accepted', async () => {
  const prefix = query + '&padding=';
  const res = await request('/calculate', form(prefix + 'x'.repeat(10240 - prefix.length)));
  assert.equal(res.status, 200);
});

test('404, 405 and invalid history limits', async () => {
  for (const route of ['/missing', '/api/missing']) assert.equal((await request(route)).status, 404);
  const res = await request('/', { method: 'POST' });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET');
  for (const limit of ['0', '101', '1.5', 'abc', '']) {
    assert.equal((await request('/api/history?limit=' + limit)).status, 400);
  }
});

test('concurrent writes and restart preserve all calculations, CSV and DELETE work', async () => {
  assert.equal((await request('/api/history', { method: 'DELETE' })).status, 204);
  const responses = await Promise.all(Array.from({ length: 50 }, () => request('/api/calculate?' + query)));
  for (const res of responses) { assert.equal(res.status, 200); await res.json(); }
  const history = await (await request('/api/history?limit=100')).json();
  assert.equal(history.length, 50);
  assert.equal(new Set(history.map(item => item.id)).size, 50);
  assert.equal((await (await request('/api/history')).json()).length, 20);
  const csv = await request('/api/history.csv');
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-disposition'), /history\.csv/);
  assert.equal((await csv.text()).split('\n').length, 51);
  await stop();
  await start();
  assert.equal((await (await request('/api/history?limit=100')).json()).length, 50);
  const deleted = await request('/api/history', { method: 'DELETE' });
  assert.equal(deleted.status, 204);
  assert.equal(await deleted.text(), '');
  assert.deepEqual(await (await request('/api/history')).json(), []);
});

test('corrupt and empty history files return generic 500; missing file reads empty', async () => {
  const file = path.join(dir, 'data', 'history.json');
  for (const content of ['{bad', '', '{}']) {
    await fs.writeFile(file, content);
    const res = await request('/api/history');
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'InternalServerError', message: 'Internal server error' });
    assert.equal((await request('/api/calculate?' + query)).status, 500);
  }
  await fs.unlink(file);
  assert.deepEqual(await (await request('/api/history')).json(), []);
  assert.equal((await request('/api/calculate?' + query)).status, 200);
});
