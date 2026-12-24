import { describe, expect, it, vi } from 'vitest';

vi.mock('./env.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('./env.ts')>()),
	appEnv: () => ({ DEMO: 'true' }),
	isDemo: () => true
}));

const { config } = await import('#lib/config/index.ts');
const { buildCatalog } = await import('#lib/music/catalog.ts');
const { pieceState } = await import('./library.ts');

const pdf = (id: string, name: string) => ({ id, name, mimeType: 'application/pdf' });
const catalog = buildCatalog(
	{
		version: 3,
		archiveFolderId: 'root',
		builtAt: '',
		requestCount: 0,
		programs: [],
		categoryFiles: [],
		pieces: [
			{ folderId: 'ok', name: 'Fame', files: [pdf('a1', 'Fame - Partitur.pdf'), pdf('a2', 'Fame - Flöte.pdf'), pdf('a3', 'Fame - Geige I.pdf')] },
			{ folderId: 'pages', name: 'Swing', files: [pdf('b1', 'Swing - Flöte.pdf'), pdf('b2', 'Swing - Geige I UNVOLLSTÄNDIG.pdf')] },
			{ folderId: 'gap', name: 'Walzer', files: [pdf('c1', 'Walzer - Flöte.pdf'), pdf('c2', 'Walzer - Oboe - FEHLT')] }
		]
	},
	config
);

describe('pieceState', () => {
	const fame = catalog.byId.get('ok')!;

	it('marks voices of the Besetzung without a part as missing (#249)', () => {
		expect(pieceState(fame, 'Flöte; Geige 1 & 2', config).status).toBe('missing');
	});

	it('keeps the status when every voice has a part, or no Besetzung is entered', () => {
		expect(pieceState(fame, 'Flöte; Geige 1', config).status).toBe('ok');
		expect(pieceState(fame, undefined, config).status).toBe('ok');
	});

	it('lets missing voices outrank missing pages', () => {
		const swing = catalog.byId.get('pages')!;
		expect(swing.status).toBe('incomplete');
		expect(pieceState(swing, 'Flöte; Geige 1', config).status).toBe('incomplete');
		expect(pieceState(swing, 'Flöte; Oboe; Geige 1', config).status).toBe('missing');
	});

	it('counts the voices only while some are missing, and only with a Besetzung', () => {
		expect(pieceState(fame, 'Flöte; Geige 1 & 2; Oboe', config).voices).toEqual({ there: 2, total: 4 });
		expect(pieceState(fame, 'Flöte; Geige 1', config)).toEqual({ status: 'ok' });
		// A placeholder says something is missing, but without a Besetzung nobody knows of how many.
		const waltz = catalog.byId.get('gap')!;
		expect(pieceState(waltz, undefined, config)).toEqual({ status: 'missing' });
		expect(pieceState(waltz, 'Flöte; Oboe', config)).toEqual({ status: 'missing', voices: { there: 1, total: 2 } });
	});
});
