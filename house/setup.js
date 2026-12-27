// Where things live on the House's own disk. The data and the secret stay out of git.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { House } from './house.js';

export const DATA = process.env.DATA ?? join(import.meta.dirname, '..', 'data');
export const SLEEPER = process.env.SLEEPER ?? 'http://http--sleeper-one.sprite.internal';

// The test copy plays with the stand-in and says so on the page.
export function openHouse() {
  mkdirSync(DATA, { recursive: true });
  return new House(join(DATA, 'house.db'), { ai: process.env.ONE_NOTE_TEST === '1' ? 'fake' : 'groq' });
}

export function readSecret() {
  const secret = readFileSync(process.env.SECRET_FILE ?? '/home/sprite/secret/shared', 'utf8').trim();
  if (!secret) throw new Error('the shared secret is empty');
  return secret;
}
