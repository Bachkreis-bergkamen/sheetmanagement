import type { LegalContext, LegalSection } from './legal.de.ts';

/**
 * Privacy notice and terms of use in English (#124), describing the same app as legal.de.ts.
 * A template, not legal advice: each orchestra should check it for its own situation and country.
 */
export const legal = {
	updated: 'As of December 2026',

	privacy: {
		title: 'Privacy notice',
		lead: (c: LegalContext) =>
			`${c.name} runs this web app for its own members: music, concerts and programmes in one place. This page says which personal data it processes.`,
		sections: (_c: LegalContext): LegalSection[] => [
			{
				heading: 'Signing in',
				paragraphs: [
					'To sign in, the app sends you to Google. After signing in, the app receives your name and verified email address from Google. It receives no password and no access to the contents of your Google account. If the orchestra has set up another sign-in service, such as the school’s, the same goes for it.',
					'If you set a password, the app stores only a checksum it can’t be read from, together with your email address.',
					'The app uses them to check whether you are a member of the orchestra and what you may do in the app. The legal basis is Art. 6(1)(b) GDPR (membership) and Art. 6(1)(f) GDPR (legitimate interest in protected access).'
				]
			},
			{
				heading: 'Member list',
				paragraphs: [
					`For managing access there is a member list in the app’s database at Cloudflare (D1). It is kept by the people who may approve members (e.g. the committee).`
				],
				list: [
					'Members: email address and any other addresses you sign in with, name, instruments, orchestras, status (active, paused with a date, inactive), groups and roles (e.g. “Committee”) and the rights given; for parents also which children belong to them. You can change your name, instruments, orchestras and status yourself on your profile.',
					'Access by link: for members without a Google account, an admin can create a personal sign-in link. Only a version number is stored for it; a new link makes the old one invalid.',
					'Access requests: email address, name and date of the request; if you sign up with a group link, also instruments, orchestras and a checksum of your password that it can’t be read from. They are deleted once the request is decided.',
					'Member data is deleted when you leave or ask for it.'
				]
			},
			{
				heading: 'Reports and wishes',
				paragraphs: [
					`When you report a problem with music or enter a wish, the app saves your text with your name, email address and the date in the database. When you give a wish a “+1”, your email address is saved with the wish so that everyone counts only once.`,
					`All members see reports and wishes, but not who wrote them or gave “+1”. Only the people who deal with reports or manage members see that, so they can ask back. Reports about a file can also appear as a comment on the file in Google Drive, without your name. The legal basis is Art. 6(1)(f) GDPR (legitimate interest in improving the music and the app together). Your entries are deleted on request.`
				]
			},
			{
				heading: 'Saying yes or no',
				paragraphs: [
					"When you say yes or no to a rehearsal or concert, the app saves your answer with name, email address, date, the instrument for that date and your comment in the database. All members only see how many said yes per part; who answered what, and the comments, are seen only by people with the right to (e.g. conductor and organisers). The legal basis is Art. 6(1)(b) GDPR (the club's rehearsals). You can withdraw your answer at any time."
				]
			},
			{
				heading: 'Calendar link',
				paragraphs: [
					'On your profile you can create a personal calendar link for your calendar app to subscribe to. It contains the dates of your orchestras, your own answer and what is rehearsed. Only a version number is stored for it. Whoever has the link sees these details; “Create new link” or “Block link” makes the old one invalid at once.'
				]
			},
			{
				heading: 'Notifications',
				paragraphs: [
					"On your profile you can allow notifications for a device. The app then reminds you of rehearsals and concerts in the next few days that you haven't answered yet, of a concert you said yes to on the day before, of your duties and of returning an instrument you borrowed, and tells you when a date you answered with yes or maybe moves or is called off. People who look after rented music or lent instruments are reminded of return dates, people who deal with reports or wishes hear of new ones, and people who run the app hear of problems. Nothing is sent at night.",
					"For this the app stores the address your browser assigns for notifications, two keys for encryption and your email address, plus which reminder went to whom, so nobody gets one twice. The messages are delivered encrypted through your browser's service (Google for Chrome and Android, Apple for Safari and iPhone, Mozilla for Firefox), which can't read them.",
					'The legal basis is your consent (Art. 6(1)(a) GDPR). “Turn off” or signing out deletes the device at once; records of sent reminders are deleted after a year.'
				]
			},
			{
				heading: 'Email',
				paragraphs: [
					"If the orchestra has connected an email account, you can ask for a sign-in link on the sign-in page; it works for 15 minutes and is only sent to addresses on the member list. Anyone who hasn't allowed notifications on any device gets the same reminders by email, with links to answer straight away.",
					"The emails are sent through Gmail from the orchestra's Google account (Google Ireland Ltd.); Google processes your email address and the message for this. The app stores nothing more for it: links are signed and kept nowhere. So that the sign-in page can't be misused, the app counts for an hour how often a link was asked for per address and per IP address (in the database at Cloudflare).",
					"The legal basis is Art. 6(1)(b) GDPR (the club's rehearsals). You can turn email reminders off on your profile at any time; the app keeps that until you turn them on again."
				]
			},
			{
				heading: 'Practice time',
				paragraphs: [
					"On your profile you can turn on “Record practice time”. The app then counts how long a part of your instrument from “My parts” is open and visible in the app, and stores your email address, the date and the seconds per day in the database. Which part you had open isn't part of the time.",
					'What you draw in a part while practising is stored with your email address, the part and the page in the same database, so it is there when you open the part again.',
					'Only you can see either: not the admins, not other members, not in any report. Only when you share your notes in a part with your section do those who play that part see a copy and can take them over; “Stop sharing” ends the offer, and what they took over stays with them. The legal basis is your consent (Art. 6(1)(a) GDPR). “Stop recording” stops counting; “Delete recorded time” and “Delete all notes” on your profile delete everything at once.',
					'Your progress in the practice area (which exercises you know how well, how much you practised on which day, your settings, badges and your note after the daily round) is stored in your browser and, with your email address, in the same database, so you can carry on on any of your devices. Only you can see it too, as long as you share nothing; the microphone and what it hears never leave your device, unless you record a passage yourself and share it (see below). The legal basis is Art. 6(1)(b) GDPR (the exercises you use). “Delete progress” in the practice area deletes it everywhere.',
					'Pieces you put on your practice list are stored with your email address in the same database until you take them off. Only you can see the list.',
					'If you plant your practice tree in the orchestra’s forest, your practice time counts towards the shared total, and the others see one more tree there, without a name or a number. You can take it out again at any time.',
					'If you share a section recording (a passage you record yourself with the microphone), the app keeps the recording in Cloudflare’s file storage (R2) and, with it, your email address, the part, your label and the date in the database. The members who play that part and the librarians can hear it; your name is shown with it. The legal basis is your consent (Art. 6(1)(a) GDPR); you can delete it at any time.',
					'If you upload a part the library lacks, the file is kept in Cloudflare’s file storage (R2) until it has been checked; with it, the app saves your email address, the piece, the part, your note and the date in the database. Your device turns photos into a PDF before uploading, without location details. Until then only you and the librarians can open it. If it is taken, it goes into the library without your name; otherwise the file is deleted. The legal basis is Art. 6(1)(f) GDPR (legitimate interest in a complete library); you can withdraw it until it has been checked.',
					'If you ask for a piece to be rehearsed (“Please rehearse”), the app stores that with your email address and the passage you name. Whoever plans the rehearsals only sees numbers and no names, and the instrument and passages only once at least three from a section ask for the piece. Your request is deleted when you take it back, after a year at the latest.',
					'Under “Practising together” you can choose to share a daily summary: with your orchestra’s weekly board (first name and number of practice days), with the conductor and teachers, or with your parents (practice days, minutes and share right per drill). For young members, the parents must agree to the board and the conductor; the app stores who agreed. The legal basis is your consent (Art. 6(1)(a) GDPR). Turning everything off deletes what was shared.'
				]
			},
			{
				heading: 'Attendance at rehearsals',
				paragraphs: [
					"After a rehearsal, people with the right “Take attendance” (e.g. conductor and organisers) can enter who was there. Only the date, name, email address and whether you were present are saved, in the database. From this the app shows how many rehearsals before a concert you attended.",
					'Only you and the people with this right see it, not the other members. The legal basis is Art. 6(1)(b) GDPR (the club’s rehearsals). The entries are deleted when you leave or ask for it.'
				]
			},
			{
				heading: 'Concert tours and rehearsal trips',
				paragraphs: [
					'If the orchestra plans trips in the app: when you sign up for a trip, the app saves your name, your email address, what you come along as, whether you arrive later or leave early, your note to the organisers and when you signed up, in the database. For young members it also saves which parent confirmed the sign-up.',
					'Who comes along (name and role) is seen by everyone signed up for the trip and by the parents of children signed up. Your note, the waiting list and those who declined are seen only by the trip’s organisers. Please put no health details into the note; there is a separate list with explicit consent for that. The legal basis is Art. 6(1)(b) GDPR (the club’s trips). Sign-ups are deleted with the trip, at once with “Delete member”, and are part of “Download my data”.',
					'For a trip the organisers can set up lists: the instruments you take along (with owner, value, insurance and, if you like, serial number, for the insurer and customs), diet, allergies and medication, room and bus wishes, an emergency contact, whether you have a valid ID (only yes or no, no numbers), consents (photos, travelling alone, for young members free time without a carer) and the trip’s own questions. Each list says who sees it when you fill it in: instruments, wishes, ID and questions only the organisers; diet, emergency contact and consents also the carers on the trip. The kitchen gets numbers without names; names only for severe allergies and special notes. Parents give the consents for young members.',
					'To organise the trip the app also saves which room or host family you sleep in, which coach, car or flight you take there and back, your fee (usual, reduced or your own amount) and whether and when you paid, and what you ticked off on the packing list. The organisers assign rooms and vehicles; they and the trip’s carers can see who is where, and you see your room with the names of the others in it and your ride. Fees and payments are seen only by the organisers, your packing list only by you (the organisers see only how many have packed everything). A host family is kept with the name and note the organisers enter. These details stay with the trip until you are removed from it or your account is erased.',
					'Allergies and medication are health data (Art. 9 GDPR). The app stores them only with your explicit consent, given anew for each trip and revocable at any time (Art. 9(2)(a) GDPR). For the other lists the legal basis is Art. 6(1)(b) GDPR. All lists of a trip are deleted four weeks after it ends; the trip, its plan and the sign-ups stay. Only what you tick with “Keep for the next trip” stays saved for you until you untick it, health details never without that tick. Your instruments stay saved until you remove them. Everything is part of “Download my data” and is deleted with “Delete member”.',
					'For each trip the app shows where it goes: each place’s address, country and flag, a globe, and a photo of a sight there. For that the app sends only the trip’s place names to OpenStreetMap (Nominatim), Wikidata and Wikimedia Commons, and the country code to flagcdn.com, never anything about members. What it finds it keeps with the trip and serves itself; your browser doesn’t ask these services, so they don’t learn your address.'
				]
			},
			{
				heading: 'Duties and shared rides',
				paragraphs: [
					'If the orchestra organises duties in the app: when you take a duty or the organisers put you down for one, the app saves your name, your email address, the date and whether you are looking for someone to take over. When you offer or look for a ride, the place you start from, the free seats and your note are added.',
					'Names, rides and notes are seen by all members and by parents with access to the app, so only write in the note what everyone may read. Only the people who organise the duties see who took how many. The legal basis is Art. 6(1)(b) GDPR (the club’s concerts). You can take your name off until the date; after that the entries stay until you leave or ask to be deleted.'
				]
			},
			{
				heading: 'Instrument loans',
				paragraphs: [
					'When you borrow one of the orchestra’s instruments, the app saves your name, your email address, which instrument you have, when you got it, when it is due back, when it came back, its condition at handover and return, and when you confirmed that you received it. Photos show the condition of the instrument.',
					'Only you and the people who manage the instruments see this. The legal basis is Art. 6(1)(b) GDPR (the loan). After the return, the entry stays as part of the instrument’s history; when your data is deleted, it loses your name.'
				]
			},
			{
				heading: 'Photos and videos',
				paragraphs: [
					'On your profile you can say whether you may appear in the orchestra’s photos and videos; for young members the parents decide. The app saves the answer, who gave it and when. No answer counts as no. The answers are seen by the people who may also see sign-ups. The legal basis is your consent (Art. 6(1)(a) GDPR), which you can change on your profile at any time.',
					'If the orchestra uses the photo album: with photos, recordings and comments you add, the app saves your name, your email address and the date. The images are kept in Cloudflare’s file storage (R2); your device removes location details before uploading. Photos and recordings appear only once approved, and only to signed-in members. The people in charge can approve single photos for the orchestra’s website, then without your name as the sender.',
					'Recordings are unlisted YouTube videos. Your browser connects to YouTube only when you play one; Google’s privacy policy applies then. The legal basis for the album is Art. 6(1)(f) GDPR (legitimate interest in shared memories). If you are in a photo and don’t want to be, write to the contact address above and it will be removed. When your data is deleted, your comments go too; photos and recordings you added stay without your name.'
				]
			},
			{
				heading: 'Suggestion box',
				paragraphs: [
					'If the orchestra uses the suggestion box: what you write there is saved without your name and email address, unless you choose to send your name. So that you get replies, the message carries a mark the app works out from your address and a secret key. Only the people you address it to can read it.',
					'For replies, the name and email address of the person replying are saved. The legal basis is Art. 6(1)(f) GDPR (legitimate interest in worries being heard). Your messages stay until your data is deleted.'
				]
			},
			{
				heading: 'Ticket reservations',
				paragraphs: [
					'If the orchestra gives out concert tickets through the app: people who reserve tickets or are given a free one need not be members. The app saves name, email address (if given), tickets and price and, at the door, when a ticket was shown. Tickets are paid for at the box office; the app stores no payment details. The legal basis is Art. 6(1)(b) GDPR (the reservation). Everything is deleted 30 days after the concert.'
				]
			},
			{
				heading: 'Messages through the website',
				paragraphs: [
					'If the orchestra’s website sends its forms through the app: the app passes name, email address and message on to the orchestra or its club by email through Gmail (Google Ireland Ltd.) and does not store the message. If you ask there whether you can play along, it stores your name, email address, instrument and the orchestra you asked for, so your request isn’t forgotten. Only people who manage members see that; it is deleted as soon as you get an invitation, after 60 days at the latest. The invitation holds your name, email address and instrument until you use it, for 14 days at most. Bank details from a membership form only pass through the app in a password-encrypted PDF, which it can’t open. Against misuse it counts for about a day how many messages came from an email address and an IP address. The legal basis is Art. 6(1)(b) GDPR (your request) and Art. 6(1)(f) GDPR (protection against misuse).',
					'If you sign up for concert emails there, the app stores your email address, the language and when you confirmed it. You get one email through Gmail before each concert. The legal basis is your consent (Art. 6(1)(a) GDPR). The link in every email withdraws it, and the address is deleted at once. An address nobody confirms is deleted after a week.',
					'If you send a story there, the app stores the year, the text and, if given, your name and your picture. Until it is approved, only people who approve photos see it. After that it is public on the website. The legal basis is your consent (Art. 6(1)(a) GDPR). To withdraw it, just send a message, and the story is deleted.'
				]
			},
			{
				heading: 'Connected apps',
				paragraphs: [
					'If the orchestra allows it, you can connect an AI assistant such as Claude to your account. It can then read everything you can see in the app yourself, including other members’ data, and, if you agree, act in your name. What it reads goes to its provider, whose privacy policy applies there.',
					'For this the app stores your email address, the name and address of the connected app, its rights, when you connected and last used it, and a checksum of its key. The legal basis is your consent (Art. 6(1)(a) GDPR). “Disconnect” on your profile ends the connection at once; after 90 days without use it is deleted.'
				]
			},
			{
				heading: 'Notes on pieces and rehearsals',
				paragraphs: [
					"People who plan programmes can add notes from rehearsals to pieces (e.g. cuts or bowings) and, after a rehearsal, a note on what was rehearsed. The text, the name of the person who wrote it and the date are saved in the database. Every member sees them. The legal basis is Art. 6(1)(b) GDPR (the club’s rehearsals)."
				]
			},
			{
				heading: 'Looking up details of pieces',
				paragraphs: [
					'Whoever keeps details of pieces can search for the work on Wikidata (Wikimedia Foundation, USA) at the press of a button. Your browser then sends the title of the piece and the composer entered to Wikidata; as with every page visit, Wikimedia learns your IP address. No data about you or other members is sent. The Wikimedia Foundation’s privacy policy applies (foundation.wikimedia.org/wiki/Policy:Privacy_policy).',
					'“Read from the music” reads the text of a PDF’s first pages in your browser only and takes nothing but composer, arranger and catalogue number from it. “Search for a recording on YouTube” opens the YouTube search in a new window; Google’s privacy policy applies there. “Duration from the video” asks YouTube for the length of the linked video from the app’s server; only the video ID is sent. The app’s server also searches YouTube for fitting recordings; only the title, composer and arranger of the piece are sent. Your browser connects to YouTube only when you listen to one of them.',
					"On a piece's page the app shows a picture of the composer, or of whoever sings the piece, from Wikimedia Commons when there is one that's free to use. The app's server fetches the image from Wikidata and Wikimedia Commons; your device doesn't contact Wikimedia, and only the name entered for the piece is sent."
				]
			},
			{
				heading: 'Cookies and storage in the browser',
				paragraphs: [
					'The app only uses cookies that are strictly necessary, no analytics, tracking or advertising cookies. They need no consent.'
				],
				list: [
					'“session”: keeps you signed in. Contains your name and email address, is protected against changes and expires after 30 days, or at once when you sign out.',
					'“oauth_state”: protects sign-in against misuse and is deleted after 10 minutes at most.',
					'“oidc_state”: the same for another sign-in service.',
					'“konten”: only if you use several accounts on one device; keeps them signed in so you can switch. Contains the same as “session” and expires after 30 days.',
					'“tour_seen”: remembers that you already know the tour of the app. Contains a checksum of your email address and expires after 30 days.',
					'“instrument”: remembers on “My parts” which instrument you play when you aren’t signed in. Expires after a year.',
					'“konzerte-ansicht”: remembers whether you want to see the calendar as a list or a month. Expires after a year.',
					'Your browser’s storage (localStorage) remembers how you set up the app, such as colour scheme and text size, and which pieces and concerts you last opened from the quick search and which passages of a recording you remembered and what you ticked off as packed for a concert. This never leaves your browser. Parts you save for offline use are kept in your browser too. Music of your own that you add, and your marks in it, is only there, also after signing out, until you delete it; when you search IMSLP for it, the app’s server asks there, without your name. Sign-ups and practice time from while you had no connection wait there until your device is back online.'
				]
			},
			{
				heading: 'Page views',
				paragraphs: [
					'So that the app can become simpler, it counts how often each kind of page is opened, such as “piece” or “calendar”, per day and separately for members and organisers, and how fast it loads on phones and computers. Only these numbers are stored: not who opened the page, not which piece or date, no IP address and no cookie. Only admins see the numbers, and they are deleted after 180 days. As nobody can be identified from them, they are not personal data.',
					'When an error occurs, the app keeps the error message and the kind of page, without names and addresses. If it does not happen again for 30 days, the entry is deleted.'
				]
			},
			{
				heading: 'Hosting at Cloudflare',
				paragraphs: [
					'The app runs at Cloudflare (Cloudflare, Inc., USA, with data centres worldwide). For every visit, your IP address, the time and the address visited are processed to deliver the page and protect it from attacks (Art. 6(1)(f) GDPR). Cloudflare is certified under the EU-US Data Privacy Framework.',
					'The app’s database (Cloudflare D1) is kept there too. It holds everything the app stores about you, unless these sections name another place.',
					'Stand-ins (if the orchestra adds them): if you help out at a concert without being a member, the app stores your name, instrument and part for the seating plan. People who see the sign-ups see it. A personal link shows you this concert, its rehearsals, the programme and your parts without signing in. It ends with the day of the concert; the day after, the app deletes the details. The link can be blocked at any time.',
					'Date polls (if the orchestra uses them): polls and answers – your name, email address, answers and comment – are stored by the app in the database. Only the groups a poll is meant for and those who plan dates see them, and they’re gone when the poll is deleted. When a member suggests a sectional, the members of that section and those who plan dates see it; the app deletes the suggestion and its answers 30 days after the last date. Whoever runs a poll can send you a personal link to answer without signing in; it contains your email address and works for that poll only.'
				]
			},
			{
				heading: 'Music and dates at Google',
				paragraphs: [
					`Music and dates are kept in the orchestra's Google Drive and Google Calendar. The app reads them with a technical account of its own. When you open music, it opens directly at Google, signed in with your own Google account. Google’s privacy policy applies (policies.google.com/privacy). Google is certified under the EU-US Data Privacy Framework.`
				]
			},
			{
				heading: 'Where your data is kept, and for how long',
				paragraphs: ['An overview of the sections above:'],
				list: [
					'The database at Cloudflare (D1), what the orchestra maintains: member list, rights, access requests, sign-ups, attendance, reports, wishes, notes on pieces and rehearsals, assigned parts, duties, instrument loans, photo consent and details in the photo album. Until you leave or ask to be deleted; access requests only until they are decided. If the orchestra sets a retention period, sign-ups and attendance lose your name after that many seasons.',
					'The same database, what the app stores for you: the checksum of your password, devices for notifications (until you turn them off), reminders sent (one year), whether you unsubscribed from emails and finished the tour, practice time, practice list, rehearsal requests (one year at most), progress in the practice room and marks in parts (until you delete them), messages in the suggestion box (until your data is deleted), buddies (until 120 days after they began, your offer until you take it back), connected apps (until you disconnect them or don’t use them for 90 days), date polls (until the poll is deleted), lists for trips (until four weeks after the trip), ticket reservations (until 30 days after the concert), and counters against misuse of the sign-in (one day).',
					'File storage at Cloudflare (R2): the photo album’s images, photos of lent instruments and shared section recordings, until they are removed; uploaded parts until they have been checked (who uploaded what stays in the database for about half a year).',
					'Google Drive and Google Calendar: the music and the dates. They hold no data about you; comments on reported files appear without your name.',
					'Backups: if the orchestra has set them up, the app puts a weekly copy of the member list and the other data the orchestra maintains, and of date polls, trips and ticket reservations, into a Google Drive folder meant for the admins only. It leaves out your password, the suggestion box, practice times and what you enter in a trip’s lists (diet, medicines, emergency contact and so on). The last eight are kept, older ones go to the bin. Cloudflare can also restore the database as it was up to 30 days ago. Deleted data therefore takes some weeks to disappear from the backups too.',
					'A cache at Cloudflare (KV): short-lived copies of the music library and calendar, so pages load fast. They are replaced all the time.',
					'Your browser: the cookies and settings from the section “Cookies and storage in the browser”.',
					'After a deletion, entries that also count for others (sign-ups, attendance, “+1”, answers in date polls, instrument loans, photos in the album) stay without name and email address, so counts and season reports stay right. Nobody can link them to you any more.'
				]
			},
			{
				heading: 'Your rights',
				paragraphs: [
					'You have the right of access, rectification, erasure, restriction of processing and data portability, and the right to object to processing (Art. 15 to 21 GDPR). Please write to the contact address above.',
					'What the app keeps about you, you can download yourself at any time, under “Download my data” in your profile. It also contains your messages in the suggestion box, so please keep the file where only you can read it. If you ask to be deleted, the administrators delete everything in one step with “Delete all data”, after seeing what goes.',
					'You can also complain to a data protection supervisory authority (Art. 77 GDPR).'
				]
			}
		]
	},

	terms: {
		title: 'Terms of use',
		lead: (c: LegalContext) => `${c.name} provides this web app to its own members free of charge.`,
		sections: (_c: LegalContext): LegalSection[] => [
			{
				heading: 'Who may use the app',
				paragraphs: [
					`The app is only for members of the orchestra. Access is approved by the people responsible for it. Only sign in with your own Google account and don't pass your access on.`
				]
			},
			{
				heading: 'Music and copyright',
				paragraphs: [
					`Much of the music is protected by copyright or licensed for the orchestra only. Use it only for the orchestra's rehearsals and performances and for practising for them.`
				],
				list: [
					"Don't pass music on to people outside the orchestra.",
					"Don't publish or share it on the internet, including messengers and social networks."
				]
			},
			{
				heading: 'Content',
				paragraphs: [
					'Programmes, dates and details of pieces are kept by members and can contain mistakes. What the musical director and the committee agree on is binding.'
				]
			},
			{
				heading: 'Availability and changes',
				paragraphs: [
					'There is no claim that the app is available at all times. It can be changed or discontinued. Access ends when you leave the orchestra and can be withdrawn for breaches of these terms.'
				]
			}
		]
	}
};
