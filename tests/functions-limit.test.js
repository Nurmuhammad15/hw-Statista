// Vercel's free plan allows at most 12 serverless functions. Every file in api/ (except names starting with _) is one function.
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Vercel function limit', () => {
  it('api/ contains a single function file', () => {
    const files = readdirSync(new URL('../api/', import.meta.url), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
    expect(files.map((f) => f.name)).toEqual(['index.js']);
  });
});
