import { splitsEnabled, splitsPage } from '#lib/server/part-splits.ts';
import type { PageServerLoad } from './$types';

/** Files holding several percussion parts, with an assistant's proposals to confirm. */
export const load: PageServerLoad = async () => ({ enabled: splitsEnabled(), ...(await splitsPage()) });
