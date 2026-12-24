import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Right } from '#lib/access/access.ts';
import * as t from '#lib/i18n/texts.ts';
import { fakeSheet } from '#lib/testing/sheet.ts';

/**
 * Problem reports and wishes as saved (the sheet in memory, Drive faked): who may send them,
 * what the sheet and Drive get, and that Drive failing never loses a report.
 */

const sheet = fakeSheet();
vi.mock('./sheet-writes.ts', () => sheet.module);
const drive = { write: true, createComment: vi.fn(), replyToComment: vi.fn(), getFile: vi.fn(), renameFile: vi.fn(), createGoogleDoc: vi.fn() };
vi.mock('./google/drive.ts', () => ({
	createComment: (...args: unknown[]) => drive.createComment(...args),
	replyToComment: (...args: unknown[]) => drive.replyToComment(...args),
	getFile: (...args: unknown[]) => drive.getFile(...args),
	renameFile: (...args: unknown[]) => drive.renameFile(...args),
	createGoogleDoc: (...args: unknown[]) => drive.createGoogleDoc(...args)
}));
vi.mock('./archive-index.ts', () => ({ getArchiveIndex: async () => ({}) }));
vi.mock('./services.ts', () => ({ driveWriteEnabled: () => drive.write, getGoogle: () => ({ client: {} }) }));
vi.mock('./env.ts', () => ({ runInBackground: () => {} }));
vi.mock('./part-checks.ts', () => ({ dismissPartHint: async () => {} }));
const notices = { announceReport: vi.fn(), announceDone: vi.fn(), announceScans: vi.fn(), announceWish: vi.fn(), announceAnswer: vi.fn() };
vi.mock('./report-notices.ts', () => ({ announceReport: (...a: unknown[]) => notices.announceReport(...a), announceDone: (...a: unknown[]) => notices.announceDone(...a) }));
vi.mock('./scan-tasks.ts', () => ({ announceScans: (...a: unknown[]) => notices.announceScans(...a) }));
vi.mock('./wish-notices.ts', () => ({ announceWish: (...a: unknown[]) => notices.announceWish(...a), announceAnswer: (...a: unknown[]) => notices.announceAnswer(...a) }));

const feedback = await import('./feedback.ts');

const mia = { email: 'mia@example.org', name: 'Mia Beispiel' };
const ben = { email: 'ben@example.org', name: 'Ben' };
const report = { pieceId: 'egmont', pieceName: 'Egmont', part: 'Geige I', fileId: 'file-1', kind: 'pages' as const, comment: 'Seite 3 fehlt' };
const status = t.feedbackValues.reportStatus;
const wishStatus = t.feedbackValues.wishStatus;

beforeEach(() => {
	for (const key of Object.keys(sheet.tabs) as (keyof typeof sheet.tabs)[]) delete sheet.tabs[key];
	for (const key of Object.keys(sheet.missing) as (keyof typeof sheet.missing)[]) delete sheet.missing[key];
	sheet.tabs.reports = [];
	sheet.tabs.wishes = [];
	sheet.tabs.pieces = [];
	drive.write = true;
	drive.createComment.mockReset().mockResolvedValue('comment-1');
	drive.replyToComment.mockReset().mockResolvedValue(undefined);
	drive.getFile.mockReset();
	drive.renameFile.mockReset().mockResolvedValue(undefined);
	drive.createGoogleDoc.mockReset().mockResolvedValue(undefined);
	for (const notice of Object.values(notices)) notice.mockReset();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('feedbackUser', () => {
	const locals = (auth: 'on' | 'off', member: boolean, ...rights: Right[]) =>
		({ auth, access: { user: mia, member, bootstrapAdmin: false, rights: new Set(rights) } }) as unknown as App.Locals;

	it('is only a signed-in member who may view: their +1 counts once and they can be asked back', () => {
		expect(feedback.feedbackUser(locals('on', true, 'ansehen'))).toEqual(mia);
		expect(feedback.feedbackUser(locals('on', false, 'ansehen'))).toBeNull();
		expect(feedback.feedbackUser(locals('on', true))).toBeNull();
		expect(feedback.feedbackUser(locals('off', true, 'ansehen'))).toBeNull();
	});
});

describe('addReport', () => {
	it('saves the report as open with who sent it, and comments on the file in Drive without their name', async () => {
		expect(await feedback.addReport(mia, report)).toBe(true);
		expect(sheet.tabs.reports).toMatchObject([
			{ piece: 'Egmont', part: 'Geige I', fileId: 'file-1', kind: t.feedbackValues.reportKind.pages, comment: 'Seite 3 fehlt', status: status.open, reportedBy: 'Mia Beispiel <mia@example.org>', driveComment: 'comment-1' }
		]);
		const [, , driveText] = drive.createComment.mock.calls[0];
		expect(driveText).toContain('Seite 3 fehlt');
		expect(driveText).not.toContain('Mia');
		expect(notices.announceReport).toHaveBeenCalledWith(expect.objectContaining({ pieceName: 'Egmont' }), mia.email);
	});

	it('keeps the report when Drive refuses the comment', async () => {
		drive.createComment.mockRejectedValue(new Error('403 no editor access'));
		expect(await feedback.addReport(mia, report)).toBe(false);
		expect(sheet.tabs.reports).toMatchObject([{ status: status.open, driveComment: '' }]);
	});

	it('leaves Drive alone without DRIVE_WRITE', async () => {
		drive.write = false;
		expect(await feedback.addReport(mia, report)).toBeNull();
		expect(drive.createComment).not.toHaveBeenCalled();
		expect(sheet.tabs.reports).toHaveLength(1);
	});

	it('puts a suggested link into the comment on an older tab without "Vorschlag"', async () => {
		sheet.missing.reports = ['link'];
		await feedback.addReport(mia, { ...report, kind: 'recording', comment: 'Falsche Aufnahme', link: 'https://youtu.be/abc' });
		expect(sheet.tabs.reports![0].comment).toBe('Falsche Aufnahme https://youtu.be/abc');
	});
});

describe('addScanWish', () => {
	const wish = { pieceId: 'egmont', pieceName: 'Egmont', part: 'Viola', fileId: '', kind: 'missing' as const, comment: '' };

	it("goes straight to the scanning team's list, and the people who scan hear of it", async () => {
		expect(await feedback.addScanWish(mia, wish)).toBe(true);
		expect(sheet.tabs.reports).toMatchObject([{ part: 'Viola', kind: t.feedbackValues.reportKind.missing, status: status.scan, assignee: '', reportedBy: 'Mia Beispiel <mia@example.org>' }]);
		expect(notices.announceReport).toHaveBeenCalledWith(expect.objectContaining({ part: 'Viola' }), mia.email, { wish: true });
	});

	it('is saved once while someone looks after it, and again after it was closed', async () => {
		const piece = { pieceId: '', pieceName: 'Bolero – Ravel', part: '', fileId: '', kind: 'newPiece' as const, comment: '' };
		expect(await feedback.addScanWish(mia, piece)).toBe(true);
		expect(await feedback.addScanWish(ben, { ...piece, pieceName: 'bolero – ravel' })).toBe(false);
		expect(await feedback.addScanWish(ben, wish)).toBe(true);
		expect(sheet.tabs.reports).toHaveLength(2);
		sheet.tabs.reports![0].status = status.done;
		expect(await feedback.addScanWish(ben, piece)).toBe(true);
	});
});

describe('setReportStatus', () => {
	beforeEach(() => {
		sheet.tabs.reports = [{ id: 'r1', piece: 'Egmont', pieceId: 'egmont', part: 'Geige I', fileId: 'file-1', kind: t.feedbackValues.reportKind.pages, status: status.open, reportedBy: 'Mia Beispiel <mia@example.org>', driveComment: 'comment-1', marked: '' }];
	});

	it('closes the report, resolves its Drive comment and tells the member it is done', async () => {
		expect(await feedback.setReportStatus('r1', 'done', 'Neu gescannt', ben)).toBe(true);
		expect(sheet.tabs.reports![0]).toMatchObject({ status: status.done, note: 'Neu gescannt' });
		expect(drive.replyToComment).toHaveBeenCalledWith({}, 'file-1', 'comment-1', 'resolve', 'Neu gescannt');
		expect(notices.announceDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1', reportedBy: 'Mia Beispiel <mia@example.org>' }), ben.email);
	});

	it('reopens the Drive comment when the report opens again, and tells nobody', async () => {
		await feedback.setReportStatus('r1', 'open', '', ben);
		expect(drive.replyToComment).toHaveBeenCalledWith({}, 'file-1', 'comment-1', 'reopen', expect.any(String));
		expect(notices.announceDone).not.toHaveBeenCalled();
	});

	it('still saves the status when Drive refuses, and says so', async () => {
		drive.replyToComment.mockRejectedValue(new Error('403'));
		expect(await feedback.setReportStatus('r1', 'dismissed', '')).toBe(false);
		expect(sheet.tabs.reports![0].status).toBe(status.dismissed);
	});

	it('is undefined for a report that is gone', async () => {
		expect(await feedback.setReportStatus('weg', 'done', '')).toBeUndefined();
	});
});

describe('confirmMissingPart', () => {
	beforeEach(() => {
		sheet.tabs.reports = [{ id: 'r1', piece: 'Egmont', kind: t.feedbackValues.reportKind.missing, status: status.open }];
	});

	it('creates the placeholder in the piece folder and closes the report', async () => {
		expect(await feedback.confirmMissingPart('r1', { name: 'Egmont - Horn I - FEHLT', folderId: 'folder-1' })).toBe(true);
		expect(drive.createGoogleDoc).toHaveBeenCalledWith({}, 'Egmont - Horn I - FEHLT', 'folder-1');
		expect(sheet.tabs.reports![0].status).toBe(status.done);
	});

	it('changes nothing when Drive refuses or may not be written', async () => {
		drive.createGoogleDoc.mockRejectedValue(new Error('403'));
		expect(await feedback.confirmMissingPart('r1', { name: 'x', folderId: 'f' })).toBe(false);
		drive.write = false;
		expect(await feedback.confirmMissingPart('r1', { name: 'x', folderId: 'f' })).toBe(false);
		expect(sheet.tabs.reports![0].status).toBe(status.open);
	});
});

describe('wishes', () => {
	const wish = { kind: 'piece' as const, title: 'Moldau', composer: 'Smetana', link: '', description: '' };

	it('keeps no name or address for an anonymous wish', async () => {
		await feedback.addWish(mia, wish, { anonymous: true });
		await feedback.addWish(ben, { ...wish, title: 'Bolero' });
		expect(sheet.tabs.wishes).toMatchObject([
			{ title: 'Moldau', submittedBy: '', votes: '', status: wishStatus.open },
			{ title: 'Bolero', submittedBy: 'Ben <ben@example.org>' }
		]);
		expect(JSON.stringify(sheet.tabs.wishes![0])).not.toContain('mia');
	});

	it('"Wieder spielen" makes one wish, then counts and takes back each +1', async () => {
		const piece = { id: 'egmont', title: 'Egmont', composer: 'Beethoven' };
		expect(await feedback.playAgain(piece, mia)).toBe(true);
		expect(await feedback.playAgain(piece, ben)).toBe(true);
		expect(sheet.tabs.wishes).toHaveLength(1);
		expect(sheet.tabs.wishes![0].votes).toBe('mia@example.org, ben@example.org');
		expect(await feedback.playAgain(piece, mia)).toBe(false);
		expect(sheet.tabs.wishes![0].votes).toBe('ben@example.org');
		// Once it's done, a new +1 starts a new wish.
		sheet.tabs.wishes![0].status = wishStatus.done;
		await feedback.playAgain(piece, mia);
		expect(sheet.tabs.wishes).toHaveLength(2);
	});

	it('plans only open wishes when they go into a programme', async () => {
		sheet.tabs.wishes = [
			{ id: 'w1', status: wishStatus.open },
			{ id: 'w2', status: wishStatus.declined },
			{ id: 'w3', status: wishStatus.open }
		];
		await feedback.planWishes(['w1', 'w2']);
		expect(sheet.tabs.wishes.map((w) => w.status)).toEqual([wishStatus.planned, wishStatus.declined, wishStatus.open]);
	});

	it('lets the writer delete their own open wish, admins any, and nobody else', async () => {
		sheet.tabs.wishes = [{ id: 'w1', submittedBy: 'Mia Beispiel <mia@example.org>', status: wishStatus.open }];
		expect(await feedback.deleteWish('w1', ben, false)).toBe('forbidden');
		expect(sheet.tabs.wishes).toHaveLength(1);
		expect(await feedback.deleteWish('w1', mia, false)).toBe(true);
		expect(sheet.tabs.wishes).toEqual([]);
		expect(await feedback.deleteWish('w1', mia, true)).toBe(false);
	});

	it('tells followers about a new answer, not about the same one saved again', async () => {
		sheet.tabs.wishes = [{ id: 'w1', kind: 'Stück', title: 'Moldau', status: wishStatus.open, answer: '' }];
		await feedback.setWishStatus('w1', 'planned', 'Im Frühjahr', 'David');
		await feedback.setWishStatus('w1', 'planned', 'Im Frühjahr', 'David');
		expect(notices.announceAnswer).toHaveBeenCalledTimes(1);
		expect(sheet.tabs.wishes[0]).toMatchObject({ status: wishStatus.planned, answer: 'Im Frühjahr' });
	});
});
