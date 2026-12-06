import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { uploadExampleFor } from './uploadExamples';

describe('upload example photos', () => {
  it.each([
    ['front', '/front-example.jpg'],
    ['side', '/side-example.jpg'],
  ] as const)('keeps the previous %s example asset', (view, expectedSrc) => {
    const example = uploadExampleFor(view);

    expect(example.src).toBe(expectedSrc);
    expect(example.alt).toBe('Example');
    expect(existsSync(resolve(process.cwd(), 'public', expectedSrc.slice(1)))).toBe(true);
  });
});
