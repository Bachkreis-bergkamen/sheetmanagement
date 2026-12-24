import { describe, expect, it } from 'vitest';
import * as t from '#lib/i18n/texts.ts';
import { basicsCount, cardLimit, howTo, placeCard, readOutcome, shouldOffer, tourSteps } from './tour.ts';

describe('tourSteps', () => {
	it('keeps the short start to the four places, pauses, then offers setting up', () => {
		const steps = tourSteps({ account: true, mode: 'short' });
		expect(steps.map((step) => step.key)).toEqual(['home', 'parts', 'calendar', 'more', 'setupOffer', 'instruments', 'view', 'notifications', 'install', 'done']);
		expect(basicsCount('short')).toBe(4);
	});

	it('begins the full guide with the text size and adds the archive', () => {
		const steps = tourSteps({ account: true, mode: 'full' });
		expect(basicsCount('full')).toBe(6);
		expect(steps.map((step) => step.key)).toEqual(['textSize', 'home', 'parts', 'calendar', 'pieces', 'more', 'setupOffer', 'instruments', 'view', 'notifications', 'install', 'done']);
		expect(steps.filter((step) => step.chapter === 'basics' && step.key !== 'setupOffer').map((step) => step.path)).toEqual(['/', '/', '/meine-noten', '/kalender', '/stuecke', undefined]);
		expect(steps.filter((step) => step.chapter === 'setup').every((step) => step.path === '/profil')).toBe(true);
		// The pause stays where the tour is.
		expect(steps.find((step) => step.key === 'setupOffer')?.path).toBeUndefined();
	});

	it('leaves out setting up without an account', () => {
		const steps = tourSteps({ account: false, mode: 'short' });
		expect(steps.map((step) => step.key)).toEqual(['home', 'parts', 'calendar', 'more', 'doneOpen']);
		expect(steps.some((step) => step.path === '/profil')).toBe(false);
	});

	it('has a title and a text for every step', () => {
		for (const step of [...tourSteps({ account: true, mode: 'full' }), ...tourSteps({ account: false, mode: 'full' })]) {
			const texts = step.key === 'setupOffer' ? t.tour.setupOffer : t.tour.steps[step.key];
			expect(texts.title).toBeTruthy();
			expect(texts.body).toBeTruthy();
		}
	});

	it('says where to tap on every step that points at something, except the last', () => {
		const steps = tourSteps({ account: true, mode: 'full' });
		expect(steps.filter((step) => step.target && !howTo(step.key).length).map((step) => step.key)).toEqual(['done']);
		expect(howTo('textSize')).toEqual([]);
	});

	it('quotes the app’s own words, so nobody looks for a button that isn’t there', () => {
		const said = Object.values(t.tour.how).flat().join(' ');
		for (const word of [...Object.values(t.signups.answers), t.pwa.save, t.myParts.change, t.signups.status.open, t.nav.home, t.nav.more, t.profile.save]) {
			expect(said).toContain(`„${word}“`);
		}
	});
});

describe('readOutcome and shouldOffer', () => {
	it('knows only "done" and "skipped"', () => {
		expect(readOutcome('done')).toBe('done');
		expect(readOutcome('skipped')).toBe('skipped');
		expect(readOutcome('')).toBeNull();
		expect(readOutcome(null)).toBeNull();
		expect(readOutcome('yes')).toBeNull();
	});

	it('asks the browser only when the server can’t tell', () => {
		expect(shouldOffer('offer', 'done')).toBe(true);
		expect(shouldOffer('seen', null)).toBe(false);
		expect(shouldOffer('local', null)).toBe(true);
		expect(shouldOffer('local', 'skipped')).toBe(false);
		expect(shouldOffer('local', 'something else')).toBe(true);
	});
});

describe('cardLimit', () => {
	const view = { top: 60, bottom: 780 };

	it('leaves room for the target, unless the card would get too low to read', () => {
		expect(cardLimit(null, view)).toBe(688);
		expect(cardLimit({ left: 0, top: 100, width: 300, height: 200 }, view)).toBe(472);
		expect(cardLimit({ left: 0, top: 100, width: 300, height: 600 }, view)).toBe(688);
	});

	it('takes the whole space for a target in the header or the tab bar', () => {
		expect(cardLimit({ left: 0, top: 6, width: 90, height: 48 }, view)).toBe(688);
		expect(cardLimit({ left: 0, top: 776, width: 90, height: 64 }, view)).toBe(688);
	});
});

describe('placeCard', () => {
	const card = { width: 320, height: 200 };
	const view = { width: 1200, top: 60, bottom: 800 };

	it('goes below a link in the header, centred on it', () => {
		const place = placeCard({ left: 500, top: 12, width: 100, height: 36 }, card, view);
		// Not right under the header's edge: a little space below it.
		expect(place).toEqual({ left: 390, top: 76, side: 'below' });
	});

	it('goes above a tab in the tab bar and stays on the screen', () => {
		const phone = { width: 390, top: 60, bottom: 780 };
		const place = placeCard({ left: 330, top: 784, width: 60, height: 60 }, { width: 358, height: 200 }, phone);
		expect(place.side).toBe('above');
		// Above the tab bar, not only above the tab.
		expect(place.top).toBe(780 - 16 - 200);
		expect(place.left).toBe(16);
	});

	it('sits at the bottom over a target taller than the screen', () => {
		const place = placeCard({ left: 100, top: 100, width: 600, height: 1400 }, card, view);
		expect(place).toEqual({ left: 240, top: 800 - 200 - 16, side: 'over' });
	});

	it('sits at the bottom in the middle without a target', () => {
		expect(placeCard(null, card, view)).toEqual({ left: 440, top: 584, side: 'none' });
	});
});
