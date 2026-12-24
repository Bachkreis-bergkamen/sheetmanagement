import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./env.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('./env.ts')>()),
	appEnv: () => ({ DEMO: 'true' }),
	isDemo: () => true,
	isOn: () => true,
	runInBackground: (promise: Promise<unknown>) => void promise.catch(() => {})
}));

const { resetDemo } = await import('./demo/backend.ts');
const { DEMO_MEMBER } = await import('./demo/data.ts');
const { getLibrary, isPastConcert } = await import('./library.ts');
const { getAccessList, getMusicConfig, getPartAssignments, getRehearsalNotes } = await import('./repertoire.ts');
const { getArchiveIndex } = await import('./archive-index.ts');
const { lastConcert, lastNoteFor, neighbourParts, pickConcerts, programFor, saidAt, upcomingParts } = await import('./my-concerts.ts');
const { getCatalog } = await import('./catalog.ts');
const { myPartsView } = await import('./my-parts-page/view.ts');
const { ownPart } = await import('./practice.ts');
const { buildSignups } = await import('#lib/signups/signups.ts');
const { LAYOUT } = await import('#lib/repertoire/sheet.ts');

/** Sign-ups as the sheet holds them: one row per person and date. */
const signupsOf = (rows: { eventId: string; email: string; instrument: string }[]) => {
	const c = LAYOUT.signups.columns;
	return buildSignups([
		[c.event, c.who, c.name, c.answer, c.instrument, c.comment, c.answeredAt, c.eventId],
		...rows.map((row) => ['', row.email, '', 'Zusage', row.instrument, '', '', row.eventId])
	]);
};

beforeEach(async () => {
	resetDemo();
	await getArchiveIndex({ force: true });
});

describe('upcomingParts', () => {
	it('keeps the member’s PDF parts of their next two concerts with a programme, each once', async () => {
		const [library, access, music, assignments] = await Promise.all([getLibrary(), getAccessList(), getMusicConfig(), getPartAssignments()]);
		const member = access!.membersByEmail.get(DEMO_MEMBER.email)!;
		const parts = upcomingParts(library, member, music, assignments.assignments);

		expect(parts.length).toBeGreaterThan(0);
		expect(new Set(parts.map((part) => part.id)).size).toBe(parts.length);
		const next = pickConcerts(library.concerts, library.today, null, member).shown.filter((concert) => programFor(concert, member).length);
		const pieces = new Set(next.slice(0, 2).flatMap((concert) => programFor(concert, member).map((item) => item.pieceId)));
		for (const part of parts) {
			expect(pieces.has(part.pieceId)).toBe(true);
			const detail = library.piecesById.get(part.pieceId)!.detail!;
			expect(detail.parts.find((p) => p.id === part.id)?.mimeType).toBe('application/pdf');
		}
		// A third concert's pieces only where they're played in the first two as well.
		const later = new Set(next.slice(2).flatMap((concert) => programFor(concert, member).map((item) => item.pieceId)));
		for (const id of later) if (!pieces.has(id)) expect(parts.some((part) => part.pieceId === id)).toBe(false);
	});

	it('keeps the part that stands in where the member’s own is missing (#548)', async () => {
		const [library, access, music, assignments, catalog] = await Promise.all([getLibrary(), getAccessList(), getMusicConfig(), getPartAssignments(), getCatalog()]);
		const member = access!.membersByEmail.get(DEMO_MEMBER.email)!;
		const oboist = { ...member, instrument: 'Oboe' };
		const standIn = upcomingParts(library, oboist, music, assignments.assignments).find((part) => part.pieceId === 'demo-007')!;
		expect(standIn.label).toBe('Klarinette II');
		// It counts as theirs in the viewer, for practice time; not for someone it doesn't stand in for.
		if (!catalog.ok) throw new Error('no catalog');
		expect(ownPart(catalog.catalog, 'Oboe', music, standIn.id)?.part.label).toBe('Klarinette II');
		expect(ownPart(catalog.catalog, 'Fagott', music, standIn.id)).toBeNull();
		expect(upcomingParts(library, member, music, assignments.assignments).some((part) => part.id === standIn.id)).toBe(false);
	});

	it('keeps nothing for a member without an instrument', async () => {
		const [library, access, music, assignments] = await Promise.all([getLibrary(), getAccessList(), getMusicConfig(), getPartAssignments()]);
		const member = { ...access!.membersByEmail.get(DEMO_MEMBER.email)!, instrument: '' };
		expect(upcomingParts(library, member, music, assignments.assignments)).toEqual([]);
	});
});

describe('the part given with the answer to a date', () => {
	const signups = signupsOf([
		{ eventId: 'probe', email: 'Anna@example.org', instrument: '' },
		{ eventId: 'konzert', email: 'anna@example.org', instrument: 'Geige II' },
		{ eventId: 'konzert', email: 'ben@example.org', instrument: 'quatsch' }
	]);

	it('is the first date’s with one: a rehearsal without falls back to its concert', () => {
		expect(saidAt(signups, 'anna@example.org', ['probe', 'konzert'])).toEqual([{ instrument: 'Geige', numbers: [2] }]);
		expect(saidAt(signups, 'anna@example.org', ['probe'])).toEqual([]);
	});

	it('is nothing without sign-ups, an address, or a part the app can read', () => {
		expect(saidAt(null, 'anna@example.org', ['konzert'])).toEqual([]);
		expect(saidAt(signups, undefined, ['konzert'])).toEqual([]);
		expect(saidAt(signups, 'ben@example.org', ['konzert'])).toEqual([]);
	});

	it('keeps only that part offline for a member with several', async () => {
		const [library, access, music, assignments] = await Promise.all([getLibrary(), getAccessList(), getMusicConfig(), getPartAssignments()]);
		const member = { ...access!.membersByEmail.get(DEMO_MEMBER.email)!, instrument: 'Geige I & II' };
		const [next] = pickConcerts(library.concerts, library.today, null, member).shown.filter((concert) => programFor(concert, member).length);
		const pieces = new Set(programFor(next, member).map((item) => item.pieceId));
		const ofNext = (parts: { label: string; pieceId: string }[]) => parts.filter((part) => pieces.has(part.pieceId)).map((part) => part.label);

		const both = ofNext(upcomingParts(library, member, music, assignments.assignments, 1));
		const second = ofNext(
			upcomingParts(library, member, music, assignments.assignments, 1, signupsOf([{ eventId: next.id, email: member.email, instrument: 'Geige II' }]))
		);
		// Both violin parts without an answer, only the second with "Geige II".
		expect(both).toContain('Geige I');
		expect(both).toContain('Geige II');
		expect(second).toContain('Geige II');
		expect(second).not.toContain('Geige I');
	});
});

describe('the last rehearsal’s note in the concert mode (#251)', () => {
	it('comes with the concert it was rehearsed for, and no other', async () => {
		const [library, access, { byEvent }] = await Promise.all([getLibrary(), getAccessList(), getRehearsalNotes()]);
		if (!library.schedule.ok) throw new Error('no calendar');
		const member = access!.membersByEmail.get(DEMO_MEMBER.email)!;
		const rehearsal = library.schedule.byId.get('demo-probe-2')!;
		const note = byEvent.get('demo-probe-2')!;
		expect(lastNoteFor(library, rehearsal.concertId, byEvent, member)).toEqual({ date: rehearsal.date.long, practise: note.practise, next: note.next });
		expect(lastNoteFor(library, 'another-concert', byEvent, member)).toBeNull();
		expect(lastNoteFor(library, undefined, byEvent, member)).toBeNull();
		// What was rehearsed alone doesn't help anyone on stage.
		expect(lastNoteFor(library, rehearsal.concertId, new Map([[note.eventId, { ...note, practise: '', next: '' }]]), member)).toBeNull();
	});
});

describe('lastConcert', () => {
	const one = (id: string, date: string | null, orchestra: string, pieces = 1) =>
		({ id, date: date ? { text: date } : null, dateKey: date ?? '', orchestra, orchestras: [orchestra], program: Array(pieces).fill({ title: 'Egmont' }) }) as unknown as Parameters<typeof lastConcert>[0][number];
	const member = { email: 'a@x.org', orchestras: ['A'] } as unknown as Parameters<typeof lastConcert>[2];

	it('is the newest past one of the member’s orchestras with a programme', () => {
		const concerts = [one('ahead', '2027-05-01', 'A'), one('other', '2026-12-21', 'B'), one('empty', '2026-12-18', 'A', 0), one('right', '2026-11-15', 'A'), one('older', '2026-05-01', 'A')];
		expect(lastConcert(concerts, '2026-12-24', member)?.id).toBe('right');
		expect(lastConcert(concerts, '2026-12-24', undefined)?.id).toBe('other');
	});

	it('is none without a dated past concert', () => {
		expect(lastConcert([one('ahead', '2027-05-01', 'A'), one('undated', null, 'A')], '2026-12-24', member)).toBeUndefined();
	});
});

describe('between two seasons', () => {
	const locals = { auth: 'on', access: { user: { email: DEMO_MEMBER.email, name: '' }, member: true, rights: new Set() } } as unknown as App.Locals;
	const view = (query = '') => myPartsView(locals, new URL(`http://app/meine-noten${query}`), undefined);
	afterEach(() => void vi.useRealTimers());

	it('is not there while a concert ahead has a programme', async () => {
		const { last, concerts, focus } = await view();
		expect(last).toBeNull();
		expect(concerts.some((concert) => concert.id === focus)).toBe(true);
	});

	it('keeps the member’s last concert with its parts once everything is over', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 400 * 86_400_000 });
		const library = await getLibrary();
		const member = (await getAccessList())!.membersByEmail.get(DEMO_MEMBER.email)!;
		expect(pickConcerts(library.concerts, library.today, null, member).shown).toEqual([]);

		const { last, concerts, focus } = await view();
		expect(concerts).toHaveLength(1);
		expect(focus).toBe(last);
		expect(last).toBe(lastConcert(library.concerts, library.today, member)!.id);
		expect(concerts[0].pieces.some((piece) => piece.matches.some((match) => match.own.length))).toBe(true);
	});

	it('opens on the last concert while those ahead are in the calendar without a programme', async () => {
		const library = await getLibrary();
		const programmes = library.concerts.map((concert) => [concert, concert.program] as const);
		try {
			for (const concert of library.concerts) if (!isPastConcert(concert, library.today)) concert.program = [];
			const member = (await getAccessList())!.membersByEmail.get(DEMO_MEMBER.email)!;
			const ahead = pickConcerts(library.concerts, library.today, null, member).shown.map((concert) => concert.id);
			expect(ahead.length).toBeGreaterThan(0);
			const { last, concerts, focus } = await view('?probe=none');
			expect(last).not.toBeNull();
			expect(focus).toBe(last);
			expect(concerts.map((concert) => concert.id)).toEqual([last, ...ahead]);
			// Asked for by its address, a coming one still opens.
			expect((await view(`?probe=none&konzert=${encodeURIComponent(ahead[0])}`)).focus).toBe(ahead[0]);
		} finally {
			for (const [concert, program] of programmes) concert.program = program;
		}
	});

	it('keeps its parts on the device too', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 400 * 86_400_000 });
		const [library, access, music, assignments] = await Promise.all([getLibrary(), getAccessList(), getMusicConfig(), getPartAssignments()]);
		const member = access!.membersByEmail.get(DEMO_MEMBER.email)!;
		const pieces = new Set(programFor(lastConcert(library.concerts, library.today, member), member).map((item) => item.pieceId));
		const parts = upcomingParts(library, member, music, assignments.assignments);
		expect(parts.length).toBeGreaterThan(0);
		expect(parts.every((part) => pieces.has(part.pieceId))).toBe(true);
	});

	it('leaves a past concert asked for in the address alone', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 400 * 86_400_000 });
		const { last } = await view();
		const asked = await view(`?konzert=${encodeURIComponent(last!)}`);
		expect(asked.last).toBeNull();
		expect(asked.concerts.map((concert) => concert.id)).toEqual([last]);
	});
});

describe('from piece to piece in the practice viewer', () => {
	const load = async (instrument?: string) => {
		const [library, access, music, assignments] = await Promise.all([getLibrary(), getAccessList(), getMusicConfig(), getPartAssignments()]);
		const member = { ...access!.membersByEmail.get(DEMO_MEMBER.email)!, ...(instrument ? { instrument } : {}) };
		const parts = upcomingParts(library, member, music, assignments.assignments, 1);
		return { parts, around: (id: string) => neighbourParts(id, library, member, music, assignments.assignments) };
	};

	it('goes through the programme in order, there and back', async () => {
		const { parts, around } = await load();
		expect(parts.length).toBeGreaterThan(2);
		expect(around(parts[0].id).previous).toBeNull();
		expect(around(parts[0].id).next).toEqual({ id: parts[1].id, label: parts[1].label, piece: parts[1].piece });
		expect(around(parts[1].id).previous?.id).toBe(parts[0].id);
		expect(around(parts.at(-1)!.id).next).toBeNull();
	});

	it('stays in the same part for a member with several', async () => {
		const { parts, around } = await load('Geige I & II');
		const second = parts.filter((part) => part.label === 'Geige II');
		expect(second.length).toBeGreaterThan(1);
		const next = around(second[0].id).next!;
		expect(next.piece).not.toBe(second[0].piece);
		if (parts.some((part) => part.piece === next.piece && part.label === 'Geige II')) expect(next.label).toBe('Geige II');
	});

	it('has none for a part that is on no programme', async () => {
		const { around } = await load();
		expect(around('not-there')).toEqual({ previous: null, next: null });
	});
});
