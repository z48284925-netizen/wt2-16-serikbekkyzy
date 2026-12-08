import fs from 'node:fs/promises';
import { calculateTempoAndDelay } from '../lib/calculator.js';
import { appendHistory } from '../lib/storage.js';

const seed = JSON.parse(await fs.readFile(new URL('../data/seed.json', import.meta.url), 'utf8'));
const record = await appendHistory({ ...seed, result: calculateTempoAndDelay(seed.input) });
console.log(`Seed record added: ${record.id}`);
