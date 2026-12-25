import { normalizeEmail } from '#lib/access/access.ts';
import { getStore } from '#lib/server/db/index.ts';
import { getAccessList } from '#lib/server/repertoire.ts';

/**
 * Signs a member out on every device (#637), e.g. after losing a phone: every session so far ends,
 * under any of their addresses, connected apps lose their access, and no device gets
 * notifications any more. `keep`: the push address of the device in hand, which stays on.
 */
export async function signOutEverywhere(address: string, keep?: string): Promise<void> {
	const email = normalizeEmail(address);
	const aliases = (await getAccessList())?.membersByEmail.get(email)?.aliases ?? [];
	const store = getStore();
	// The sessions first: should the rest fail, the lost device is out all the same.
	await store.endSessions([email, ...aliases], Math.floor(Date.now() / 1000));
	const devices = await store.pushOf(email);
	await Promise.all([store.deleteGrantsOf(email), ...devices.filter(({ endpoint }) => endpoint !== keep).map(({ endpoint }) => store.deletePush(endpoint))]);
}
