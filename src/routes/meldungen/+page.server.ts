import { changeStatus, confirmMissing, dismissFinding, markFile, sendFindingToScan, sendReportToScan, useSuggestion } from '#lib/server/reports-page/actions.ts';
import { acceptOffer, declineOffer } from '#lib/server/offers.ts';
import { reportsView } from '#lib/server/reports-page/view.ts';
import type { Actions, PageServerLoad } from './$types';

/** Meldungen, for those with "stuecke.bearbeiten" (pages.ts); the logic is in #lib/server/reports-page. */
export const load: PageServerLoad = ({ locals, url }) => reportsView(locals, url);

export const actions: Actions = {
	/** Rescanned or otherwise sorted: done, and the member who reported it hears of it. */
	close: ({ locals, request }) => changeStatus(locals, request, 'done'),
	/** No problem after all: off the piece, without telling anyone. */
	dismiss: ({ locals, request }) => changeStatus(locals, request, 'dismissed'),
	/** Back to "Neu", e.g. from the scan list or from done. */
	reopen: ({ locals, request }) => changeStatus(locals, request, 'open'),
	toScan: ({ locals, request }) => sendReportToScan(locals, request),
	foundToScan: ({ locals, request }) => sendFindingToScan(locals, request),
	dismissFound: ({ request }) => dismissFinding(request),
	confirmMissing: ({ request }) => confirmMissing(request),
	useSuggestion: ({ request }) => useSuggestion(request),
	mark: ({ request }) => markFile(request),
	/** A part a member uploaded: into the archive, or not. */
	acceptOffer: ({ locals, request, url }) => acceptOffer(locals, request, url.origin),
	declineOffer: ({ locals, request }) => declineOffer(locals, request)
};
