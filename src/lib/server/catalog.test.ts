import { describe, expect, it, vi } from 'vitest';
import { isRedirect, redirect } from '@sveltejs/kit';
import { FILE_ORIGINS, fileUrl, getCatalog, partUrl } from './catalog.ts';

vi.mock('./env.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('./env.ts')>()),
	isDemo: () => false,
	appEnv: () => ({ CACHE: cache }),
	runInBackground: () => undefined
}));

const cache = vi.hoisted(() => ({ get: vi.fn(async (): Promise<unknown> => null), put: async () => undefined }));
const index = vi.hoisted(() => ({ value: { builtAt: '2027-01-01' }, storedAt: 1 }));
vi.mock('./archive-index.ts', () => ({ getArchiveIndex: async () => index }));
vi.mock('#lib/music/catalog.ts', () => ({ buildCatalog: () => ({ pieces: [], byId: new Map() }) }));

it('builds the catalog again when the build it shared died with the request that began it', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
	const dead = new Error('This promise was created by a request that has since ended, so it can never settle.');
	// catalogFor awaits the stored catalog; a rejection there stands in for the dead wait.
	cache.get.mockReturnValueOnce({ catch: () => Promise.reject(dead) } as never);
	const first = getCatalog();
	const second = getCatalog();
	expect(await first).toEqual({ ok: false, reason: 'failed' });
	expect(await second).toMatchObject({ ok: true });
});

describe('file links', () => {
	// SvelteKit 3 refuses external redirects unless allowed; that once broke /ueben/[id] with a 500.
	it.each(['application/pdf', 'application/vnd.google-apps.document', 'application/vnd.google-apps.spreadsheet'])(
		'redirects to a %s file with the allowed origins',
		(mimeType) => {
			let thrown: unknown;
			try {
				redirect(303, fileUrl('abc', mimeType), { external: FILE_ORIGINS });
			} catch (error) {
				thrown = error;
			}
			expect(isRedirect(thrown)).toBe(true);
		}
	);

	it('keeps a PDF opened via link in the app', () => {
		expect(partUrl('abc', 'application/pdf', true)).toBe('/api/noten/abc');
	});
});
