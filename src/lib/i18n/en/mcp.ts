import type { Texts } from '../types.ts';

/** AI assistants over MCP (docs/wiki/MCP.md): the consent, the list on /profil, the export. */
export const mcp: Texts['mcp'] = {
	consent: {
		title: 'Connect an app',
		lead: (app) => `${app} would like to use the sheet music app with your account.`,
		address: 'Afterwards you go back to',
		addressHint: 'If you don’t know this address, cancel here. Any app can give itself any name, but not this address.',
		as: (who) => `Signed in as ${who}`,
		canTitle: 'The app may',
		read: 'Read the pieces, concerts and dates you can see yourself',
		write: 'Accept or decline dates and log practice time in your name',
		writeHint: 'Without this tick the app can only read.',
		never: 'Never more than you may do yourself. What the app reads goes to its provider.',
		allow: 'Allow',
		deny: 'Cancel',
		badClient: 'This app is unknown. Please connect it again from the app.',
		badRedirect: 'This app’s return address doesn’t match. Please connect it again from the app.',
		failed: 'That didn’t work just now. Please try again.'
	},
	profile: {
		title: 'Connected apps',
		lead: 'AI assistants such as Claude that you connected to your account. They act only in your name and never with more rights than you have.',
		none: 'No app connected yet.',
		howTo: 'To connect one, add this address as an MCP server in the app:',
		copy: 'Copy address',
		copied: 'Copied',
		since: (day) => `connected ${day}`,
		used: (day) => `last used ${day}`,
		read: 'read',
		readWrite: 'read and answer',
		revoke: 'Disconnect',
		confirmRevoke: (app) => `Disconnect ${app}? The app can no longer reach your account until you connect it again.`,
		revoked: 'Disconnected.',
		failed: 'That didn’t work just now. Please try again.'
	},
	export: {
		title: 'Connected apps',
		app: 'App',
		address: 'Address',
		scope: 'Rights',
		since: 'Connected since',
		used: 'Last used',
		token: 'Key',
		tokenStored: 'stored as a checksum only'
	}
};
