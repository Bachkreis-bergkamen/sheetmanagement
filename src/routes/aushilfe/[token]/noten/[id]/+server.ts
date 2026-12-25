import { error } from '@sveltejs/kit';
import * as t from '#lib/i18n/texts.ts';
import { partFile } from '#lib/server/part-file.ts';
import { standInHasPart } from '#lib/server/stand-ins.ts';
import type { RequestHandler } from './$types';

/** One of a stand-in's own parts (#620), as long as their link works. */
export const GET: RequestHandler = async ({ params }) => {
	if (!(await standInHasPart(params.token, params.id))) error(404, t.standIns.ended);
	return partFile(params.id);
};
