import { normalizeEmail } from '#lib/access/access.ts';
import { albumHref, albumKey } from '#lib/album/album.ts';
import { isRecent, newestRecall, type RecallDate } from '#lib/album/recall.ts';
import { config } from '#lib/config/index.ts';
import { eventDay } from '#lib/repertoire/dates.ts';
import { wasThere } from '#lib/repertoire/my-year.ts';
import { onThisDay } from '#lib/repertoire/on-this-day.ts';
import type { Answer } from '#lib/signups/signups.ts';
import { albumLink, albumStore, albumViewer } from './album.ts';
import { features, isOn } from './env.ts';
import { isPastConcert, type Library } from './library.ts';
import { today } from './members.ts';
import { getAccessList, getAttendance } from './repertoire.ts';
import { tripStore } from './trips.ts';

/** What the start page remembers: "Wie war's?" after a concert or trip (#617), and "Heute vor 20 Jahren" (#619). */

/** The concerts of the last two weeks the member played in: ticked as present, or their own yes where no list was taken. */
async function recentConcerts(library: Pick<Library, 'schedule' | 'concertsById'>, answers: Record<string, Answer> | null, email: string, day: string): Promise<RecallDate[]> {
	if (!library.schedule.ok) return [];
	const recent = library.schedule.events.filter((event) => event.type === 'konzert' && event.past && isRecent(eventDay(event, config.timeZone), day));
	if (!recent.length) return [];
	const attendance = isOn('attendance') ? await getAttendance() : null;
	return recent
		.filter((event) => {
			const ticks = attendance?.byEvent.get(event.id);
			return wasThere(ticks?.get(email), !!ticks, answers?.[event.id] === 'yes');
		})
		.map((event) => ({ album: albumKey('termin', event.id), title: event.displayTitle, day: eventDay(event, config.timeZone) }));
}

/** The trips that ended in the last two weeks and the member was signed up for. */
async function recentTrips(email: string, day: string): Promise<RecallDate[]> {
	const store = features().trips ? tripStore() : null;
	if (!store) return [];
	const recent = (await store.list()).filter((trip) => isRecent(trip.lastDay, day));
	const going = await Promise.all(recent.map(async (trip) => (await store.participants(trip.id)).some((one) => one.email === email && one.status === 'angemeldet')));
	return recent.filter((_, i) => going[i]).map((trip) => ({ album: albumKey('fahrt', trip.id), title: trip.title, day: trip.lastDay }));
}

/** The concert or trip to ask the member about, with its album's newest photos; null when there is none. */
export async function albumRecall(library: Pick<Library, 'schedule' | 'concertsById'>, locals: App.Locals, answers: Record<string, Answer> | null) {
	const viewer = await albumViewer(locals);
	const store = viewer && (await albumStore());
	if (!viewer || !store) return null;
	try {
		// Lists are ticked under the member's main address.
		const email = (await getAccessList())?.membersByEmail.get(viewer.email)?.email ?? normalizeEmail(viewer.email);
		const day = today();
		const newest = newestRecall((await Promise.all([recentConcerts(library, answers, email, day), recentTrips(email, day)])).flat());
		if (!newest) return null;
		const photos = await store.photos({ album: newest.album, status: 'approved' });
		const latest = photos.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
		return { album: newest.album, title: newest.title, href: albumHref(newest.album), photos: latest.map(({ id, caption }) => ({ id, caption })) };
	} catch (cause) {
		console.error('Looking for a concert to ask photos of failed:', cause);
		return null;
	}
}

/** The past concert on today's date, with its photos when the member may see some; null on other days. */
export async function rememberedConcert(library: Pick<Library, 'concerts' | 'today'>, locals: App.Locals) {
	const found = onThisDay(library.concerts.filter((concert) => isPastConcert(concert, library.today)), library.today);
	if (!found) return null;
	const { id, title } = found.concert;
	const album = await albumLink(locals, 'termin', id, true);
	return { title, years: found.years, href: `/kalender/${encodeURIComponent(id)}`, photos: album?.photos ? { href: album.href, count: album.photos } : null };
}
