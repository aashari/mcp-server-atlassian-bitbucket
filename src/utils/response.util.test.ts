import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from '@jest/globals';
import { saveRawResponse } from './response.util.js';

const itOnUnix = process.platform === 'win32' ? it.skip : it;

describe('saveRawResponse', () => {
	const save = () =>
		saveRawResponse('https://x.invalid', 'GET', null, { a: 1 }, 200, 1);

	itOnUnix('keeps responses readable by this user only', () => {
		const file = save();
		expect(file).not.toBeNull();
		const dir = path.dirname(file!);
		expect(fs.statSync(file!).mode & 0o777).toBe(0o600);
		expect(fs.statSync(dir).mode & 0o777).toBe(0o700);

		// A directory left open by an earlier version is closed.
		fs.chmodSync(dir, 0o755);
		const next = save();
		expect(next).not.toBeNull();
		expect(fs.statSync(dir).mode & 0o777).toBe(0o700);
		fs.unlinkSync(file!);
		fs.unlinkSync(next!);
	});
});
