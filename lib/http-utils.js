export const MAX_BODY_BYTES = 10 * 1024;

export class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body exceeds 10 KB limit');
    this.name = 'PayloadTooLargeError';
    this.statusCode = 413;
  }
}

export function sendHtml(res, statusCode, html, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    ...extraHeaders
  });
  res.end(html);
}

export function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

export function parseQuery(urlObj) {
  const obj = {};
  for (const [key, value] of urlObj.searchParams.entries()) {
    obj[key] = value;
  }
  return obj;
}

export async function readBody(req) {
  const contentLengthHeader = req.headers['content-length'];
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      req.destroy();
      throw new PayloadTooLargeError();
    }
  }

  let totalBytes = 0;
  const chunks = [];

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      req.destroy();
      throw new PayloadTooLargeError();
    }
    chunks.push(buf);
  }

  const rawBody = Buffer.concat(chunks).toString('utf8');
  const params = new URLSearchParams(rawBody);
  const parsed = {};
  for (const [key, value] of params.entries()) {
    parsed[key] = value;
  }
  return parsed;
}