import { config } from '#lib/config/index.ts';
import { playableInstruments } from '#lib/music/my-parts.ts';
import { applyChange, readEdits, type SeatingChange, type SeatingEdits } from '#lib/signups/seating.ts';
import { readState, writeState } from './app-state.ts';

/** What the planners changed by hand on a concert's Bestuhlungsplan: kept per date in the app's store, not in the sheet. */
const keyOf = (id: string) => `bestuhlung:${id}`;

/** Who plays on stage: no score, no reductions. */
export const onStage = () => playableInstruments(config).filter((name) => config.instruments.find((instrument) => instrument.name === name)?.family !== 'partitur');

export const editsOf = (id: string): Promise<SeatingEdits> => readState(keyOf(id), (value) => readEdits(value, new Set(onStage())));

/** Reads what's kept, makes the one change and keeps the result: a change made meanwhile by someone else stays. False when it couldn't be made. */
export async function changeEdits(id: string, change: SeatingChange): Promise<boolean> {
	const next = applyChange(await editsOf(id), change);
	if (next) await writeState(keyOf(id), next);
	return !!next;
}
