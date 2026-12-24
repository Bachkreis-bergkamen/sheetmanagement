# Sheetmanagement wiki

Sheetmanagement is a free web app for orchestras and ensembles: the **sheet music library**, **rehearsals**, **concerts** and **programmes** in one place. It sits on top of what many ensembles already use:

- **Google Drive**: one folder per piece, one PDF per part
- **Google Calendar**: rehearsals and concerts

Which pieces were played when and where, members and rights live in the app's own database (Cloudflare D1).

Drive and Calendar stay fully usable on their own. The app reads them and adds one combined view, made for members on their phones.

![The overview page](https://raw.githubusercontent.com/Bachkreis-bergkamen/sheetmanagement/main/docs/screenshots/overview.png)

## Anleitungen auf Deutsch

| Ich bin … | Seite |
|---|---|
| Mitglied | [[Für Mitglieder\|Mitglieder]]: anmelden, zusagen, Noten, offline |
| Notenwart, Dirigat oder Orga | [[Für Notenwart und Orga\|Notenwart-und-Orga]]: Noten, Programme, Proben, Konzerte |
| Admin | [[Für Admins\|Admins]]: Mitglieder, Rechte, Status, Sicherung, Datenschutz |

## Start here

| I want to … | Read |
|---|---|
| see what it does | [[Features]], or the [live demo](https://noten-demo.bachkreis.workers.dev) |
| try it on my computer | [[Demo]] |
| run it for my orchestra | [[Deploying]], then [[Configuration]] |
| know how it works on phones | [[Phone and offline\|Phone-and-offline]] |
| build on its data (website, calendar) | [[HTTP API\|API]] |
| connect Claude or another AI assistant | [[MCP server\|MCP]] |
| find an answer | [[FAQ]] |
| help build it | [[Architecture]] and [CONTRIBUTING.md](https://github.com/Bachkreis-bergkamen/sheetmanagement/blob/main/CONTRIBUTING.md) |

> These pages are kept in the repository under `docs/wiki/` and published here on every merge. To change one, edit it there and open a pull request.
