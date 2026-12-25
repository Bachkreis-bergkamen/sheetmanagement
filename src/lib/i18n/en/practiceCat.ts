import type { Texts } from '../types.ts';

/** The cat at the practice tree: awake once the member has practised today. */
export const practiceCat: Texts['practiceCat'] = {
	awake: 'The orchestra cat is awake: stroke it',
	asleep: 'The orchestra cat is asleep: tap it',
	/** One after the other as it's tapped; the last one is a purr. */
	says: ['Meow!', 'Mrrp?', 'Meeeooow!', 'Prrrrrr …'],
	sleepy: 'Zzz … Wake me with music!'
};
