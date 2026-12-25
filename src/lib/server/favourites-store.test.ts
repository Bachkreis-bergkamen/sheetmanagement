import { expect, it } from 'vitest';
import { GREETINGS_MAX } from '#lib/favourites/favourites.ts';
import { describeStore } from '#lib/testing/stores.ts';
import { MemoryFavouriteStore, SqlFavouriteStore } from './favourites-store.ts';

const note = (id: string, at = '2027-03-01') => ({ id, concertId: 'k', text: `Danke ${id}`, at });

describeStore('favourites', { sql: (db) => new SqlFavouriteStore(db), memory: () => new MemoryFavouriteStore() }, (make) => {
	it('counts votes by concert and piece', async () => {
		const store = make();
		for (const title of ['Egmont', 'Bolero', 'Egmont']) await store.vote('k', title);
		await store.vote('other', 'Egmont');
		expect(await store.votes('k')).toEqual(new Map([['Egmont', 2], ['Bolero', 1]]));
		expect(await store.votes('none')).toEqual(new Map());
	});

	it('keeps greetings back until they are let through', async () => {
		const store = make();
		await store.greet(note('b', '2027-03-02'));
		await store.greet(note('a'));
		await store.greet(note('c', '2027-03-03'));
		await store.show('k', 'a');
		await store.show('other', 'b');
		await store.removeGreeting('k', 'c');
		expect((await store.greetings('k')).map(({ id, shown }) => [id, shown])).toEqual([['a', true], ['b', false]]);
		expect(await store.waiting()).toEqual(new Map([['k', 1]]));
		await store.prune('2027-04-01');
		expect((await store.greetings('k')).map(({ id }) => id)).toEqual(['a']);
	});

	it('takes no more greetings than a concert may have', async () => {
		const store = make();
		for (let i = 0; i <= GREETINGS_MAX; i++) await store.greet(note(`n${i}`));
		expect(await store.greetings('k')).toHaveLength(GREETINGS_MAX);
	});
});
