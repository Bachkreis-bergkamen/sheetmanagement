/** The download, the restore from a backup and the weekly backup of the data in D1 (#186). */
export const dataMove = {
	noD1: 'Ohne D1-Datenbank ginge eine Wiederherstellung beim nächsten Start verloren. Die DB-Bindung in cloudflare.config.ts anlegen, siehe README.',
	download: 'Alles herunterladen (JSON)',
	restoreTitle: 'Aus einer Sicherung wiederherstellen',
	restoreLead: 'Eine Datei von „Alles herunterladen“ oder eine Sicherung aus Drive. Ersetzt alles, was in der Datei steht. Kummerkasten, Passwörter, Übezeiten und die ausgefüllten Listen der Fahrten sind nicht darin und bleiben, wie sie sind.',
	restoreFile: 'Sicherung (JSON)',
	restoreButton: 'Wiederherstellen',
	restoreConfirm: 'Die Daten der App durch diese Sicherung ersetzen? Was seitdem geändert wurde, geht verloren.',
	restoreNoFile: 'Bitte eine Sicherungsdatei wählen.',
	restoreTooLarge: 'Die Datei ist zu groß für eine Sicherung dieser App.',
	restoreNotBackup: 'Das ist keine Sicherung dieser App.',
	restored: (rows: number, tabs: number, skipped: number) =>
		`Wiederhergestellt: ${rows} Zeilen aus ${tabs} Tabellen${skipped ? `; ${skipped} ${skipped === 1 ? 'Zeile passte nicht und fehlt' : 'Zeilen passten nicht und fehlen'}` : ''}.`,
	failed: (message: string) => `Hat nicht geklappt: ${message}`,
	backup: 'Sicherung: D1 kann 30 Tage zurückgesetzt werden (Time Travel), und mit DRIVE_BACKUP_FOLDER_ID liegt jede Woche eine Datei mit den Daten in Drive (die letzten 8), eine Kopie außerhalb von Cloudflare.',
	backupOff: 'DRIVE_BACKUP_FOLDER_ID ist nicht gesetzt; keine Sicherung in Drive.',
	backupNoAccount: 'Kein Drive-Konto zum Schreiben: auf Status das Drive-Konto verbinden, oder DRIVE_WRITE für einen geteilten Ordner.',
	backedUp: (name: string, rows: number, trashed: number) =>
		`${name} mit ${rows} Zeilen in Drive gesichert${trashed ? `; ${trashed} ${trashed === 1 ? 'alte Sicherung' : 'alte Sicherungen'} im Papierkorb` : ''}.`,
	/** Why the database refused a save (#186). */
	refused: {
		link: (tab: string, column: string, value: string) => `${tab}, ${column}: „${value}“ gibt es nicht. Erst anlegen, dann hier eintragen.`,
		unique: (tab: string, column: string, value: string) => `${tab}, ${column}: ${value ? `„${value}“` : 'Das'} gibt es schon.`,
		required: (tab: string, column: string) => `${tab}: ${column} fehlt.`,
		used: (tab: string) => `${tab}: Das wird noch gebraucht, z. B. in einem Programm. Erst dort entfernen.`
	}
} as const;
