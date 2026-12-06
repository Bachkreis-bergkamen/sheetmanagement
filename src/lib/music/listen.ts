import { youtubeId } from '#lib/links.ts';
import type { Part } from './types.ts';

/** One audio file of the piece, played in the app. */
export interface AudioFile {
	src: string;
	label: string;
	type: string;
}

/**
 * A piece's Hörbeispiel: the link in "Hörbeispiel" (a YouTube video plays in the app) and
 * every audio file in its Drive folder, played in the app too. An mp3 in the folder is the
 * Hörbeispiel even with the column empty.
 */
export interface Listening {
	url?: string;
	youtube?: string | null;
	audio: AudioFile[];
}

/** The path that streams an audio file of the archive to members. */
export const audioUrl = (id: string) => `/api/hoerbeispiel/${encodeURIComponent(id)}`;

/** The audio files of a piece's folder, in the archive's order; never one that's only expected. */
export const audioParts = <P extends Pick<Part, 'kind' | 'status'>>(parts: readonly P[]): P[] => parts.filter((part) => part.kind === 'audio' && part.status !== 'missing');

/** What there is to listen to; null when there's nothing. */
export function listeningOf(link: string | undefined, parts: readonly Pick<Part, 'id' | 'kind' | 'status' | 'label' | 'mimeType'>[]): Listening | null {
	const audio = audioParts(parts).map((part) => ({
		src: audioUrl(part.id),
		label: part.label,
		type: part.mimeType
	}));
	if (!link && !audio.length) return null;
	return {
		...(link ? { url: link, youtube: youtubeId(link) ?? null } : {}),
		audio
	};
}
