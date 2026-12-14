import { describe, expect, it, vi } from 'vitest';

vi.mock('../env.ts', async (original) => ({ ...(await original<object>()), isOn: () => true, runInBackground: () => {} }));
vi.mock('../errors.ts', () => ({ recordError: async () => {}, messageOf: String }));

const { argsFromQuery } = await import('./rest.ts');
const { TOOLS } = await import('./tools.ts');

const tool = (name: string) => TOOLS.find((candidate) => candidate.name === name)!;

describe('the REST API', () => {
	it('reads a query as the tool’s arguments, by its schema', () => {
		expect(argsFromQuery(tool('list_dates'), new URLSearchParams('from=2027-01-01&days=30&unanswered=true'))).toEqual({ from: '2027-01-01', days: 30, unanswered: true });
		expect(argsFromQuery(tool('read_page'), new URLSearchParams('path=/fahrten&forms=false'))).toEqual({ path: '/fahrten', forms: false });
		// Left as given, so the tool says what's wrong.
		expect(argsFromQuery(tool('list_dates'), new URLSearchParams('days=lots'))).toEqual({ days: 'lots' });
		expect(argsFromQuery(tool('search'), new URLSearchParams('nope=1'))).toBe('Unknown argument "nope".');
	});
});
