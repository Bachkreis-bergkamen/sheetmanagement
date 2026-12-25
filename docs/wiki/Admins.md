# Für Admins

Für alle mit dem Recht „Mitglieder und Rechte verwalten“. Eine neue Installation aufsetzen: [[Deploying]].

## Die Verwaltung auf einen Blick

**Verwaltung** (`/verwaltung`) zeigt nur, was du mit deinen Rechten erledigen darfst:

- **Schnell anlegen:** Mitglied einladen, Termin eintragen, Eltern informieren.
- **Zu erledigen:** die ersten Dinge, die warten. Jede Zeile führt direkt dorthin; **Alle ansehen** zeigt den Rest.
- **Als Nächstes:** die nächste Probe und das nächste Konzert mit Zu- und Absagen und den Wegen zu Programm, Probenplan, Bestuhlung, Diensten, Karten und (ab dem Probentag) Anwesenheit. Offene Stückwünsche stehen beim Konzert neben dem Programm. Als „Zu erledigen“ zählen sie nicht, weil du sie erst beim Planen brauchst.
- **Alle Bereiche:** Noten pflegen, Mitglieder, Orchester & App. Eine Zahl heißt: Hier ist etwas offen.

## Mitglieder

Unter **Verwaltung → Mitglieder & Rechte** (`/admin`).

| Weg | Wann |
|---|---|
| **Per Link einladen** | Am einfachsten: Die Person trägt alles selbst ein. Der Link gilt einmal und 14 Tage. |
| **Ein ganzes Orchester einladen** | Ein Link und QR-Code für alle, z. B. für die Messenger-Gruppe oder als Aushang. Gilt 60 Tage. Wer ihn nutzt, wartet unter **Zugangsanfragen**, bis du freischaltest. Die Adressen sind nicht geprüft: Schalte nur Leute frei, die du kennst. |
| **Anfragen von der Website** | Jemand hat auf der Website gefragt, ob Mitspielen möglich ist. **Antworten** öffnet dein Mailprogramm; **Einladung erstellen** macht einen Link, in dem Name, Adresse und Instrument schon stehen. Danach ist die Anfrage gelöscht, sonst nach 60 Tagen. |
| **Zugangsanfragen** | Jemand hat sich angemeldet und wartet. **Freischalten** oder **Ablehnen**. |
| **Mitglied hinzufügen** | Du kennst die E-Mail-Adresse schon. |
| **Zugangslink erzeugen** | Für Mitglieder ohne Google-Konto. Der Link meldet ohne Passwort an und gilt, bis du ihn sperrst. |
| **Auf allen Geräten abmelden** | Wenn jemand ein Handy verloren hat. Beendet alle Anmeldungen, verbundene Apps und Benachrichtigungen. Der Zugangslink gilt weiter, bis du ihn erneuerst oder sperrst. |

Meldet sich jemand mit einer zweiten Adresse an, trag sie unter **Weitere Adressen** ein.

### Orchesterwechsel zum Schuljahr

Über der Mitgliederliste auf **Orchesterwechsel für viele**: das bisherige und das künftige Orchester wählen (oder **inaktiv**), ankreuzen, wer wechselt, **Vorschau** ansehen, speichern. Die Vorschau nennt auch Rollen, die nur für das alte Orchester gelten; die bleiben, bis du sie änderst. **Rückgängig machen** geht 30 Tage lang. Niemand bekommt eine Nachricht.

### Status

| Status | Bedeutung |
|---|---|
| aktiv | Zählt bei der Besetzung mit |
| pausiert | Vorübergehend weg; mit Datum danach von selbst wieder aktiv |
| inaktiv | Behält den Zugang, zählt nicht mit |
| nur Verwaltung | Spielt nicht mit; taucht bei Anmeldung und Anwesenheit nicht auf |
| Eltern | Sieht nur den Elternbereich, keine Noten |

**Inaktiv nimmt niemandem den Zugang.** Wer nicht mehr in die App soll, muss heraus: **Bearbeiten → Entfernen**.

## Rollen und Rechte

Eine Rolle ist eine Gruppe mit Rechten. Vergib möglichst Rollen statt einzelner Rechte. Diese gibt es als Vorlage:

| Rolle | Darf |
|---|---|
| Dirigat | Programme planen, sehen, wer kommt, Anwesenheit erfassen, den Kummerkasten lesen, geteilten Übestand sehen |
| Notenwart | Stücke, Noten und Archiv pflegen |
| Instrumentenwart | Instrumente verleihen |
| Fotos | Fotos freigeben, auch für die Website (dafür muss dabeistehen, wer fotografiert hat) |
| Website | Die Website in einer Vorschau: einen Text oder ein Foto anklicken und ändern, Deutsch und Englisch, live beim Tippen. Unter **Gerade suchen wir besonders** ankreuzen, welche Instrumente gesucht werden. Unter **Dafür sammeln wir** steht das Vorhaben, für das der Förderverein sammelt: Ziel und Stand trägst du vom Kontoauszug ein |
| Geschichten von der Website | Unter **Fotos & Eindrücke**: was Ehemalige auf der Website erzählt haben. Lesen, Tippfehler verbessern, freigeben oder löschen (Recht *fotos.freigeben*). Vorher ist nichts davon öffentlich |
| Dienstplanung | Dienste für Konzerte einteilen |
| Orga | Termine und Fahrten planen, sehen, wer kommt, Anwesenheit erfassen, den Kummerkasten lesen |
| Vorstand | Mitglieder und Rechte verwalten und fast alles andere, aber nicht den Kummerkasten lesen |

- Eine Rolle lässt sich **nur für bestimmte Orchester** vergeben.
- Die Rechte für Karten und für Mitteilungen an die Eltern sind in keiner Vorlage enthalten; vergib sie einzeln oder über eine eigene Rolle.
- Wer in `BOOTSTRAP_ADMINS` steht, hat immer alle Rechte. So kommt ihr auch dann hinein, wenn in den Daten etwas schiefgeht.

## Einstellungen

- **Orchester:** Name, Logo, Farbe, Stil und welche Funktionen ihr nutzt. Ausgeschaltetes verschwindet, die Einträge bleiben erhalten.
- **Daten:** fehlende Bereiche anlegen, alles herunterladen, eine Sicherung einspielen.
- **Status:** ob alle Verbindungen stehen.

## Einmal im Monat: der Status

`/einstellungen/status` prüft jede Verbindung.

Oben steht, was Aufmerksamkeit braucht. Was läuft, ist in einer Zeile zusammengefasst; Seitenaufrufe, Tempo und das Starten einzelner Aufgaben sind eingeklappt.

- **Fehler** oder **Nicht eingerichtet**: Der Text daneben sagt, was zu tun ist.
- **Hintergrundaufgaben:** wann jede zuletzt lief. Jede lässt sich dort von Hand starten.
- **Website prüfen:** Die App öffnet alle zehn Minuten die Website. Antwortet sie zweimal nacheinander nicht, bekommen die Personen in `MAINTAINERS` eine Nachricht, und noch eine, wenn sie wieder da ist.
- **Fehlerprotokoll:** was in der App schiefging, ohne wen es traf. **Erledigt** leert die Liste.

## Sicherung und Wiederherstellung

| Womit | Wie weit zurück | Wie |
|---|---|---|
| Cloudflare D1 | 30 Tage, auf die Minute | [[Deploying]], „What gets created on Cloudflare“ |
| Wöchentliche Datei in Drive | die letzten 8 | Braucht `DRIVE_BACKUP_FOLDER_ID` |
| Zweite Sicherung außerhalb | die letzten 3 Monate | Aus, bis sie eingerichtet ist, siehe unten |
| **Alles herunterladen (JSON)** | wann immer du es tust | **Einstellungen → Daten** |

**Wiederherstellen** ersetzt alles, was in der Datei steht. Lade vorher den jetzigen Stand herunter, dann kannst du zurück. Die Noten selbst liegen in Google Drive und sind in keiner dieser Sicherungen.

**Nicht in der Datei**, nur in den 30 Tagen von Cloudflare: der Kummerkasten und die ausgefüllten Listen der Fahrten (Ernährung, Notfallkontakt, Einverständnisse …), weil sie zu vertraulich für Drive sind, dazu Passwörter und alles aus dem Übebereich. Eine Wiederherstellung lässt sie, wie sie sind. In einer neuen Datenbank setzt jede·r ein neues Passwort. Vom Fotoalbum sind die Angaben in der Datei, die Bilder nicht. Dateien von vor Weihnachten 2026 haben auch Fahrten, Umfragen, Dienste, Leihinstrumente, Elternmitteilungen, Karten und Fotoerlaubnis noch nicht.

**Ausprobieren, ohne die App anzufassen:** `node scripts/test-restore.mjs <Datei>` spielt eine Sicherung in eine leere Wegwerf-Datenbank auf dem eigenen Rechner ein und vergleicht sie mit der Datei. Am besten einmal im Jahr und nach größeren Umbauten. Die Datei enthält Namen und Adressen: danach löschen, auch aus dem Papierkorb.

### Zweite Sicherung außerhalb

Fällt das Google-Konto oder das Cloudflare-Konto des Orchesters weg, hilft eine Kopie, die von beiden nicht abhängt: die Daten (dieselben wie in der Datei in Drive), alle Noten und alle Fotos. Alle 30 Tage beginnt eine Runde und kopiert nur, was sich geändert hat; die erste dauert ein paar Tage. Was in der App gelöscht wird, verschwindet nach etwa zwei Monaten auch aus der Kopie, und die Daten bleiben in den Ständen der letzten drei Runden. Unter **Status** steht, wann die letzte Kopie fertig war. Ist sie älter als 40 Tage, bekommen die Personen in `MAINTAINERS` eine Nachricht.

**Alles ist verschlüsselt, bevor es die App verlässt.** Die App kann die Kopie nur schreiben. Lesen kann sie nur, wer den Wiederherstellungsschlüssel hat.

**Einschalten:**

1. Einen Speicher mit S3-Schnittstelle anlegen, am besten in der EU und **nicht** mit dem Google-Konto des Orchesters angemeldet, z. B. Backblaze B2, Hetzner Object Storage oder ein eigenes NAS mit MinIO. Darin einen privaten Bucket und einen Zugangsschlüssel nur für diesen Bucket (lesen, schreiben, löschen).
2. `node scripts/outside-copy.mjs keys` erzeugt zwei Schlüssel. Den **Wiederherstellungsschlüssel** ausdrucken und bei zwei Personen aufbewahren, nicht in Drive und nicht in der App. Geht er verloren, kann niemand mehr die Kopie lesen.
3. Mit `pnpm secret <Name>` setzen: `COPY_URL` (Adresse mit Bucket, z. B. `https://s3.eu-central-003.backblazeb2.com/mein-bucket`), `COPY_REGION` (z. B. `eu-central-003`), `COPY_KEY_ID`, `COPY_KEY_SECRET` und `COPY_PUBLIC_KEY` (der andere Schlüssel aus Schritt 2).
4. Den Anbieter in der Datenschutzerklärung nennen und den Vertrag zur Auftragsverarbeitung abschließen.
5. Unter **Status → Hintergrundaufgaben → Kopie außerhalb** starten. Danach geht es von selbst weiter.
6. Ist die erste Kopie fertig, einmal das Zurückholen ausprobieren.

**Ausschalten:** die fünf Werte wieder löschen. Die Kopie im Speicher bleibt, bis ihr sie dort löscht.

**Zurückholen**, ohne App, Google und Cloudflare: Auf einem Rechner mit Node (ab 22.18) und diesem Repository holt `node scripts/outside-copy.mjs fetch <Ordner>` alles und entschlüsselt es; `node scripts/test-restore.mjs <Ordner>` prüft die Daten und einige Noten und Fotos. Dann:

- `daten.json` unter **Einstellungen → Daten** einspielen,
- den Ordner `Noten` nach Google Drive hochladen und als Archivordner einstellen,
- den Inhalt von `Fotos` unverändert in den R2-Bucket der App kopieren, z. B. mit [rclone](https://rclone.org/s3/#cloudflare-r2).

Der Ordner enthält Namen und Adressen: danach löschen, auch aus dem Papierkorb.

## Datenschutz

- **Auskunft:** Jedes Mitglied lädt seine Daten im **Profil** selbst herunter.
- **Löschung:** beim Mitglied **Alle Daten löschen …**. Die App zeigt vorher, was gelöscht wird und was ohne Namen stehen bleibt. Das lässt sich nicht rückgängig machen. In älteren Sicherungen stehen die Daten noch, bis diese ablaufen; spielst du eine davon ein, lösch noch einmal.
- **Aufbewahrung:** Unter **Einstellungen** legst du fest, nach wie vielen Saisons die Namen bei Zu- und Absagen und Anwesenheit verschwinden. Ohne Angabe bleiben sie stehen.
- **Fotoerlaubnis:** wer auf Bildern zu sehen sein darf.

## Wenn etwas klemmt

| Problem | Zuerst prüfen |
|---|---|
| Jemand kommt nicht hinein | Steht die Adresse in **Mitglieder**, auch unter **Weitere Adressen**? |
| Ein Mitglied sieht keine Noten | Ist ein Instrument eingetragen? Erkennt die App den Dateinamen? |
| Neue Noten fehlen | **Status → Archiv neu einlesen**; sonst dauert es bis zu zehn Minuten |
| Ein Konzert fehlt | Erkennt die App den Kalendertitel als Konzert? Siehe [[Configuration]] |
| Es kommen keine E-Mails | **Status:** Ist das E-Mail-Konto noch verbunden? |
