import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.resolve('data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');

let writeQueue = Promise.resolve();

function enqueueWrite(task) {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => {});
  return next;
}

export class CorruptedHistoryError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CorruptedHistoryError';
  }
}

async function readHistoryUnsafe() {
  try {
    const content = await fs.readFile(HISTORY_FILE, 'utf8');
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      throw new CorruptedHistoryError('History root must be an array');
    }
    return parsed;
  } catch (err) {
    if (err.code === 'ENOENT') {
      return [];
    }
    if (err instanceof CorruptedHistoryError || err instanceof SyntaxError) {
      throw new CorruptedHistoryError('Corrupted history.json');
    }
    throw err;
  }
}

async function writeHistoryUnsafe(items) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempFile = HISTORY_FILE + '.tmp';
  await fs.writeFile(tempFile, JSON.stringify(items, null, 2), 'utf8');
  await fs.rename(tempFile, HISTORY_FILE);
}

export async function initializeHistory() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.writeFile(HISTORY_FILE, '[]', { flag: 'wx' });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  }
}

export async function getHistory(limit = 20) {
  await writeQueue;
  const items = await readHistoryUnsafe();
  const newestFirst = [...items].reverse();
  return newestFirst.slice(0, limit);
}

export async function appendHistory({ input, result, student }) {
  return enqueueWrite(async () => {
    const items = await readHistoryUnsafe();
    const record = {
      id: crypto.randomUUID(),
      input,
      result,
      createdAt: new Date().toISOString(),
      ...(student ? { student } : {})
    };
    items.push(record);
    await writeHistoryUnsafe(items);
    return record;
  });
}

export async function clearHistory() {
  return enqueueWrite(async () => {
    await writeHistoryUnsafe([]);
  });
}