/**
 * Privacy notice and terms of use. They describe what this app actually does; if the
 * app changes (new cookies, new services, new data), change these texts too.
 * A template, not legal advice: each orchestra should check it for its own situation.
 */

export interface LegalSection {
	heading: string;
	paragraphs: string[];
	/** Bullet points after the paragraphs. */
	list?: string[];
}

export interface LegalContext {
	/** The orchestra or club, e.g. "Bachkreis Bergkamen". */
	name: string;
}

export const legal = {
	updated: 'Stand: Dezember 2026',

	privacy: {
		title: 'Datenschutzerklärung',
		lead: (c: LegalContext) =>
			`${c.name} betreibt diese Web-App für die eigenen Mitglieder: Noten, Konzerte und Programme an einem Ort. Hier steht, welche personenbezogenen Daten dabei verarbeitet werden.`,
		sections: (_c: LegalContext): LegalSection[] => [
			{
				heading: 'Anmeldung',
				paragraphs: [
					'Zum Anmelden leitet die App zu Google weiter. Nach der Anmeldung erhält die App von Google deinen Namen und deine bestätigte E-Mail-Adresse. Die App erhält kein Passwort und keinen Zugriff auf Inhalte deines Google-Kontos. Hat das Orchester einen anderen Anmeldedienst eingerichtet, zum Beispiel den der Schule, gilt für ihn dasselbe.',
					'Legst du ein Passwort fest, speichert die App davon nur eine Prüfsumme, aus der es sich nicht ablesen lässt, zusammen mit deiner E-Mail-Adresse.',
					`Damit prüft die App, ob du Mitglied des Orchesters bist und was du in der App tun darfst. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Mitgliedschaft) und lit. f DSGVO (berechtigtes Interesse an einem geschützten Zugang).`
				]
			},
			{
				heading: 'Mitgliederliste',
				paragraphs: [
					`Für die Zugangsverwaltung gibt es eine Mitgliederliste in der Datenbank der App bei Cloudflare (D1). Sie wird von Personen gepflegt, die Mitglieder freischalten dürfen (z. B. dem Vorstand).`
				],
				list: [
					'Mitglieder: E-Mail-Adresse und weitere Adressen, mit denen du dich anmeldest, Name, Instrumente, Orchester, Status (aktiv, pausiert mit Datum, inaktiv), Gruppen und Rollen (z. B. „Vorstand“) und vergebene Rechte; bei Eltern auch, welche Kinder zu ihnen gehören. Name, Instrumente, Orchester und Status kannst du im Profil selbst ändern.',
					'Zugang per Link: Für Mitglieder ohne Google-Konto kann die Verwaltung einen persönlichen Anmeldelink erzeugen. Gespeichert wird dazu nur eine Versionsnummer; ein neuer Link macht den alten ungültig.',
					'Zugangsanfragen: E-Mail-Adresse, Name und Datum der Anfrage; wenn du dich über einen Gruppenlink einträgst, auch Instrumente, Orchester und eine Prüfsumme deines Passworts, aus der es sich nicht ablesen lässt. Sie werden gelöscht, sobald über die Anfrage entschieden ist.',
					'Mitgliedsdaten werden gelöscht, wenn du austrittst oder es verlangst.'
				]
			},
			{
				heading: 'Meldungen und Wünsche',
				paragraphs: [
					`Wenn du ein Problem mit Noten meldest oder einen Wunsch einträgst, speichert die App deinen Text zusammen mit deinem Namen, deiner E-Mail-Adresse und dem Datum in der Datenbank. Gibst du einem Wunsch ein „+1“, wird deine E-Mail-Adresse beim Wunsch gespeichert, damit jede Person nur einmal zählt.`,
					`Alle Mitglieder sehen Meldungen und Wünsche, aber nicht, von wem sie stammen und wer „+1“ gegeben hat. Das sehen nur die Personen, die Meldungen bearbeiten oder Mitglieder verwalten dürfen, damit sie nachfragen können. Meldungen zu einer Datei können zusätzlich als Kommentar an der Datei in Google Drive erscheinen, ohne deinen Namen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse, die Noten und die App gemeinsam zu verbessern). Auf Wunsch werden deine Einträge gelöscht.`
				]
			},
			{
				heading: 'Zu- und Absagen',
				paragraphs: [
					'Wenn du für eine Probe oder ein Konzert zu- oder absagst, speichert die App deine Antwort mit Name, E-Mail-Adresse, Datum, dem Instrument für diesen Termin und deinem Kommentar in der Datenbank. Alle Mitglieder sehen nur, wie viele je Stimme zugesagt haben; wer was geantwortet hat und die Kommentare sehen nur Personen mit dem Recht dazu (z. B. Dirigat und Organisation). Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Probenbetrieb des Vereins). Du kannst deine Antwort jederzeit zurückziehen.'
				]
			},
			{
				heading: 'Kalender-Link',
				paragraphs: [
					'Im Profil kannst du einen persönlichen Kalender-Link erzeugen, den deine Kalender-App abonniert. Er enthält die Termine deiner Orchester, deine eigene Zu- oder Absage und was geprobt wird. Gespeichert wird dazu nur eine Versionsnummer. Wer den Link hat, sieht diese Angaben; mit „Neuen Link erzeugen“ oder „Link sperren“ wird der alte sofort ungültig.'
				]
			},
			{
				heading: 'Benachrichtigungen',
				paragraphs: [
					'Im Profil kannst du Benachrichtigungen für ein Gerät erlauben. Die App erinnert dich dann an Proben und Konzerte der nächsten Tage, auf die du noch nicht geantwortet hast, am Tag davor an ein Konzert, für das du zugesagt hast, an deine Dienste und an die Rückgabe eines geliehenen Instruments, und sagt Bescheid, wenn ein Termin, für den du zugesagt oder „Vielleicht“ gesagt hast, verlegt wird oder ausfällt. Wer Leihmaterial oder Leihinstrumente betreut, wird an Rückgabetermine erinnert, wer Meldungen oder Wünsche bearbeitet, erfährt von neuen, und wer die App verwaltet, von Störungen. Nachts wird nichts verschickt.',
					'Dafür speichert die App die Adresse, die dein Browser für die Benachrichtigungen vergibt, zwei Schlüssel zum Verschlüsseln und deine E-Mail-Adresse; dazu, welche Erinnerung an wen ging, damit niemand eine doppelt bekommt. Zugestellt werden die Nachrichten verschlüsselt über den Dienst deines Browsers (bei Chrome und Android Google, bei Safari und iPhone Apple, bei Firefox Mozilla); er sieht nicht, was darin steht.',
					'Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Mit „Ausschalten“ oder beim Abmelden wird das Gerät sofort gelöscht; Einträge über verschickte Erinnerungen nach einem Jahr.'
				]
			},
			{
				heading: 'E-Mail',
				paragraphs: [
					'Wenn das Orchester ein E-Mail-Konto verbunden hat, kannst du dir auf der Anmeldeseite einen Anmeldelink schicken lassen; er gilt 15 Minuten und geht nur an Adressen, die in der Mitgliederliste stehen. Wer auf keinem Gerät Benachrichtigungen erlaubt hat, bekommt dieselben Erinnerungen per E-Mail, mit Links, über die du direkt zu- oder absagen kannst.',
					'Verschickt werden die E-Mails über Gmail vom Google-Konto des Orchesters (Google Ireland Ltd.); Google verarbeitet dabei deine E-Mail-Adresse und den Inhalt der Nachricht. Die App speichert dafür keine weiteren Daten: Links sind signiert und werden nirgends abgelegt. Damit die Anmeldeseite nicht missbraucht wird, zählt die App für eine Stunde, wie oft ein Link für eine Adresse und von einer IP-Adresse angefordert wurde (in der Datenbank bei Cloudflare).',
					'Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Probenbetrieb des Vereins). Erinnerungen per E-Mail kannst du im Profil jederzeit abbestellen; das speichert die App, bis du sie wieder einschaltest.'
				]
			},
			{
				heading: 'Übezeit',
				paragraphs: [
					'Im Profil kannst du „Übezeit aufzeichnen“ einschalten. Dann zählt die App, wie lange eine Stimme deines Instruments aus „Meine Noten“ in der App geöffnet und sichtbar ist, und speichert je Tag deine E-Mail-Adresse, das Datum und die Sekunden in der Datenbank. Welche Stimme du geöffnet hattest, gehört nicht zur Zeit.',
					'Was du beim Üben in eine Stimme zeichnest, speichert die App mit deiner E-Mail-Adresse, der Stimme und der Seite in derselben Datenbank, damit du es beim nächsten Öffnen wiederfindest.',
					'Beides siehst nur du selbst, nicht die Verwaltung, nicht die anderen Mitglieder und in keiner Auswertung. Nur wenn du deine Notizen in einer Stimme mit deiner Stimmgruppe teilst, sehen die, die diese Stimme spielen, eine Kopie davon und können sie übernehmen; mit „Nicht mehr teilen“ endet das Angebot, Übernommenes bleibt bei ihnen. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Mit „Aufzeichnen ausschalten“ zählt nichts mehr; „Aufgezeichnete Zeit löschen“ und „Alle Notizen löschen“ im Profil löschen sofort alles.',
					'Deinen Fortschritt im Übebereich (welche Übungen du wie gut kannst, wie viel du an welchem Tag geübt hast, deine Einstellungen, Abzeichen und deine Notiz nach der Tagesrunde) speichert die App in deinem Browser und mit deiner E-Mail-Adresse in derselben Datenbank, damit du auf jedem deiner Geräte weitermachen kannst. Auch ihn siehst nur du selbst, solange du nichts teilst; das Mikrofon und was es hört verlassen dein Gerät nie, außer du nimmst selbst eine Einspielung auf und teilst sie (siehe unten). Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (die Übungen, die du nutzt). „Fortschritt löschen“ im Übebereich löscht ihn überall.',
					'Stücke, die du auf deine Übeliste setzt, speichert die App mit deiner E-Mail-Adresse in derselben Datenbank, bis du sie wieder herunternimmst. Die Liste siehst nur du.',
					'Pflanzt du deinen Übebaum in den Orchesterwald, zählt deine Übezeit in die gemeinsame Summe, und die anderen sehen dort einen Baum mehr, ohne Namen und ohne Zahl dazu. Du kannst ihn jederzeit wieder herausnehmen.',
					'Teilst du eine Einspielung (eine Stelle, die du selbst mit dem Mikrofon aufnimmst), speichert die App die Aufnahme im Dateispeicher von Cloudflare (R2) und dazu deine E-Mail-Adresse, die Stimme, deine Bezeichnung und das Datum in der Datenbank. Hören können sie die Mitglieder, die diese Stimme spielen, und die Notenwarte; dein Name steht dabei. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO); du kannst sie jederzeit löschen.',
					'Lädst du eine Stimme hoch, die im Archiv fehlt, liegt die Datei bis zur Prüfung im Dateispeicher von Cloudflare (R2); dazu speichert die App deine E-Mail-Adresse, das Stück, die Stimme, deinen Hinweis und das Datum in der Datenbank. Aus Fotos macht dein Gerät vor dem Hochladen ein PDF, ohne Ortsangaben. Öffnen können sie bis dahin nur du und die Notenwarte. Wird sie übernommen, kommt sie ohne deinen Namen ins Notenarchiv, sonst wird die Datei gelöscht. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einem vollständigen Archiv); bis zur Prüfung kannst du sie zurückziehen.',
					'Wünschst du dir ein Stück für die Probe („Bitte proben“), speichert die App das mit deiner E-Mail-Adresse und der Stelle, die du nennst. Wer den Probenplan macht, sieht nur Zahlen und keine Namen, das Instrument und die Stellen erst, wenn sich mindestens drei aus einer Stimme das Stück wünschen. Gelöscht wird der Wunsch, wenn du ihn zurücknimmst, spätestens nach einem Jahr.',
					'Unter „Gemeinsam üben“ kannst du freiwillig eine Tagesübersicht teilen: mit der Wochenwertung deines Orchesters (Vorname und Zahl der Übetage), mit Dirigat und Lehrkräften oder mit deinen Eltern (Übetage, Minuten und Trefferquote je Übung). Bei jungen Mitgliedern müssen für die Wochenwertung und das Dirigat die Eltern zustimmen; gespeichert wird, wer zugestimmt hat. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Schaltest du alles aus, wird gelöscht, was geteilt wurde.'
				]
			},
			{
				heading: 'Anwesenheit bei Proben',
				paragraphs: [
					'Nach einer Probe können Personen mit dem Recht „Anwesenheit erfassen“ (z. B. Dirigat und Organisation) eintragen, wer da war. Gespeichert werden nur Termin, Name, E-Mail-Adresse und ob du anwesend warst, in der Datenbank. Daraus zeigt die App, bei wie vielen Proben vor einem Konzert du dabei warst.',
					'Das sehen nur du selbst und die Personen mit diesem Recht, nicht die anderen Mitglieder. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Probenbetrieb des Vereins). Die Einträge werden gelöscht, wenn du austrittst oder es verlangst.'
				]
			},
			{
				heading: 'Konzert- und Probenfahrten',
				paragraphs: [
					'Falls das Orchester Fahrten in der App plant: Wenn du dich zu einer Fahrt anmeldest, speichert die App deinen Namen, deine E-Mail-Adresse, als was du mitfährst, ob du später ankommst oder früher abfährst, deinen Hinweis an die Organisation und wann du dich angemeldet hast, in der Datenbank. Bei jungen Mitgliedern speichert sie auch, welcher Elternteil die Anmeldung bestätigt hat.',
					'Wer mitfährt (Name und Rolle), sehen alle, die zur Fahrt angemeldet sind, und die Eltern angemeldeter Kinder. Deinen Hinweis, die Warteliste und Absagen sieht nur die Organisation der Fahrt. Bitte schreib in den Hinweis keine Gesundheitsangaben; dafür gibt es eine eigene Liste mit ausdrücklicher Einwilligung. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Fahrten des Vereins). Die Anmeldungen werden mit der Fahrt gelöscht, bei „Mitglied löschen“ sofort, und stehen in „Meine Daten herunterladen“.',
					'Zu einer Fahrt kann die Organisation Listen anlegen: deine Instrumente, die mitkommen (mit Besitzer, Wert, Versicherung und auf Wunsch Seriennummer, für die Versicherung und den Zoll), Ernährung, Allergien und Medikamente, Zimmer- und Buswünsche, einen Notfallkontakt, ob ein gültiger Ausweis da ist (nur ja oder nein, keine Nummern), Einverständnisse (Fotos, allein reisen, bei jungen Mitgliedern Freizeit ohne Betreuung) und eigene Fragen der Fahrt. Jede Liste sagt beim Ausfüllen, wer sie sieht: die Instrumente, Wünsche, Ausweis und Fragen nur die Organisation, Ernährung, Notfallkontakt und Einverständnisse auch die Betreuer·innen auf der Fahrt. Für die Küche gibt es Zahlen ohne Namen; Namen nur bei schweren Allergien und besonderen Hinweisen. Die Einverständnisse junger Mitglieder geben die Eltern.',
					'Für die Organisation der Fahrt speichert die App außerdem, in welchem Zimmer oder bei welcher Gastfamilie du schläfst, in welchem Bus, Auto oder Flug du hin und zurück fährst, deinen Beitrag (normal, ermäßigt oder ein eigener Betrag) und ob und wann du bezahlt hast, und was du auf der Packliste abgehakt hast. Zimmer und Fahrzeuge verteilt die Organisation; sehen können die Verteilung sie und die Betreuer·innen der Fahrt, du selbst siehst dein Zimmer mit den Namen der anderen darin und deine Fahrt. Beitrag und Zahlung sieht nur die Organisation, deine Packliste nur du (die Organisation sieht nur, wie viele schon alles eingepackt haben). Eine Gastfamilie steht mit dem Namen und der Notiz, die die Organisation einträgt, in der App. Diese Angaben bleiben bei der Fahrt, bis du dich abmeldest und aus der Fahrt entfernt wirst oder dein Konto gelöscht wird.',
					'Allergien und Medikamente sind Gesundheitsdaten (Art. 9 DSGVO). Die App speichert sie nur mit deiner ausdrücklichen Einwilligung, die du bei jeder Fahrt neu gibst und jederzeit widerrufen kannst (Art. 9 Abs. 2 lit. a DSGVO). Für die übrigen Listen ist die Rechtsgrundlage Art. 6 Abs. 1 lit. b DSGVO. Alle Listen einer Fahrt werden vier Wochen nach ihrem Ende gelöscht; die Fahrt, ihr Plan und die Anmeldungen bleiben. Nur was du mit „Für die nächste Fahrt merken“ ankreuzt, bleibt für dich gespeichert, bis du den Haken entfernst, Gesundheitsangaben nie ohne diesen Haken. Deine Instrumente bleiben gespeichert, bis du sie entfernst. Alles steht in „Meine Daten herunterladen“ und wird bei „Mitglied löschen“ gelöscht.',
					'Zu jeder Fahrt zeigt die App, wo sie hingeht: Adresse, Land und Flagge jedes Ortes, einen Globus und ein Foto einer Sehenswürdigkeit dort. Dafür schickt die App nur die Ortsnamen der Fahrt an OpenStreetMap (Nominatim), Wikidata und Wikimedia Commons und das Länderkürzel an flagcdn.com, nie etwas über Mitglieder. Was sie findet, speichert sie mit der Fahrt und liefert es selbst aus; dein Browser fragt diese Dienste nicht, deine Adresse erfahren sie also nicht.'
				]
			},
			{
				heading: 'Dienste und Fahrgemeinschaften',
				paragraphs: [
					'Falls das Orchester Dienste in der App einteilt: Übernimmst du einen Dienst oder trägt dich die Organisation ein, speichert die App deinen Namen, deine E-Mail-Adresse, den Termin und ob du Ersatz suchst. Bietest oder suchst du eine Mitfahrt, kommen Abfahrtsort, freie Plätze und dein Hinweis dazu.',
					'Namen, Fahrten und Hinweise sehen alle Mitglieder und Eltern mit Zugang zur App. Schreib also in den Hinweis nur, was alle lesen dürfen. Wer wie viele Dienste übernommen hat, sieht nur, wer sie einteilt. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Konzertbetrieb des Vereins). Du kannst dich bis zum Termin austragen; danach bleiben die Einträge, bis du austrittst oder die Löschung verlangst.'
				]
			},
			{
				heading: 'Leihinstrumente',
				paragraphs: [
					'Leihst du ein Instrument des Orchesters, speichert die App deinen Namen, deine E-Mail-Adresse, welches Instrument du hast, wann du es bekommen hast, bis wann es zurück soll, wann es zurückkam, in welchem Zustand es bei Ausgabe und Rückgabe war und wann du den Empfang bestätigt hast. Fotos zeigen den Zustand des Instruments.',
					'Das sehen nur du selbst und die Personen, die Leihinstrumente verwalten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (die Leihe). Nach der Rückgabe bleibt der Eintrag als Geschichte des Instruments stehen; werden deine Daten gelöscht, verliert er deinen Namen.'
				]
			},
			{
				heading: 'Fotos und Videos',
				paragraphs: [
					'Im Profil kannst du festlegen, ob du auf Fotos und Videos des Orchesters erscheinen darfst, bei jungen Mitgliedern entscheiden die Eltern. Gespeichert werden die Antwort, wer sie gegeben hat und wann. Ohne Antwort gilt Nein. Die Antworten sehen die Personen, die auch Zu- und Absagen sehen dürfen. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du jederzeit im Profil ändern kannst.',
					'Falls das Orchester das Fotoalbum nutzt: Zu Fotos, Aufnahmen und Kommentaren, die du hinzufügst, speichert die App deinen Namen, deine E-Mail-Adresse und das Datum. Die Bilder liegen im Dateispeicher von Cloudflare (R2); Ortsangaben entfernt dein Gerät vor dem Hochladen. Fotos und Aufnahmen erscheinen erst nach einer Freigabe, und nur für angemeldete Mitglieder. Einzelne Fotos kann die Leitung für die Website des Orchesters freigeben, dann ohne deinen Namen als Absender.',
					'Aufnahmen sind nicht gelistete YouTube-Videos. Erst wenn du eines abspielst, verbindet sich dein Browser mit YouTube; dann gilt die Datenschutzerklärung von Google. Rechtsgrundlage für das Album ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an gemeinsamen Erinnerungen). Bist du auf einem Foto zu sehen und möchtest das nicht, wende dich an die Kontaktadresse oben, dann wird es entfernt. Werden deine Daten gelöscht, gehen deine Kommentare mit; Fotos und Aufnahmen, die du hinzugefügt hast, bleiben ohne deinen Namen.'
				]
			},
			{
				heading: 'Kummerkasten',
				paragraphs: [
					'Falls das Orchester den Kummerkasten nutzt: Was du dort schreibst, speichert die App ohne deinen Namen und deine E-Mail-Adresse, außer du schickst deinen Namen mit. Damit du Antworten bekommst, steht bei der Nachricht ein Kennzeichen, das die App aus deiner Adresse und einem geheimen Schlüssel berechnet. Lesen können sie nur die Personen, an die du sie richtest.',
					'Bei Antworten der Leitung werden Name und E-Mail-Adresse der antwortenden Person gespeichert. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse daran, dass Sorgen Gehör finden). Deine Nachrichten bleiben, bis deine Daten gelöscht werden.'
				]
			},
			{
				heading: 'Kartenreservierung',
				paragraphs: [
					'Falls das Orchester Konzertkarten über die App vergibt: Wer Karten reserviert oder eine Freikarte bekommt, muss kein Mitglied sein. Gespeichert werden Name, E-Mail-Adresse (falls angegeben), Karten und Preis und am Einlass, wann eine Karte vorgezeigt wurde. Bezahlt wird an der Kasse; Zahlungsdaten speichert die App nicht. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (die Reservierung). 30 Tage nach dem Konzert wird alles gelöscht.'
				]
			},
			{
				heading: 'Nachrichten über die Website',
				paragraphs: [
					'Falls die Website des Orchesters ihre Formulare über die App verschickt: Die App leitet Name, E-Mail-Adresse und Nachricht per E-Mail über Gmail (Google Ireland Ltd.) an das Orchester oder seinen Verein weiter und speichert die Nachricht nicht. Fragst du dort, ob du mitspielen kannst, speichert sie deinen Namen, deine E-Mail-Adresse, dein Instrument und das gewünschte Orchester, damit deine Anfrage nicht vergessen wird. Das sehen nur Personen, die Mitglieder verwalten; gelöscht wird es, sobald du eine Einladung bekommst, spätestens nach 60 Tagen. In der Einladung stehen Name, E-Mail-Adresse und Instrument, bis du sie nutzt, höchstens 14 Tage. Die Bankverbindung aus einem Beitrittsformular kommt nur in einem mit Passwort verschlüsselten PDF durch die App, das sie nicht öffnen kann. Gegen Missbrauch zählt sie etwa einen Tag lang, wie viele Nachrichten von einer E-Mail-Adresse und einer IP-Adresse kamen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (deine Anfrage) und lit. f DSGVO (Schutz vor Missbrauch).',
					'Trägst du dich dort für Konzert-Mails ein, speichert die App deine E-Mail-Adresse, die Sprache und wann du sie bestätigt hast. Vor jedem Konzert bekommst du eine Mail über Gmail. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Mit dem Link in jeder Mail widerrufst du sie, dann wird die Adresse sofort gelöscht. Eine Adresse, die niemand bestätigt, wird nach einer Woche gelöscht.',
					'Schickst du dort eine Geschichte, speichert die App Jahr, Text und, falls angegeben, deinen Namen und dein Bild. Bis zur Freigabe sehen das nur Personen, die Fotos freigeben. Danach steht es öffentlich auf der Website. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Möchtest du sie zurücknehmen, genügt eine Nachricht, dann wird die Geschichte gelöscht.'
				]
			},
			{
				heading: 'Verbundene Apps',
				paragraphs: [
					'Falls das Orchester es erlaubt, kannst du einen KI-Assistenten wie Claude mit deinem Konto verbinden. Er kann dann alles lesen, was du selbst in der App siehst, auch Daten anderer Mitglieder, und, wenn du zustimmst, in deinem Namen handeln. Was er liest, geht an seinen Anbieter; dort gilt dessen Datenschutzerklärung.',
					'Die App speichert dazu deine E-Mail-Adresse, Name und Adresse der verbundenen App, ihre Rechte, wann du sie verbunden und zuletzt genutzt hast und eine Prüfsumme ihres Schlüssels. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Mit „Trennen“ im Profil endet die Verbindung sofort; nach 90 Tagen ohne Nutzung wird sie gelöscht.'
				]
			},
			{
				heading: 'Hinweise und Probennotizen',
				paragraphs: [
					'Wer Programme plant, kann zu Stücken Hinweise aus den Proben (z. B. Sprünge oder Striche) und nach einer Probe eine Notiz eintragen, was geprobt wurde. Gespeichert werden der Text, der Name der Person, die ihn geschrieben hat, und das Datum, in der Datenbank. Alle Mitglieder sehen sie. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Probenbetrieb des Vereins).'
				]
			},
			{
				heading: 'Angaben zu Stücken nachschlagen',
				paragraphs: [
					'Wer Angaben zu Stücken pflegt, kann auf Knopfdruck bei Wikidata (Wikimedia Foundation, USA) nach dem Werk suchen. Dabei schickt dein Browser den Titel des Stücks und den eingetragenen Komponisten an Wikidata; wie bei jedem Seitenaufruf erfährt Wikimedia dabei deine IP-Adresse. Daten über dich oder andere Mitglieder werden nicht übertragen. Es gilt die Datenschutzerklärung der Wikimedia Foundation (foundation.wikimedia.org/wiki/Policy:Privacy_policy).',
					'„Aus den Noten lesen“ liest den Text der ersten Seiten einer PDF nur in deinem Browser und übernimmt daraus ausschließlich Komponist, Arrangeur und Werkverzeichnis. „Hörbeispiel auf YouTube suchen“ öffnet die YouTube-Suche in einem neuen Fenster; dort gilt die Datenschutzerklärung von Google. „Dauer aus dem Video“ fragt vom Server der App aus bei YouTube nach der Länge des verlinkten Videos; übermittelt wird nur die Video-ID. Auch passende Aufnahmen sucht der Server der App bei YouTube; übermittelt werden nur Titel, Komponist und Arrangeur des Stücks. Erst wenn du eine davon anhörst, verbindet sich dein Browser mit YouTube.',
					'Auf der Seite eines Stücks zeigt die App ein Bild des Komponisten oder der Person, die das Stück singt, von Wikimedia Commons, wenn es ein frei nutzbares gibt. Das Bild lädt der Server der App bei Wikidata und Wikimedia Commons; dein Gerät nimmt dabei keinen Kontakt zu Wikimedia auf, und übermittelt wird nur der eingetragene Name.'
				]
			},
			{
				heading: 'Cookies und Speicher im Browser',
				paragraphs: [
					'Die App nutzt nur technisch notwendige Cookies, keine Analyse-, Tracking- oder Werbe-Cookies. Dafür ist keine Einwilligung nötig (§ 25 Abs. 2 Nr. 2 TDDDG).'
				],
				list: [
					'„session“: hält dich angemeldet. Enthält deinen Namen und deine E-Mail-Adresse, ist gegen Veränderung gesichert und läuft nach 30 Tagen ab, beim Abmelden sofort.',
					'„oauth_state“: schützt die Anmeldung vor Missbrauch und wird nach höchstens 10 Minuten gelöscht.',
					'„oidc_state“: dasselbe für einen anderen Anmeldedienst.',
					'„konten“: nur wenn du auf einem Gerät mehrere Konten nutzt; hält sie angemeldet, damit du wechseln kannst. Enthält dasselbe wie „session“ und läuft nach 30 Tagen ab.',
					'„tour_seen“: merkt sich, dass du die Tour durch die App schon kennst. Enthält eine Prüfsumme deiner E-Mail-Adresse und läuft nach 30 Tagen ab.',
					'„instrument“: merkt sich auf „Meine Noten“, welches Instrument du spielst, wenn du nicht angemeldet bist. Läuft nach einem Jahr ab.',
					'„konzerte-ansicht“: merkt sich, ob du den Kalender als Liste oder als Monat sehen willst. Läuft nach einem Jahr ab.',
					'Im Speicher deines Browsers (localStorage) merkt sich die App, wie du die App eingestellt hast, zum Beispiel Farbschema und Schriftgröße, und welche Stücke und Konzerte du zuletzt über die Schnellsuche geöffnet hast und welche Stellen eines Hörbeispiels du dir gemerkt hast und was du für ein Konzert schon als eingepackt abgehakt hast. Diese Angaben verlassen deinen Browser nicht. Speicherst du Stimmen für unterwegs, liegen auch sie in deinem Browser. Eigene Noten, die du hinzufügst, und deine Eintragungen darin liegen nur dort, auch nach dem Abmelden, bis du sie löschst; suchst du dafür auf IMSLP, fragt der Server der App dort nach, ohne deinen Namen. Zu- und Absagen und Übezeit, die ohne Verbindung entstehen, warten dort, bis dein Gerät wieder online ist.'
				]
			},
			{
				heading: 'Seitenaufrufe',
				paragraphs: [
					'Damit die App einfacher werden kann, zählt sie, wie oft jede Art von Seite geöffnet wird, zum Beispiel „Stück“ oder „Kalender“, je Tag und getrennt nach Mitgliedern und Verwaltung, und wie schnell sie auf Handy und Computer lädt. Gespeichert werden nur diese Zahlen, nicht wer die Seite geöffnet hat, nicht welches Stück oder welcher Termin, keine IP-Adresse und kein Cookie. Die Zahlen sehen nur Admins, und sie werden nach 180 Tagen gelöscht. Weil sich daraus niemand bestimmen lässt, sind es keine personenbezogenen Daten.',
					'Tritt ein Fehler auf, merkt sich die App die Fehlermeldung und die Art der Seite, ohne Namen und Adressen. Kommt er 30 Tage lang nicht wieder vor, wird der Eintrag gelöscht.'
				]
			},
			{
				heading: 'Hosting bei Cloudflare',
				paragraphs: [
					'Die App läuft bei Cloudflare (Cloudflare, Inc., USA, mit Rechenzentren weltweit). Bei jedem Aufruf werden technisch deine IP-Adresse, der Zeitpunkt und die aufgerufene Adresse verarbeitet, um die Seite auszuliefern und vor Angriffen zu schützen (Art. 6 Abs. 1 lit. f DSGVO). Cloudflare ist nach dem EU-US Data Privacy Framework zertifiziert.',
					'Auch die Datenbank der App (Cloudflare D1) liegt dort. In ihr steht alles, was die App über dich speichert, wenn in diesen Abschnitten nichts anderes genannt ist.',
					'Aushilfen (falls das Orchester sie einträgt): Hilfst du bei einem Konzert aus, ohne Mitglied zu sein, speichert die App deinen Namen, dein Instrument und deine Stimme für den Sitzplan. Das sehen Personen, die auch die Anmeldungen sehen. Über einen persönlichen Link siehst du ohne Anmeldung dieses Konzert, seine Proben, das Programm und deine Noten. Er endet mit dem Konzerttag; am Tag danach löscht die App die Angaben. Der Link lässt sich jederzeit sperren.',
					'Terminumfragen (falls das Orchester sie nutzt): Umfragen und Antworten – dein Name, deine E-Mail-Adresse, deine Antworten und dein Kommentar – speichert die App in der Datenbank. Sie sind nur für die Gruppen sichtbar, an die sich die Umfrage richtet, und für alle, die Termine planen, und verschwinden, wenn die Umfrage gelöscht wird. Schlägt ein Mitglied eine Stimmprobe vor, sehen das die Mitglieder derselben Stimme und wer Termine plant; 30 Tage nach dem letzten Termin löscht die App Vorschlag und Antworten. Wer eine Umfrage leitet, kann dir einen persönlichen Link schicken, mit dem du ohne Anmeldung antwortest; er enthält deine E-Mail-Adresse und gilt nur für diese Umfrage.'
				]
			},
			{
				heading: 'Noten und Termine bei Google',
				paragraphs: [
					`Noten und Termine liegen in Google Drive und Google Kalender des Orchesters. Die App liest sie über ein eigenes technisches Konto. Wenn du Noten öffnest, öffnen sie sich direkt bei Google, angemeldet mit deinem eigenen Google-Konto. Dafür gilt die Datenschutzerklärung von Google (policies.google.com/privacy). Google ist nach dem EU-US Data Privacy Framework zertifiziert.`
				]
			},
			{
				heading: 'Wo deine Daten liegen und wie lange',
				paragraphs: ['Ein Überblick über die Abschnitte oben:'],
				list: [
					'Datenbank bei Cloudflare (D1), was das Orchester pflegt: Mitgliederliste, Rechte, Zugangsanfragen, Zu- und Absagen, Anwesenheit, Meldungen, Wünsche, Hinweise und Probennotizen, zugeteilte Stimmen, Dienste, Leihinstrumente, Fotoerlaubnis und Angaben im Fotoalbum. Bis du austrittst oder die Löschung verlangst; Zugangsanfragen nur, bis über sie entschieden ist. Stellt das Orchester eine Aufbewahrungsfrist ein, verlieren Zu- und Absagen und Anwesenheit nach so vielen Saisons deinen Namen.',
					'Dieselbe Datenbank, was die App für dich speichert: Prüfsumme deines Passworts, Geräte für Benachrichtigungen (bis du sie ausschaltest), verschickte Erinnerungen (ein Jahr), ob du E-Mails abbestellt und die Tour beendet hast, Übezeit, Übeliste, Probenwünsche (höchstens ein Jahr), Fortschritt im Übebereich und Eintragungen in Noten (bis du sie löschst), Nachrichten im Kummerkasten (bis deine Daten gelöscht werden), Patenschaften (bis 120 Tage nach Beginn, dein Angebot, bis du es zurücknimmst), verbundene Apps (bis du sie trennst oder 90 Tage nicht nutzt), Terminumfragen (bis die Umfrage gelöscht wird), Listen zu Fahrten (bis vier Wochen nach der Fahrt), Kartenreservierungen (bis 30 Tage nach dem Konzert) und Zähler gegen Missbrauch der Anmeldung (ein Tag).',
					'Dateispeicher bei Cloudflare (R2): die Bilder des Fotoalbums, Fotos von Leihinstrumenten und geteilte Einspielungen, bis sie entfernt werden; hochgeladene Stimmen, bis sie geprüft sind (wer was hochgeladen hat, steht noch etwa ein halbes Jahr in der Datenbank).',
					'Google Drive und Google Kalender: die Noten und die Termine. Daten über dich stehen dort nicht; Kommentare zu gemeldeten Dateien erscheinen ohne deinen Namen.',
					'Sicherungen: Hat das Orchester sie eingerichtet, legt die App jede Woche eine Kopie der Mitgliederliste und der übrigen Daten, die das Orchester pflegt, sowie von Terminumfragen, Fahrten und Kartenreservierungen in einem Ordner in Google Drive ab, den nur die Verwaltung öffnen soll. Nicht darin sind dein Passwort, der Kummerkasten, Übezeiten und was du in die Listen einer Fahrt einträgst (Ernährung, Medikamente, Notfallkontakt und so weiter). Die letzten acht bleiben, ältere kommen in den Papierkorb. Cloudflare kann außerdem den Stand der Datenbank bis zu 30 Tage zurück wiederherstellen. Gelöschte Daten verschwinden deshalb erst nach einigen Wochen auch aus den Sicherungen.',
					'Zwischenspeicher bei Cloudflare (KV): kurzlebige Kopien von Notenarchiv und Kalender, damit Seiten schnell laden. Sie werden laufend durch neue ersetzt.',
					'Dein Browser: die Cookies und Einstellungen aus dem Abschnitt „Cookies und Speicher im Browser“.',
					'Nach einer Löschung bleiben Einträge, die auch für andere zählen (Zu- und Absagen, Anwesenheit, „+1“, Antworten in Terminumfragen, der Verleih von Instrumenten, Fotos im Album), ohne Namen und E-Mail-Adresse stehen, damit Zählungen und Saisonberichte stimmen. Niemand kann sie dir dann noch zuordnen.'
				]
			},
			{
				heading: 'Deine Rechte',
				paragraphs: [
					'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit sowie das Recht, der Verarbeitung zu widersprechen (Art. 15 bis 21 DSGVO). Wende dich dafür an die oben genannte Kontaktadresse.',
					'Was die App über dich speichert, kannst du jederzeit selbst im Profil unter „Meine Daten herunterladen“ als Datei laden. Darin stehen auch deine Nachrichten im Kummerkasten; bewahre die Datei deshalb so auf, dass nur du sie liest. Bittest du um Löschung, löscht die Verwaltung mit „Alle Daten löschen“ alles in einem Schritt, nachdem sie gesehen hat, was dabei wegfällt.',
					'Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO), zum Beispiel bei der deines Bundeslandes.'
				]
			}
		]
	},

	terms: {
		title: 'Nutzungsbedingungen',
		lead: (c: LegalContext) => `${c.name} stellt diese Web-App den eigenen Mitgliedern kostenlos zur Verfügung.`,
		sections: (_c: LegalContext): LegalSection[] => [
			{
				heading: 'Wer die App nutzen darf',
				paragraphs: [
					`Die App ist nur für Mitglieder des Orchesters. Den Zugang schalten die dafür zuständigen Personen frei. Melde dich nur mit deinem eigenen Google-Konto an und gib deinen Zugang nicht weiter.`
				]
			},
			{
				heading: 'Noten und Urheberrecht',
				paragraphs: [
					`Viele Noten sind urheberrechtlich geschützt oder nur für das Orchester lizenziert. Nutze sie nur für Proben und Auftritte des Orchesters und für das Üben dafür.`
				],
				list: [
					'Gib Noten nicht an Personen außerhalb des Orchesters weiter.',
					'Veröffentliche oder teile sie nicht im Internet, auch nicht in Messengern oder sozialen Netzwerken.'
				]
			},
			{
				heading: 'Inhalte',
				paragraphs: [
					'Programme, Termine und Angaben zu Stücken werden von Mitgliedern gepflegt und können Fehler enthalten. Verbindlich sind die Absprachen der musikalischen Leitung und des Vorstands.'
				]
			},
			{
				heading: 'Verfügbarkeit und Änderungen',
				paragraphs: [
					'Es besteht kein Anspruch darauf, dass die App jederzeit erreichbar ist. Sie kann geändert oder eingestellt werden. Der Zugang endet mit dem Austritt aus dem Orchester und kann bei Verstößen gegen diese Bedingungen entzogen werden.'
				]
			}
		]
	}
};
