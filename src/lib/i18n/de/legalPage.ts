/**
 * The labels around the legal texts, and the footer's links to them. Apart from the texts
 * themselves (legal.de.ts), which only the server reads: the footer is on every page, and
 * would bring all of them along.
 */
export const legalPage = {
	contactHeading: 'Verantwortlich',
	contactMissing: (settings: string) => `Kontaktangaben fehlen noch (${settings}).`,
	email: 'E-Mail',
	links: {
		privacy: 'Datenschutz',
		terms: 'Nutzungsbedingungen'
	}
} as const;
