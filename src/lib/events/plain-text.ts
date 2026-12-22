const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

/** Calendar descriptions may contain simple HTML; the page shows plain text. */
export function plainText(html: string | undefined): string | undefined {
	if (!html) return undefined;
	let text = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n');
	// Repeated, so nested leftovers like "<scr<b>ipt>" don't survive as a tag.
	for (let previous = ''; previous !== text; ) {
		previous = text;
		text = text.replace(/<[^<>]*>/g, '');
	}
	text = text
		// One pass, so "&amp;lt;" stays "&lt;" instead of becoming "<".
		.replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name: keyof typeof ENTITIES) => ENTITIES[name])
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	return text || undefined;
}
