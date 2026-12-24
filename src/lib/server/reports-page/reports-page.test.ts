import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import type { Library } from '#lib/server/library.ts';
import { formData, type FormFields } from '#lib/testing/form.ts';

/** The forms on /meldungen (#483): only real reports and findings become work, and only for people who scan. */

const PIECE = { id: 'p1', title: 'Finlandia', detail: { id: 'folder1', title: 'Finlandia', parts: [{ id: 'f1', label: 'Violine 1', fileName: 'Finlandia - Violine 1.pdf', mimeType: 'application/pdf', section: '' }] } };
const library = { pieces: [PIECE], piecesById: new Map([['p1', PIECE]]), catalog: { ok: true, catalog: {} } } as unknown as Library;
const hints = new Map([['f1', { problem: 'empty' }]]);
const reports: Record<string, unknown>[] = [];
const calls = { toScan: vi.fn(), found: vi.fn(), missing: vi.fn(), mark: vi.fn(), status: vi.fn() };

vi.mock('#lib/server/env.ts', () => ({ isDemo: () => false, isOn: () => true, appEnv: () => ({}) }));
vi.mock('#lib/server/library.ts', () => ({ getLibrary: async () => library }));
vi.mock('#lib/server/archive-index.ts', () => ({ getArchiveIndex: async () => ({ value: {} }) }));
vi.mock('#lib/server/part-checks.ts', () => ({ getPartHints: async () => ({ hints }), dismissPartHint: vi.fn() }));
vi.mock('#lib/server/repertoire.ts', () => ({ getFeedback: async () => ({ tables: {}, reports }) }));
vi.mock('#lib/server/scan-tasks.ts', () => ({ scanners: async () => [{ email: 'ole@example.org', name: 'Ole' }] }));
vi.mock('#lib/server/services.ts', () => ({ driveWriteEnabled: () => true }));
vi.mock('#lib/server/feedback.ts', () => ({
	formText: (form: FormData, name: string, max = 200) => String(form.get(name) ?? '').trim().slice(0, max),
	sendToScan: (...args: unknown[]) => calls.toScan(...args),
	sendFoundToScan: (...args: unknown[]) => calls.found(...args),
	confirmMissingPart: (...args: unknown[]) => calls.missing(...args),
	markReportedFile: (...args: unknown[]) => calls.mark(...args),
	setReportStatus: (...args: unknown[]) => calls.status(...args),
	useSuggestedRecording: vi.fn()
}));

const { changeStatus, confirmMissing, markFile, sendFindingToScan, sendReportToScan } = await import('./actions.ts');

const vera = { access: { user: { email: 'vera@example.org', name: 'Vera' } } } as unknown as App.Locals;
const post = (fields: FormFields) => new Request('http://app/meldungen', { method: 'POST', body: formData(fields) });

beforeEach(() => {
	reports.length = 0;
	for (const call of Object.values(calls)) call.mockReset().mockResolvedValue(true);
});

describe('to the scanning team', () => {
	it('hands a report over with its job', async () => {
		expect(await sendReportToScan(vera, post({ id: 'r1', assignee: 'OLE@example.org', task: 'Neu scannen' }))).toEqual({ saved: true, sent: true });
		expect(calls.toScan).toHaveBeenCalledWith('r1', expect.objectContaining({ assignee: 'ole@example.org', task: 'Neu scannen' }), vera.access.user);
	});

	it("refuses someone who doesn't scan", async () => {
		expect(await sendReportToScan(vera, post({ id: 'r1', assignee: 'mia@example.org' }))).toMatchObject({ status: 400, data: { message: t.gaps.notScanner } });
		expect(calls.toScan).not.toHaveBeenCalled();
	});

	it("makes a report of a real finding only, with the check's own words", async () => {
		expect(await sendFindingToScan(vera, post({ fileId: 'f1', comment: 'erfunden' }))).toEqual({ saved: true, sent: true });
		expect(calls.found).toHaveBeenCalledWith(expect.objectContaining({ pieceId: 'p1', part: 'Violine 1', comment: t.gaps.hint.empty }), expect.anything(), vera.access.user);
		expect(await sendFindingToScan(vera, post({ fileId: 'f2' }))).toMatchObject({ status: 404 });
	});
});

describe('sorting reports', () => {
	it('says when a report is gone, and when Drive refused', async () => {
		calls.status.mockResolvedValueOnce(undefined).mockResolvedValueOnce(false);
		expect(await changeStatus(vera, post({ id: 'weg' }), 'done')).toMatchObject({ status: 404 });
		expect(await changeStatus(vera, post({ id: 'r1' }), 'done')).toEqual({ saved: true, warning: t.reports.driveFailed });
	});

	it("only writes the convention's words into a file's name", async () => {
		expect(await markFile(post({ id: 'r1', status: 'quatsch' }))).toMatchObject({ status: 400 });
		expect(calls.mark).not.toHaveBeenCalled();
	});

	it('works out the name of a missing part itself, or says what to make by hand', async () => {
		reports.push({ id: 'r1', kind: 'missing', part: 'Viola', pieceId: 'p1', fileId: '' }, { id: 'r2', kind: 'wrong', part: 'Viola', pieceId: 'p1', fileId: 'f1' });
		expect(await confirmMissing(post({ id: 'r1', name: '../böse.pdf' }))).toEqual({ saved: true });
		expect(calls.missing.mock.calls[0]?.[1]).toMatchObject({ folderId: 'folder1', name: expect.stringContaining('Finlandia') });
		calls.missing.mockResolvedValueOnce(false);
		expect(await confirmMissing(post({ id: 'r1' }))).toMatchObject({ saved: false, manual: { id: 'r1' } });
		expect(await confirmMissing(post({ id: 'r2' }))).toMatchObject({ status: 404 });
	});
});
