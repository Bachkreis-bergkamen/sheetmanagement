import { setDrillUnlocks } from '#lib/server/admin/drill-unlocks.ts';
import { erase, erasePreview } from '#lib/server/admin/erase.ts';
import { addGroup, removeGroup } from '#lib/server/admin/instrument-groups.ts';
import { accessLink, endSessions, groupInvite, invite, revokeInvite } from '#lib/server/admin/links.ts';
import { addMember, approveRequests, declineRequests, editMember, removeMember } from '#lib/server/admin/members.ts';
import { adminOverview } from '#lib/server/admin/overview.ts';
import { addRoles, grant, removeRole, revoke, setRole } from '#lib/server/admin/roles.ts';
import type { Actions, PageServerLoad } from './$types';

/** Members, roles, rights and ways in; the logic is in src/lib/server/admin (#483). */
export const load: PageServerLoad = ({ locals, url }) => adminOverview(locals, url.origin);

const adminOf = (locals: App.Locals) => locals.access.user?.email ?? '';

export const actions: Actions = {
	approve: ({ request, url }) => approveRequests(request, url.origin),
	decline: ({ request }) => declineRequests(request),
	addMember: ({ request }) => addMember(request),
	editMember: ({ request, locals }) => editMember(request, !!locals.app),
	removeMember: ({ request }) => removeMember(request),
	erasePreview: ({ request }) => erasePreview(request),
	erase: ({ request }) => erase(request),
	grant: ({ request }) => grant(request),
	revoke: ({ request }) => revoke(request),
	setRole: ({ request }) => setRole(request),
	removeRole: ({ request }) => removeRole(request),
	addRoles: () => addRoles(),
	addGroup: ({ request }) => addGroup(request),
	removeGroup: ({ request }) => removeGroup(request),
	link: ({ request, url }) => accessLink(request, url.origin),
	everywhere: ({ request }) => endSessions(request),
	invite: ({ request, url, locals }) => invite(request, url.origin, adminOf(locals)),
	inviteGroup: ({ request, url, locals }) => groupInvite(request, url.origin, adminOf(locals)),
	inviteRevoke: ({ request }) => revokeInvite(request),
	drillUnlocks: ({ request, locals }) => setDrillUnlocks(request, adminOf(locals))
};
