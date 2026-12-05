import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

it('checks role, ownership and export grants in an isolated PostgreSQL database', async () => {
  const run = promisify(execFile);
  await expect(run(process.execPath,['scripts/test-member-boundaries.mjs'])).resolves.toBeDefined();
}, 60000);
