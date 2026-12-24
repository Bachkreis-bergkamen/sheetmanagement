import type { Texts } from '../types.ts';

export const legalPage: Texts['legalPage'] = {
	contactHeading: 'Responsible',
	contactMissing: (settings: string) => `Contact details are still missing (${settings}).`,
	email: 'Email',
	links: {
		privacy: 'Privacy',
		terms: 'Terms of use'
	}
};
