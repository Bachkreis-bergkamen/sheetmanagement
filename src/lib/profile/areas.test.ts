import { describe, expect, it } from 'vitest';
import { AREAS, areasOf, movedTo } from './areas.ts';

describe('areasOf', () => {
	it('shows duties and lent instruments only while there are any', () => {
		const data = { member: {}, duties: [], lent: [], photos: {}, push: null, mail: {}, feed: null };
		expect(areasOf(data)).toEqual(['angaben', 'fotos', 'hinweise', 'ansicht', 'daten', 'anmeldung']);
		expect(areasOf({ ...data, duties: [1], lent: [1] })).toEqual([...AREAS]);
	});

	it('keeps to the look and the data for someone without an entry', () => {
		expect(areasOf({ member: null })).toEqual(['ansicht', 'daten']);
	});
});

describe('movedTo', () => {
	it('finds what the links in earlier mails point at', () => {
		expect(movedTo('#email')).toBe('/profil/hinweise#email');
		expect(movedTo('#leihinstrumente')).toBe('/profil/leihinstrumente');
		expect(movedTo('#probenzeit')).toBe('/ueben/zeit');
	});

	it('leaves everything else on the profile', () => {
		for (const hash of ['', '#', '#konten', '#constructor']) expect(movedTo(hash)).toBeUndefined();
	});
});
