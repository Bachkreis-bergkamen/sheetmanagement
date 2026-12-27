import { describe, expect, it } from 'vitest';
import { creditFrom, mayShow, portraitFacts, portraitFrom, portraitPageUrl } from './portraits.ts';

describe('portraitPageUrl', () => {
	it('links the file on Commons', () => {
		expect(portraitPageUrl('Joseph Karl Stieler\'s Beethoven mit dem Manuskript.jpg')).toBe(
			'https://commons.wikimedia.org/wiki/File:Joseph_Karl_Stieler\'s_Beethoven_mit_dem_Manuskript.jpg'
		);
	});
});

describe('portraitFacts (#318)', () => {
	it('reads the small query instead of the whole entity', () => {
		const facts = portraitFacts({
			image: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/Beethoven.jpg' },
			died: { value: '1827' },
			labels: { value: 'mul:Ludwig van Beethoven|en:Beethoven' }
		});
		expect(facts).toEqual({ file: 'Beethoven.jpg', died: 1827, labels: { mul: 'Ludwig van Beethoven', en: 'Beethoven' } });
		expect(portraitFrom(facts, 'Beethoven')).toEqual({ name: 'Ludwig van Beethoven', file: 'Beethoven.jpg' });
		expect(portraitFrom(portraitFacts({ image: { value: 'x/John.jpg' }, died: { value: '1960' }, labels: { value: 'de:John Barry' } }), 'Barry')).toBeNull();
		expect(portraitFrom(portraitFacts(undefined), 'Bach')).toBeNull();
	});
});

describe('portraits of later composers and singers', () => {
	it('takes them only under their full name', () => {
		const richard = { file: 'Richard.jpg', died: 1949, labels: { de: 'Richard Strauss' } };
		expect(portraitFrom(richard, 'Strauss')).toBeNull();
		expect(portraitFrom(richard, 'Richard Strauss')).toEqual({ name: 'Richard Strauss', file: 'Richard.jpg', modern: true });
	});

	it('reads author and licence from the page on Commons', () => {
		expect(creditFrom({ Artist: { value: '<a href="//x">Jane &amp; Joe</a>\n' }, LicenseShortName: { value: 'CC BY-SA 4.0' } })).toEqual({
			author: 'Jane & Joe',
			licence: 'CC BY-SA 4.0'
		});
		expect(creditFrom(undefined)).toEqual({ author: undefined, licence: undefined });
	});

	it('shows only what is free, with its author where the licence asks for one', () => {
		expect(mayShow({ author: 'Jane', licence: 'CC BY-SA 4.0' })).toBe(true);
		expect(mayShow({ licence: 'Public domain' })).toBe(true);
		expect(mayShow({ licence: 'CC BY 2.0' })).toBe(false);
		expect(mayShow({ author: 'Jane', licence: 'Fair use' })).toBe(false);
		expect(mayShow({ author: 'Jane', licence: 'CC BY-NC 2.0' })).toBe(false);
		expect(mayShow({ author: 'Jane' })).toBe(false);
	});
});
