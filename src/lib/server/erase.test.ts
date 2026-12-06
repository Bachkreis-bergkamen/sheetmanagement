import { describe, expect, it } from 'vitest';
import { EraseAddressError, eraseMember, previewErase } from './erase.ts';

describe('Mitglied löschen', () => {
	// An empty address would match every row with an empty cell (#467).
	it.each(['', '   ', 'kein-name'])('refuses %j before touching anything', async (email) => {
		await expect(previewErase(email)).rejects.toBeInstanceOf(EraseAddressError);
		await expect(eraseMember(email)).rejects.toBeInstanceOf(EraseAddressError);
	});
});
