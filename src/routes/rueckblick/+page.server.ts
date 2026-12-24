import { myYearView } from '#lib/server/my-year.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => myYearView(locals, url.searchParams.get('jahr'));
