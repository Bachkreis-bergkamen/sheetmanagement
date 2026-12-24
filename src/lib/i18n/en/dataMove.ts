import type { Texts } from '../types.ts';

/** The download, the restore from a backup and the weekly backup of the data in D1 (#186). */
export const dataMove: Texts['dataMove'] = {
	noD1: 'Without a D1 database a restore would be lost on the next start. Add the DB binding in cloudflare.config.ts, see the README.',
	download: 'Download everything (JSON)',
	restoreTitle: 'Restore from a backup',
	restoreLead: 'A file from “Download everything” or a backup from Drive. Replaces everything the file holds. The suggestion box, passwords, practice times and the lists people filled in for trips are not in it and stay as they are.',
	restoreFile: 'Backup (JSON)',
	restoreButton: 'Restore',
	restoreConfirm: 'Replace the app’s data with this backup? Changes made since are lost.',
	restoreNoFile: 'Please choose a backup file.',
	restoreTooLarge: 'The file is too large for a backup of this app.',
	restoreNotBackup: 'This is not a backup of this app.',
	restored: (rows: number, tabs: number, skipped: number) =>
		`Restored: ${rows} rows from ${tabs} tables${skipped ? `; ${skipped} ${skipped === 1 ? 'row did not fit and is missing' : 'rows did not fit and are missing'}` : ''}.`,
	failed: (message: string) => `That didn't work: ${message}`,
	backup: 'Backup: D1 can be restored to any point in the last 30 days (Time Travel), and with DRIVE_BACKUP_FOLDER_ID a file with the data goes to Drive every week (the last 8 are kept), a copy outside Cloudflare.',
	backupOff: 'DRIVE_BACKUP_FOLDER_ID is not set; no backup to Drive.',
	backupNoAccount: 'No Drive account to write with: connect the Drive account on Status, or DRIVE_WRITE for a shared drive.',
	backedUp: (name: string, rows: number, trashed: number) =>
		`Backed up ${name} with ${rows} rows to Drive${trashed ? `; ${trashed} old ${trashed === 1 ? 'backup' : 'backups'} moved to the bin` : ''}.`,
	/** Why the database refused a save (#186). */
	refused: {
		link: (tab: string, column: string, value: string) => `${tab}, ${column}: “${value}” doesn’t exist. Add it first, then enter it here.`,
		unique: (tab: string, column: string, value: string) => `${tab}, ${column}: ${value ? `“${value}”` : 'That'} exists already.`,
		required: (tab: string, column: string) => `${tab}: ${column} is missing.`,
		used: (tab: string) => `${tab}: This is still in use, e.g. in a programme. Remove it there first.`
	}
};
