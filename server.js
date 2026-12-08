import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { calculateTempoAndDelay } from './lib/calculator.js';
import { validateInput } from './lib/validate.js';
import {
  getHistory,
  initializeHistory,
  appendHistory,
  clearHistory,
  CorruptedHistoryError
} from './lib/storage.js';
import {
  sendHtml,
  sendJson,
  parseQuery,
  readBody,
  PayloadTooLargeError
} from './lib/http-utils.js';

const PORT = Number(process.env.PORT ?? 3000);
const PUBLIC_DIR = path.resolve('public');
const AUTHOR_NAME = 'Серикбеккызы Жибек';
const STUDENT_ID = '251056';
const VARIANT_NUMBER = 16;
const DOMAIN_NAME = 'Music Library and Playlists';

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderLayout(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="/style.css" />
</head>
<body>
  <header>
    <h1>${escapeHtml(title)}</h1>
    <nav>
      <a href="/">Calculator</a>
      <a href="/about">About</a>
      <a href="/api/history">History JSON</a>
      <a href="/api/history.csv">History CSV</a>
    </nav>
  </header>
  <main>
    ${bodyHtml}
  </main>
  <footer>
    <p>${escapeHtml(AUTHOR_NAME)} · ID: ${escapeHtml(STUDENT_ID)} · Variant ${VARIANT_NUMBER} (${escapeHtml(DOMAIN_NAME)})</p>
  </footer>
</body>
</html>`;
}

function renderFormPage({ values = { bpm: '', timeSignature: '4/4', bars: '' }, errors = {} } = {}) {
  const errorEntries = Object.entries(errors);
  const errorsHtml =
    errorEntries.length > 0
      ? `<div class="error-box" role="alert">
          <strong>Please fix the following errors:</strong>
          <ul>
            ${errorEntries.map(([field, msg]) => `<li><strong>${escapeHtml(field)}:</strong> ${escapeHtml(msg)}</li>`).join('')}
          </ul>
        </div>`
      : '';

  const sig = values.timeSignature ?? '4/4';
  const knownSignature = ['4/4', '3/4', '6/8'].includes(sig);
  const invalidSignature = knownSignature ? '' : `<option value="${escapeHtml(sig)}" selected disabled>${escapeHtml(sig || 'Select a time signature')}</option>`;
  const invalidValues = Object.entries(errors).map(([field]) => `<li>${escapeHtml(field)}: ${escapeHtml(values[field] ?? '')}</li>`).join('');

  return renderLayout(
    'Tempo & Delay Calculator (Variant 16)',
    `<section class="card">
      <h2>Calculate Tempo &amp; Delay Times</h2>
      ${errorsHtml}
      ${invalidValues ? `<p>Submitted values for invalid fields:</p><ul class="submitted-values">${invalidValues}</ul>` : ''}
      <form action="/calculate" method="POST">
        <div class="field">
          <label for="bpm">BPM (40–240)</label>
          <input id="bpm" name="bpm" type="number" min="40" max="240" step="any" value="${escapeHtml(values.bpm ?? '')}" required />
        </div>

        <div class="field">
          <label for="timeSignature">Time Signature</label>
          <select id="timeSignature" name="timeSignature" required>
            ${invalidSignature}
            <option value="4/4" ${sig === '4/4' ? 'selected' : ''}>4/4</option>
            <option value="3/4" ${sig === '3/4' ? 'selected' : ''}>3/4</option>
            <option value="6/8" ${sig === '6/8' ? 'selected' : ''}>6/8</option>
          </select>
        </div>

        <div class="field">
          <label for="bars">Bars (1–128)</label>
          <input id="bars" name="bars" type="number" min="1" max="128" step="1" value="${escapeHtml(values.bars ?? '')}" required />
        </div>

        <button type="submit">Calculate</button>
      </form>
    </section>`
  );
}

function renderResultPage({ input, result, recentHistory }) {
  const badgeClass = `badge-${escapeHtml(result.category)}`;
  const recentHtml =
    recentHistory.length === 0
      ? '<p>No saved calculations yet.</p>'
      : `<ul>
          ${recentHistory
            .map(
              (item) =>
                `<li>${escapeHtml(item.input.bpm)} BPM, ${escapeHtml(item.input.timeSignature)}, ${escapeHtml(item.input.bars)} bars → ${escapeHtml(item.result.totalLengthSeconds)} s (${escapeHtml(item.result.categoryLabel)})</li>`
            )
            .join('')}
        </ul>`;

  return renderLayout(
    'Calculation Result — Variant 16',
    `<section class="card">
      <h2>Result</h2>
      <p><strong>Input:</strong> BPM: ${escapeHtml(input.bpm)}, Time Signature: ${escapeHtml(input.timeSignature)}, Bars: ${escapeHtml(input.bars)}</p>
      <p><strong>Category:</strong> <span class="badge ${badgeClass}">${escapeHtml(result.categoryLabel)}</span></p>
      <ul>
        <li><strong>ms per beat:</strong> ${escapeHtml(result.msPerBeat)} ms</li>
        <li><strong>1/4 delay:</strong> ${escapeHtml(result.delaysMs.quarter)} ms</li>
        <li><strong>1/8 delay:</strong> ${escapeHtml(result.delaysMs.eighth)} ms</li>
        <li><strong>1/16 delay:</strong> ${escapeHtml(result.delaysMs.sixteenth)} ms</li>
        <li><strong>Dotted 1/8 delay:</strong> ${escapeHtml(result.delaysMs.dottedEighth)} ms</li>
        <li><strong>Bar length:</strong> ${escapeHtml(result.barLengthSeconds)} s</li>
        <li><strong>Total length (${escapeHtml(input.bars)} bars):</strong> ${escapeHtml(result.totalLengthSeconds)} s</li>
      </ul>
      <div class="actions">
        <a href="/">Calculate again</a>
        <a href="#recent-history">Last 10 calculations</a>
      </div>
    </section>
    <section class="card" id="recent-history">
      <h3>Last 10 Calculations</h3>
      ${recentHtml}
    </section>`
  );
}

function csvEscape(val) {
  const str = String(val ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

const routes = new Map([
  [
    'GET /',
    async (_req, res) => {
      const html = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
      sendHtml(res, 200, html);
    }
  ],
  [
    'GET /style.css',
    async (_req, res) => {
      const css = await fs.readFile(path.join(PUBLIC_DIR, 'style.css'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
      res.end(css);
    }
  ],
  [
    'POST /calculate',
    async (req, res) => {
      const body = await readBody(req);
      const checked = validateInput(body);
      if (!checked.ok) {
        sendHtml(
          res,
          400,
          renderFormPage({ values: checked.values, errors: checked.errors })
        );
        return;
      }

      const result = calculateTempoAndDelay(checked.values);
      await appendHistory({ input: checked.values, result });
      const recentHistory = await getHistory(10);

      sendHtml(
        res,
        200,
        renderResultPage({
          input: checked.values,
          result,
          recentHistory
        })
      );
    }
  ],
  [
    'GET /api/calculate',
    async (_req, res, urlObj) => {
      const query = parseQuery(urlObj);
      const checked = validateInput(query);
      if (!checked.ok) {
        sendJson(res, 400, {
          error: 'ValidationError',
          details: checked.errors
        });
        return;
      }

      const result = calculateTempoAndDelay(checked.values);
      const saved = await appendHistory({ input: checked.values, result });

      sendJson(res, 200, {
        input: checked.values,
        result,
        calculatedAt: saved.createdAt
      });
    }
  ],
  [
    'GET /api/history',
    async (_req, res, urlObj) => {
      const rawLimit = urlObj.searchParams.get('limit');
      let limit = 20;
      if (rawLimit !== null) {
        if (!/^\d+$/.test(rawLimit.trim())) {
          sendJson(res, 400, {
            error: 'ValidationError',
            details: { limit: 'limit must be an integer between 1 and 100' }
          });
          return;
        }
        limit = Number(rawLimit.trim());
        if (limit < 1 || limit > 100) {
          sendJson(res, 400, {
            error: 'ValidationError',
            details: { limit: 'limit must be between 1 and 100' }
          });
          return;
        }
      }

      const items = await getHistory(limit);
      sendJson(res, 200, items);
    }
  ],
  [
    'GET /api/history.csv',
    async (_req, res) => {
      const items = await getHistory(Infinity);
      const header = [
        'id',
        'createdAt',
        'bpm',
        'timeSignature',
        'bars',
        'msPerBeat',
        'delay1_4_ms',
        'delay1_8_ms',
        'delay1_16_ms',
        'delayDotted1_8_ms',
        'barLengthSeconds',
        'totalLengthSeconds',
        'category'
      ].join(',');

      const rows = items.map((item) =>
        [
          item.id,
          item.createdAt,
          item.input.bpm,
          item.input.timeSignature,
          item.input.bars,
          item.result.msPerBeat,
          item.result.delaysMs.quarter,
          item.result.delaysMs.eighth,
          item.result.delaysMs.sixteenth,
          item.result.delaysMs.dottedEighth,
          item.result.barLengthSeconds,
          item.result.totalLengthSeconds,
          item.result.category
        ]
          .map(csvEscape)
          .join(',')
      );

      const csv = [header, ...rows].join('\n');
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="history.csv"'
      });
      res.end(csv);
    }
  ],
  [
    'DELETE /api/history',
    async (_req, res) => {
      await clearHistory();
      res.writeHead(204);
      res.end();
    }
  ],
  [
    'GET /about',
    async (_req, res) => {
      sendHtml(
        res,
        200,
        renderLayout(
          'About — Variant 16',
          `<section class="card">
            <h2>Student &amp; Variant Information</h2>
            <p><strong>Full Name:</strong> ${escapeHtml(AUTHOR_NAME)}</p>
            <p><strong>Student ID:</strong> ${escapeHtml(STUDENT_ID)}</p>
            <p><strong>Variant Number:</strong> ${VARIANT_NUMBER}</p>
            <p><strong>Domain:</strong> ${escapeHtml(DOMAIN_NAME)}</p>
          </section>`
        )
      );
    }
  ]
]);

const knownPaths = new Set([
  '/',
  '/style.css',
  '/calculate',
  '/api/calculate',
  '/api/history',
  '/api/history.csv',
  '/about'
]);

function allowedMethodsForPath(pathname) {
  const methods = [];
  for (const key of routes.keys()) {
    const [method, routePath] = key.split(' ');
    if (routePath === pathname) {
      methods.push(method);
    }
  }
  return methods;
}

const server = http.createServer(async (req, res) => {
  const startNs = process.hrtime.bigint();
  const method = (req.method || 'GET').toUpperCase();
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const pathname = urlObj.pathname;

  res.on('finish', () => {
    const durationMs = (Number(process.hrtime.bigint() - startNs) / 1e6).toFixed(1);
    console.log(
      `${new Date().toISOString()} ${method} ${pathname} ${res.statusCode} ${durationMs}ms`
    );
  });

  try {
    const handler = routes.get(`${method} ${pathname}`);
    if (handler) {
      await handler(req, res, urlObj);
      return;
    }

    if (knownPaths.has(pathname)) {
      const allowed = allowedMethodsForPath(pathname);
      const allowHeader = allowed.join(', ');
      if (pathname.startsWith('/api/')) {
        sendJson(
          res,
          405,
          { error: 'MethodNotAllowed', allowed },
          { Allow: allowHeader }
        );
      } else {
        sendHtml(
          res,
          405,
          renderLayout(
            '405 Method Not Allowed',
            `<section class="card"><h2>405 Method Not Allowed</h2><p>Allowed methods: ${escapeHtml(allowHeader)}</p></section>`
          ),
          { Allow: allowHeader }
        );
      }
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'NotFound', path: pathname });
    } else {
      sendHtml(
        res,
        404,
        renderLayout(
          '404 Not Found',
          `<section class="card"><h2>404 Not Found</h2><p>Route ${escapeHtml(pathname)} does not exist.</p></section>`
        )
      );
    }
  } catch (err) {
    if (err instanceof PayloadTooLargeError || err.statusCode === 413) {
      if (pathname.startsWith('/api/')) {
        sendJson(res, 413, { error: 'PayloadTooLarge', message: 'Body exceeds 10 KB' }, { Connection: 'close' });
      } else {
        sendHtml(
          res,
          413,
          renderLayout(
            '413 Payload Too Large',
            '<section class="card"><h2>413 Payload Too Large</h2><p>Request body exceeds 10 KB.</p></section>'
          ),
          { Connection: 'close' }
        );
      }
      return;
    }

    if (err instanceof CorruptedHistoryError) {
      console.error('History storage error:', err.message);
    } else {
      console.error('Unhandled server error:', err.message);
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 500, { error: 'InternalServerError', message: 'Internal server error' });
    } else {
      sendHtml(
        res,
        500,
        renderLayout(
          '500 Internal Server Error',
          '<section class="card"><h2>500 Internal Server Error</h2><p>Something went wrong on the server.</p></section>'
        )
      );
    }
  }
});

await initializeHistory();
server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${server.address().port}`);
});
