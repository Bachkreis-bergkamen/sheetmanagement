import { fromScoreView } from '#lib/server/from-score.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => fromScoreView(params.id, url);
