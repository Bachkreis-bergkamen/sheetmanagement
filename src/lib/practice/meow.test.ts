import { expect, it } from 'vitest';
import { practiceCat } from '#lib/i18n/de/practiceCat.ts';
import { MEOWS, meowAt } from './meow.ts';

it('has a line for every sound and purrs only after a few taps', () => {
	expect(MEOWS.map(({ line }) => practiceCat.says[line])).not.toContain(undefined);
	expect(MEOWS.map((_, taps) => !!meowAt(taps).purr)).toEqual([false, false, false, true]);
	expect(meowAt(MEOWS.length)).toBe(MEOWS[0]);
});
