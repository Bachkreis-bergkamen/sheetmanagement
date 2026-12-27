import { describe, expect, it } from 'vitest';
import { rankRecordings, recordingQuery, type Video } from './recording-match.ts';

const video = (title: string, more: Partial<Video> = {}): Video => ({ id: title, title, channel: 'Kanal', seconds: 240, ...more });
const best = (piece: Parameters<typeof rankRecordings>[0], ...videos: Video[]) => rankRecordings(piece, videos)[0];

describe('recordings for a piece', () => {
	it('searches for the arrangement the archive has', () => {
		expect(recordingQuery({ title: 'Dancing Queen', composer: 'ABBA', arranger: 'Daryl McKenzie' })).toBe('Dancing Queen ABBA Daryl McKenzie');
		expect(recordingQuery({ title: 'My Fair Lady', composer: 'Frederick Loewe, Alan J. Lerner' })).toBe('My Fair Lady Frederick Loewe');
		expect(recordingQuery({ title: 'Irish Suite' })).toBe('Irish Suite orchestra');
		expect(recordingQuery({ title: 'Dance and Sing', composer: '-' })).toBe('Dance and Sing orchestra');
	});

	it('fit when title and composer are named, whatever the language of the form', () => {
		expect(best({ title: 'Egmont-Ouvertüre', composer: 'Ludwig van Beethoven' }, video('Beethoven: Egmont Overture'))).toMatchObject({ fits: true, lengthFits: true });
		expect(best({ title: 'Romeo und Julia', composer: 'Tschaikowsky' }, video('Tchaikovsky - Romeo und Julia'))).toMatchObject({ fits: true });
		expect(best({ title: 'Viva la Vida', composer: 'Coldplay' }, video('Viva La Vida (Official Video)', { channel: 'Coldplay' }))).toMatchObject({ fits: true });
	});

	it.each([
		['another number', { title: 'Ungarischer Tanz Nr. 5', composer: 'Johannes Brahms' }, 'Brahms: Ungarischer Tanz Nr. 6'],
		['somebody else’s', { title: 'Elegie', composer: 'Gabriel Fauré' }, 'Massenet: Elegie'],
		['a lesson', { title: 'Kanon', composer: 'Johann Pachelbel' }, 'Pachelbel Canon Piano Tutorial'],
		['a title that could be any', { title: 'Choral', composer: 'Bach' }, 'Bach: Choral'],
		['a compilation', { title: 'Transformers', composer: 'S.Jablonsky' }, 'TRANSFORMERS | Compilation MIX | Steve Jablonsky'],
		['any number from the film', { title: 'Transformers', composer: 'S.Jablonsky' }, 'Steve Jablonsky - Arrival to Earth (Transformers OST)'],
		['no known composer', { title: 'Sword Dance' }, 'Sword Dance']
	])('are only offered, not chosen: %s', (_, piece, title) => {
		expect(best(piece, video(title))).toMatchObject({ fits: false });
	});

	it('put the arranger’s version first, and trust only its length', () => {
		const piece = { title: 'Dancing Queen', composer: 'ABBA', arranger: 'Daryl McKenzie' };
		const original = video('ABBA - Dancing Queen');
		expect(best(piece, original)).toMatchObject({ fits: true, lengthFits: false });
		expect(best(piece, original, video('Dancing Queen, arr. Daryl McKenzie'))).toMatchObject({ title: 'Dancing Queen, arr. Daryl McKenzie', lengthFits: true });
	});

	it('leave out what names neither the piece nor its people', () => {
		expect(rankRecordings({ title: 'Zumba Zumba' }, [video('Burning Love | Senior Fitness | Zumba Gold')])).toEqual([]);
		expect(rankRecordings({ title: 'Viva la Vida', composer: 'Coldplay' }, [video('North West Harpist For Weddings'), video('Viva La Vida (live)')])).toHaveLength(1);
	});

	it('know a composer written with a bare initial', () => {
		expect(best({ title: 'Transformers', composer: 'S.Jablonsky' }, video('Steve Jablonsky: Transformers'))).toMatchObject({ fits: true });
	});

	it('leave out what is too short or too long, and show three at most', () => {
		const piece = { title: 'Air', composer: 'Bach' };
		expect(rankRecordings(piece, [video('Air', { seconds: 20 }), video('Air 10 hours', { seconds: 36_000 })])).toEqual([]);
		expect(rankRecordings(piece, ['1', '2', '3', '4'].map((n) => video(`Bach Air ${n}`)))).toHaveLength(3);
	});
});
