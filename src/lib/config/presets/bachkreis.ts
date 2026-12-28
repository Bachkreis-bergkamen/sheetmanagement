import type { Instrument, OrchestraConfig } from '../types.ts';

const CYMBALS = ['Crash-Becken', 'Ride-Becken', 'China-Becken', 'Hängendes Becken', 'Hi-Hat', 'Fingerzimbeln'];
const SMALL_PERCUSSION = [
	'Triangel', 'Tomtoms', 'Konzerttoms', 'Rototoms', 'Bongos', 'Congas', 'Djembe', 'Kuhglocke', 'Amboss', 'Claves', 'Holzblock', 'Tempelblocks',
	'Güiro', 'Maracas', 'Shaker', 'Regenmacher', 'Ratsche', 'Peitsche', 'Vibraslap', 'Flexaton', 'Schellen', 'Windspiel', 'Mark Tree',
	'Agogo Bells', 'Brake Drum', 'Steel Drums', 'Klatschen', 'Schnipsen', 'Stampfen', 'Body Percussion', 'Pfeife', 'Sandblocks', 'Sandpapier',
	'Schreibmaschine', 'Glocken', 'Handglocken', 'Glockenbaum', 'Bambus-Windspiel', 'Glas-Windspiel', 'Muschel-Windspiel',
	'Weingläser', 'Klangschalen'
];
/** The mallet instruments. */
const MALLETS = ['Glockenspiel', 'Xylophon', 'Marimba', 'Vibraphon', 'Röhrenglocken', 'Crotales'];
/**
 * What a generic percussion part ("Percussion I: Triangel & Becken") may hold, the usual ones of
 * an orchestra first: the editor offers those and folds the rest away.
 */
const PERCUSSION_PARTS = [
	'Becken', 'Bass Drum', 'Snare Drum', 'Triangel', 'Tamburin', 'Glockenspiel', 'Xylophon', 'Tamtam', 'Röhrenglocken',
	'Hängendes Becken', 'Drumset', 'Trommel', ...CYMBALS.filter((cymbal) => cymbal !== 'Hängendes Becken'),
	...SMALL_PERCUSSION.filter((small) => small !== 'Triangel'), 'Marimba', 'Vibraphon', 'Crotales', 'Mallet Percussion'
];
/**
 * What a mallet part ("Mallet Percussion I: Xylophon & Pauke") may hold: the mallets first, then
 * what its players often take on too (timpani, bells, chimes, tambourine), then the rest of the
 * percussion, folded away.
 */
const MALLET_PARTS = [
	...MALLETS, 'Pauke', 'Glocken', 'Windspiel', 'Tamburin',
	...PERCUSSION_PARTS.filter((name) => ![...MALLETS, 'Pauke', 'Glocken', 'Windspiel', 'Tamburin', 'Mallet Percussion'].includes(name))
];

/**
 * These used to be filed under "Percussion" and named "Percussion Triangle" and so on. Those
 * names still mean the instrument alone, not Percussion and the instrument.
 */
function withPercussionPrefix(instrument: Instrument): Instrument {
	if (![...SMALL_PERCUSSION, ...CYMBALS, 'Snare Drum'].includes(instrument.name)) return instrument;
	const words = [instrument.name, ...(instrument.aliases ?? [])];
	return { ...instrument, aliases: [...words.slice(1), ...words.map((word) => `Percussion ${word}`)] };
}

/**
 * Example preset: a German amateur symphony orchestra whose Drive follows a naming
 * convention ("<Titel> - <Stimme>[ - FEHLT].pdf", "@" for scores) but still holds many
 * older files with English or abbreviated names ("Best_of_Bach-ViolinII.pdf").
 */
export const bachkreis: OrchestraConfig = {
	name: 'Bachkreis Ehemaligenorchester',
	shortName: 'Bachkreis',
	accent: '#e6b422',
	// A deeper, warmer gold than the derived shade, like the posters.
	accentLight: 'color-mix(in oklab, #e6b422 44%, #3a1f00)',
	// The yellow of the posters; the website's use the same (bachkreis-seite, src/lib/poster.ts).
	accentPrint: '#f3c50b',
	timeZone: 'Europe/Berlin',
	locale: 'de-DE',

	instruments: (
	[
		{ name: 'Partitur', family: 'partitur', common: true, aliases: ['Score', 'Full Score', 'Direktion', 'Dirigent', 'Conductor', 'Gesamtausgabe', 'Gesammtausgabe', 'Ges', 'Full Orchestra'] },
		// Reductions of the score: for rehearsals at the piano, or a strings-only setting.
		{ name: 'Klavierauszug', family: 'partitur', aliases: ['Klavier-Auszug', 'Klavierauszüge', 'Piano Reduction', 'Piano Score', 'Piano Conductor', 'Vocal Score'] },
		{ name: 'Streicherauszug', family: 'partitur', aliases: ['Streicher-Auszug', 'String Reduction', 'Strings Reduction', 'String Score'] },

		{ name: 'Blockflöte', family: 'holz', aliases: ['Recorder', 'Recorders'] },
		{ name: 'Tenor-Blockflöte', family: 'holz', aliases: ['Tenorblockflöte', 'Tenor Recorder'] },
		{ name: 'Piccolo', family: 'holz', common: true, aliases: ['Piccoloflöte', 'Picc'] },
		{ name: 'Flöte', family: 'holz', common: true, aliases: ['Flöten', 'Querflöte', 'Floete', 'Flute', 'Flutes'] },
		{ name: 'Altflöte', family: 'holz', aliases: ['Alto Flute', 'Alt-Flöte', 'Flauto contralto'] },
		{ name: 'Bassflöte', family: 'holz', aliases: ['Bass Flute', 'Bass-Flöte'] },
		{ name: 'Oboe', family: 'holz', common: true, aliases: ['Oboen', 'Oboes'] },
		{ name: 'Englischhorn', family: 'holz', aliases: ['English Horn', 'Cor Anglais'] },
		{ name: 'Heckelphon', family: 'holz', aliases: ['Heckelphone', 'Baritonoboe', 'Bariton-Oboe'] },
		{ name: 'Es-Klarinette', family: 'holz', aliases: ['Es Klarinette', 'Eb Clarinet', 'E-flat Clarinet', 'Kleine Klarinette'] },
		{ name: 'Klarinette', family: 'holz', keys: ['B', 'A', 'C'], common: true, aliases: ['Klarinetten', 'Clarinet', 'Clarinets', 'Clarinette', 'Clarinettes', 'Clarinett', 'Calarinet', 'Clari'] },
		{ name: 'Altklarinette', family: 'holz', aliases: ['Alto Clarinet', 'Alto Clarinets', 'Alt-Klarinette', 'Alt Klarinette', 'Alto Clari'] },
		{ name: 'Bassklarinette', family: 'holz', keys: ['B', 'A'], common: true, aliases: ['Bass Clarinet', 'Bass Clari', 'Bass Klarinette', 'Bassclarinet', 'Bassklarinet'] },
		{ name: 'Bassetthorn', family: 'holz', aliases: ['Basset Horn', 'Bassett Horn', 'Corno di Bassetto'] },
		{ name: 'Kontrabassklarinette', family: 'holz', aliases: ['Contrabass Clarinet', 'Kontrabass-Klarinette'] },
		{ name: 'Fagott', family: 'holz', common: true, aliases: ['Fagotte', 'Bassoon', 'Bassoons', 'Bassoonpdf', 'Basson', 'Bassons'] },
		{ name: 'Kontrafagott', family: 'holz', aliases: ['Contrabassoon', 'Contrafagotto', 'Double Bassoon', 'Kontra-Fagott'] },
		{ name: 'Sopran-Saxophon', family: 'holz', aliases: ['Sopransaxophon', 'Soprano Sax', 'Sopransax', 'Soprano Saxophone'] },
		{ name: 'Alt-Saxophon', family: 'holz', common: true, aliases: ['Altsaxophon', 'Alt Sax', 'Alto Sax', 'Alto Saxophone', 'Altsax', 'Alt Saxphone', 'Alt Saxophone', 'Alt Saxophon', 'Alto Saxophon'] },
		{ name: 'Tenor-Saxophon', family: 'holz', aliases: ['Tenorsaxophon', 'Tenor Sax', 'Tenor Saxophone', 'Tenorsax', 'Tenor Saxophon'] },
		{ name: 'Bariton-Saxophon', family: 'holz', aliases: ['Baritonsaxophon', 'Bari Sax', 'Baritone Sax', 'Baritonsax', 'Bariton Sax', 'Baritone Saxophone', 'Bariton Saxophon'] },
		{ name: 'Saxophon', family: 'holz', keys: ['Es', 'B'], aliases: ['Sax', 'Saxophone', 'Saxphone'] },
		{ name: 'Holz', family: 'holz', aliases: ['Holzbläser', 'Woodwinds'] },

		{ name: 'Horn', family: 'blech', keys: ['F', 'Es', 'E', 'D', 'C', 'B', 'hoch B'], common: true, aliases: ['Hörner', 'Waldhorn', 'French Horn', 'Horns'] },
		{ name: 'Wagnertuba', family: 'blech', keys: ['B', 'F'], aliases: ['Wagnertuben', 'Wagner-Tuba', 'Wagner Tuba', 'Wagner Tubas', 'Wagner Tuben', 'Wagnerhorn', 'Wagnerhörner'] },
		{ name: 'Trompete', family: 'blech', keys: ['B', 'C', 'D', 'Es', 'E', 'F'], common: true, aliases: ['Trompeten', 'Trumpet', 'Trumpets'] },
		{ name: 'Kornett', family: 'blech', keys: ['B', 'A', 'Es'], aliases: ['Kornette', 'Cornet', 'Cornets', 'Cornetto'] },
		{ name: 'Flügelhorn', family: 'blech', aliases: ['Flugelhorn', 'Fluegelhorn', 'Flicorno'] },
		{ name: 'Basstrompete', family: 'blech', keys: ['C', 'B', 'Es'], aliases: ['Bass Trumpet', 'Bass-Trompete'] },
		{ name: 'Posaune', family: 'blech', keys: ['C', 'B'], common: true, aliases: ['Posaunen', 'Trombone', 'Trombones', 'Tombone', 'Pos'] },
		{ name: 'Bassposaune', family: 'blech', aliases: ['Bass Trombone', 'Bass Posaune'] },
		{ name: 'Kontrabassposaune', family: 'blech', aliases: ['Contrabass Trombone', 'Kontrabass-Posaune'] },
		{ name: 'Tenorhorn', family: 'blech', keys: ['B', 'C'], aliases: ['Tenor Horn', 'Tenorhörner'] },
		{ name: 'Bariton', family: 'blech', keys: ['C', 'B'], aliases: ['Baritone', 'Euphonium'] },
		{ name: 'Tuba', family: 'blech', keys: ['C', 'F', 'Es', 'B'], common: true, aliases: ['Basstuba', 'Bass Tuba'] },
		{ name: 'Cimbasso', family: 'blech', aliases: ['Cimbassi'] },
		{ name: 'Sousaphon', family: 'blech', aliases: ['Sousaphone'] },
		{ name: 'Ophikleide', family: 'blech', aliases: ['Ophicleide', 'Ophikleiden'] },
		{ name: 'Blech', family: 'blech', aliases: ['Blechbläser', 'Brass'] },

		{ name: 'Pauke', family: 'schlagwerk', common: true, aliases: ['Pauken', 'Timpani', 'Timp', 'Timpano', 'Kettledrums'] },
		{ name: 'Schlagwerk', family: 'schlagwerk', common: true, aliases: ['Schlagzeug'], holds: PERCUSSION_PARTS },
		// The drum kit of pop and big band arrangements; German players say Drumset too (#317).
		{ name: 'Drumset', family: 'schlagwerk', aliases: ['Drum Set', 'Drum Kit', 'Drumkit', 'Drums'] },
		{
			name: 'Percussion',
			family: 'schlagwerk',
			aliases: ['Perc', 'Perkussion', 'Kleines Schlagwerk', 'Auxiliary Percussion', 'Auxiliary Perc', 'Aux Perc'],
			holds: PERCUSSION_PARTS,
			// Small percussion: no instrument of its own, but named, since a piece often has several.
			variants: ['Low Drum', 'Kastagnetten', 'Castanets', 'Cabasa', 'Timbales', 'Cajon']
		},
		// Small percussion with parts of its own.
		{ name: 'Triangel', family: 'schlagwerk', aliases: ['Triangle', 'Triangolo'] },
		// Snare and bass drum keep their English names in German too (#317); the German words still read.
		{ name: 'Snare Drum', family: 'schlagwerk', aliases: ['Kleine Trommel', 'Snare', 'Snaredrum', 'Side Drum'] },
		{ name: 'Tomtoms', family: 'schlagwerk', aliases: ['Tom-Toms', 'Tom Toms', 'Toms', 'Tom Drums'] },
		{ name: 'Konzerttoms', family: 'schlagwerk', aliases: ['Concert Toms', 'Konzert-Toms', 'Concert Tom'] },
		{ name: 'Rototoms', family: 'schlagwerk', aliases: ['Rototom', 'Roto Toms', 'Roto-Toms'] },
		{ name: 'Bongos', family: 'schlagwerk', aliases: ['Bongo'] },
		{ name: 'Congas', family: 'schlagwerk', aliases: ['Conga', 'Tumba'] },
		{ name: 'Djembe', family: 'schlagwerk', aliases: ['Djembé'] },
		{ name: 'Hi-Hat', family: 'schlagwerk', aliases: ['Hihat', 'Hi Hat'] },
		{ name: 'Crash-Becken', family: 'schlagwerk', aliases: ['Crash Cymbal', 'Crash Cymbals', 'Crashbecken'] },
		{ name: 'Ride-Becken', family: 'schlagwerk', aliases: ['Ride Cymbal', 'Ridebecken'] },
		{ name: 'China-Becken', family: 'schlagwerk', aliases: ['China Cymbal', 'Chinabecken'] },
		{ name: 'Hängendes Becken', family: 'schlagwerk', aliases: ['Suspended Cymbal', 'Sus Cymbal', 'Susp Cymbal', 'Freihängendes Becken'] },
		{ name: 'Fingerzimbeln', family: 'schlagwerk', aliases: ['Finger Cymbals', 'Zimbeln'] },
		{ name: 'Kuhglocke', family: 'schlagwerk', aliases: ['Cowbell', 'Cow Bell', 'Kuhglocken'] },
		{ name: 'Amboss', family: 'schlagwerk', aliases: ['Anvil', 'Amboß'] },
		{ name: 'Claves', family: 'schlagwerk', aliases: ['Klanghölzer'] },
		{ name: 'Holzblock', family: 'schlagwerk', aliases: ['Wood Block', 'Woodblock', 'Holzblocktrommel'] },
		{ name: 'Tempelblocks', family: 'schlagwerk', aliases: ['Temple Blocks', 'Temple Block', 'Tempelblock'] },
		{ name: 'Güiro', family: 'schlagwerk', aliases: ['Guiro'] },
		{ name: 'Maracas', family: 'schlagwerk', aliases: ['Rumbakugeln'] },
		{ name: 'Shaker', family: 'schlagwerk', aliases: ['Shakers', 'Egg Shaker'] },
		{ name: 'Regenmacher', family: 'schlagwerk', aliases: ['Rainstick', 'Rain Stick', 'Regenstab'] },
		{ name: 'Ratsche', family: 'schlagwerk', aliases: ['Ratchet'] },
		{ name: 'Peitsche', family: 'schlagwerk', aliases: ['Whip', 'Slapstick'] },
		{ name: 'Vibraslap', family: 'schlagwerk', aliases: ['Vibra Slap'] },
		{ name: 'Flexaton', family: 'schlagwerk', aliases: ['Flexatone'] },
		{ name: 'Schellen', family: 'schlagwerk', aliases: ['Sleigh Bells', 'Sleigh Bell', 'Schlittenglocken', 'Schellenkranz'] },
		{ name: 'Windspiel', family: 'schlagwerk', aliases: ['Wind Chimes', 'Windchimes', 'Wind Chime', 'Metal Chimes', 'Metal Wind Chimes'] },
		{ name: 'Bambus-Windspiel', family: 'schlagwerk', aliases: ['Bamboo Chimes', 'Bamboo Wind Chimes', 'Bambuswindspiel', 'Bambus Windspiel'] },
		{ name: 'Glas-Windspiel', family: 'schlagwerk', aliases: ['Glass Chimes', 'Glass Wind Chimes', 'Glaswindspiel', 'Glas Windspiel'] },
		{ name: 'Weingläser', family: 'schlagwerk', aliases: ['Wine Glasses', 'Wineglasses', 'Musical Glasses', 'Tuned Glasses', 'Glass Harp', 'Gläserharfe', 'Glasharfe', 'Singende Gläser', 'Gläser'] },
		{ name: 'Klangschalen', family: 'schlagwerk', aliases: ['Klangschale', 'Singing Bowls', 'Singing Bowl', 'Tibetan Bowls', 'Tibetische Klangschalen'] },
		{ name: 'Muschel-Windspiel', family: 'schlagwerk', aliases: ['Shell Chimes', 'Seashell Chimes', 'Muschelwindspiel', 'Muschel Windspiel'] },
		{ name: 'Mark Tree', family: 'schlagwerk', aliases: ['Marktree', 'Bar Chimes', 'Barchimes', 'Chimes Tree'] },
		// Real bells. "Bells" alone is the glockenspiel ("orchestra bells"), as in band scores.
		{ name: 'Glocken', family: 'schlagwerk', aliases: ['Glocke', 'Church Bells', 'Church Bell', 'Kirchenglocken', 'Kirchenglocke'] },
		{ name: 'Handglocken', family: 'schlagwerk', aliases: ['Handbells', 'Hand Bells', 'Handbell', 'Hand Bell', 'Handglocke'] },
		{ name: 'Glockenbaum', family: 'schlagwerk', aliases: ['Bell Tree', 'Belltree', 'Bell-Tree'] },
		{ name: 'Agogo Bells', family: 'schlagwerk', aliases: ['Agogo', 'Agogô', 'Agogo Bell'] },
		{ name: 'Brake Drum', family: 'schlagwerk', aliases: ['Brake Drums', 'Bremstrommel', 'Bremstrommeln', 'Automobile Brake Drum', 'Auto Brake Drum'] },
		{ name: 'Steel Drums', family: 'schlagwerk', aliases: ['Steel Drum', 'Steeldrum', 'Steeldrums', 'Steel Pan', 'Steelpan', 'Steel Pans', 'Steelpans'] },
		// Sounds made with the body, and things that aren't instruments at all.
		{ name: 'Klatschen', family: 'schlagwerk', aliases: ['Claps', 'Clap', 'Hand Claps', 'Handclaps', 'Händeklatschen', 'Klatscher'] },
		{ name: 'Schnipsen', family: 'schlagwerk', aliases: ['Snaps', 'Snap', 'Finger Snaps', 'Fingerschnipsen', 'Fingerschnippen'] },
		{ name: 'Stampfen', family: 'schlagwerk', aliases: ['Stomps', 'Stomp', 'Foot Stomps', 'Füßestampfen'] },
		{ name: 'Body Percussion', family: 'schlagwerk', aliases: ['Bodypercussion', 'Body Perc', 'Körperpercussion'] },
		{ name: 'Pfeife', family: 'schlagwerk', aliases: ['Whistle', 'Trillerpfeife', 'Signalpfeife', 'Police Whistle', 'Referee Whistle'] },
		{ name: 'Sandblocks', family: 'schlagwerk', aliases: ['Sand Blocks', 'Sand Block', 'Sandpapierblöcke', 'Sandblöcke'] },
		{ name: 'Sandpapier', family: 'schlagwerk', aliases: ['Sandpaper', 'Sand Paper', 'Schmirgelpapier'] },
		{ name: 'Schreibmaschine', family: 'schlagwerk', aliases: ['Typewriter'] },
		{
			name: 'Mallet Percussion',
			common: true,
			family: 'schlagwerk',
			aliases: ['Mallets', 'Mallet Perc', 'Mallett Percussion', 'Stabspiele'],
			// A part for several players like Percussion: "Mallet Percussion I: Xylophon & Glockenspiel".
			holds: MALLET_PARTS
		},
		{ name: 'Röhrenglocken', family: 'schlagwerk', aliases: ['Röhrenglocke', 'Tubular Bells', 'Tubular Bell', 'Chimes', 'Orchestra Chimes', 'Orchestral Chimes', 'Tubular Chimes', 'Campane', 'Campanelle tubolari'] },
		{ name: 'Crotales', family: 'schlagwerk', aliases: ['Crotale', 'Antike Zimbeln', 'Antique Cymbals', 'Cymbales antiques'] },
		{ name: 'Marimba', family: 'schlagwerk', aliases: ['Marimbaphon', 'Marimbafon', 'Marimbaphone'] },
		{ name: 'Vibraphon', family: 'schlagwerk', aliases: ['Vibraphone', 'Vibrafon', 'Vibes', 'Vibraharp'] },
		{ name: 'Glockenspiel', family: 'schlagwerk', aliases: ['Bells', 'Orchestra Bells', 'Orchestral Bells', 'Orchestra Bell', 'Glockenspiel Bells', 'Campanelli', 'Carillon'] },
		{ name: 'Xylophon', family: 'schlagwerk', aliases: ['Xylophone'] },
		{ name: 'Becken', family: 'schlagwerk', aliases: ['Cymbals', 'Cymbal', 'Piatti', 'Clash Cymbals', 'Beckenpaar'] },
		{ name: 'Bass Drum', family: 'schlagwerk', aliases: ['Große Trommel', 'Grosse Trommel', 'Gran Cassa', 'Gran Casa', 'Grancassa', 'Gran-Cassa', 'Bassdrum'] },
		{ name: 'Trommel', family: 'schlagwerk', aliases: ['Rührtrommel', 'Marschtrommel', 'Field Drum', 'Tenor Drum'] },
		{ name: 'Tamburin', family: 'schlagwerk', aliases: ['Tambourine', 'Tambourin'] },
		{ name: 'Tamtam', family: 'schlagwerk', aliases: ['Tam Tam', 'Gong'] },

		{ name: 'Cembalo', family: 'tasten', aliases: ['Harpsichord'] },
		{ name: 'Klavier', family: 'tasten', common: true, aliases: ['Piano', 'Pinao'] },
		{ name: 'Orgel', family: 'tasten', aliases: ['Organ'] },
		{ name: 'Synthesizer', family: 'tasten', common: true, aliases: ['Synth', 'Keyboard', 'Roland', 'Roland SP700', 'Roland SP 700'] },
		{ name: 'Celesta', family: 'tasten', aliases: ['Celeste'] },
		{ name: 'Akkordeon', family: 'tasten', aliases: ['Accordion', 'Akkordion', 'Accordeon', 'Ziehharmonika'] },
		{ name: 'Harfe', family: 'tasten', aliases: ['Harp'] },
		{ name: 'Continuo', family: 'tasten', aliases: ['Basso Continuo'] },

		{ name: 'Sopran', family: 'gesang', aliases: ['Soprano', 'Sopranstimme'] },
		{ name: 'Alt', family: 'gesang', aliases: ['Alto', 'Altstimme'] },
		{ name: 'Tenor', family: 'gesang', aliases: ['Tenore', 'Tenorstimme'] },
		// A bare "Bass" in a file name is the double bass, so the sung bass needs the longer word.
		{ name: 'Bassstimme', label: 'Bass', family: 'gesang', aliases: ['Bass Voice', 'Basso', 'Chorbass', 'Gesangsbass'] },
		{ name: 'Chor', family: 'gesang', aliases: ['SATB', 'Choir', 'Gemischter Chor', 'Mixed Choir'], holds: ['Sopran', 'Alt', 'Tenor', 'Bassstimme'] },
		{ name: 'Frauenchor', family: 'gesang', aliases: ['Female Choir', 'Women’s Choir', "Women's Choir", 'Womens Choir', 'Damenchor', 'SSA', 'SSAA'], holds: ['Sopran', 'Alt'] },
		{ name: 'Männerchor', family: 'gesang', aliases: ['Male Choir', 'Men’s Choir', "Men's Choir", 'Mens Choir', 'Herrenchor', 'TTB', 'TTBB'], holds: ['Tenor', 'Bassstimme'] },
		{ name: 'Gesang', family: 'gesang', aliases: ['Vocals', 'Vocal'] },

		{ name: 'C-Stimmen', family: 'sonstige' },
		{ name: 'B-Stimmen', family: 'sonstige' },
		{ name: 'Es-Stimmen', family: 'sonstige' },
		{ name: 'F-Stimmen', family: 'sonstige' },
		{ name: 'Stimme', family: 'sonstige', aliases: ['Part'], voice: true },

		// The app says Geige · Bratsche · Cello · Kontrabass; the files keep their words (Viola, Violoncello).
		{ name: 'Geige', family: 'streicher', common: true, aliases: ['Geigen', 'Violine', 'Violinen', 'Violin', 'Violins'] },
		{ name: 'Viola', label: 'Bratsche', family: 'streicher', common: true, aliases: ['Violen', 'Bratsche', 'Bratschen', 'Violas', 'Vioa'] },
		{ name: 'Violoncello', label: 'Cello', family: 'streicher', common: true, aliases: ['Cello', 'Celli', 'Cellos', 'Violoncellos', 'Violincello'] },
		{
			name: 'Kontrabass',
			family: 'streicher',
			common: true,
			aliases: ['Kontrabässe', 'Contrabass', 'Contrabasses', 'Double Bass', 'Double Basses', 'String Bass', 'Stringbass', 'Bass', 'Basses']
		},
		{ name: 'Gitarre', family: 'streicher', aliases: ['Guitar', 'Konzertgitarre', 'Classical Guitar', 'Akustikgitarre', 'Acoustic Guitar'] },
		{ name: 'E-Gitarre', family: 'streicher', aliases: ['E Gitarre', 'Electric Guitar', 'E Guitar'] },
		{ name: 'Mandoline', family: 'streicher', aliases: ['Mandolin', 'Mandolino', 'Mandolinen'] },
		{ name: 'E-Bass', family: 'streicher', aliases: ['Bass Guitar', 'Electric Bass', 'E Bass'] }
	] satisfies Instrument[]
	).map(withPercussionPrefix),

	naming: {
		separator: ' - ',
		featuredPrefix: '@',
		status: {
			missing: 'FEHLT',
			empty: 'LEER',
			incomplete: 'UNVOLLSTÄNDIG'
		},
		statusAliases: { incomplete: 'incomplete', incomp: 'incomplete', unvollstaendig: 'incomplete' },
		cataloguePatterns: [
			/\bBWV\s*\d+[a-z]?\b/i,
			/\bHWV\s*\d+[a-z]?\b/i,
			/\b(?:KV|K\.)\s*\d+[a-z]?\b/i,
			/\bRV\s*\d+[a-z]?\b/i,
			/\bTH\s*\d+[a-z]?\b/,
			/\bHob\.?\s*[IVXL]+:\s*\d+\b/i,
			/\bH\.\s*\d+[a-z]?\b/,
			/\bD\.\s*\d{2,4}\b/,
			/\bOp\.?\s*\d+[a-z]?(?:\s*Nr\.?\s*\d+)?\b/i
		],
		categoryFolderPattern: /^\d+\s*\|\s*(.+)$/,
		// "Programm A-Orchester" → tag "A-Orchester"
		programFolderPattern: /^Programm\s+(.+)$/i,
		knownComposers: [
			'Andrew Lloyd Webber',
			'Anderson',
			'Bach',
			'Beethoven',
			'Bizet',
			'Brahms',
			'Charpentier',
			'Dvorak',
			'Dvořák',
			'Elgar',
			'Faure',
			'Fauré',
			'Gershwin',
			'Gliere',
			'Grieg',
			'Händel',
			'Haydn',
			'Holst',
			'Jenkins',
			'Lumbye',
			'Mendelssohn',
			'Mozart',
			'Mussorgsky',
			'Offenbach',
			'Purcell',
			'Rossini',
			'Schostakowitsch',
			'Schubert',
			'Schumann',
			'Smetana',
			'Strauss',
			'Telemann',
			'Tschaikowsky',
			'Verdi',
			'Vivaldi',
			'Wagner'
		],
		transpositions: {
			b: 'B',
			bb: 'B',
			es: 'Es',
			eb: 'Es',
			f: 'F',
			a: 'A',
			c: 'C',
			d: 'D',
			e: 'E',
			'hoch b': 'hoch B',
			'b flat': 'B',
			'e flat': 'Es'
		},
		partNotes: {
			vereinfacht: 'vereinfacht',
			easy: 'vereinfacht',
			fortgeschritten: 'Fortgeschritten',
			advanced: 'Fortgeschritten',
			duplikat: 'Duplikat',
			solo: 'Solo',
			notizen: 'mit Notizen',
			'mit notizen': 'mit Notizen',
			alternativ: 'alternativ',
			alternative: 'alternativ',
			original: 'Original',
			geklebt: 'geklebt',
			unbearbeitet: 'unbearbeitet',
			chords: 'Akkorde',
			zusatzstimmen: 'Zusatzstimmen',
			zusatzstimme: 'Zusatzstimme',
			fassung: 'Fassung'
		},
		movementNote: 'Satz',
		ignoredWords: ['imslp']
	},

	events: {
		generalprobe: ['generalprobe'],
		probe: ['probe', 'stimmprobe', 'probentag', 'probenwochenende'],
		konzert: ['konzert', 'auftritt', 'matinee', 'serenade']
	},

	// EO = Ehemaligenorchester; the A and B orchestras may follow later.
	genres: ['Barock', 'Klassik', 'Romantik', 'Moderne', 'Filmmusik', 'Musical', 'Oper', 'Ballett', 'Pop', 'Rock', 'Jazz', 'Weihnachten', 'Marsch', 'Volksmusik'],
	roles: [
		{
			name: 'Dirigat',
			description: 'Plant Programme, sieht, wer kommt, und erfasst, wer da war.',
			rights: ['programme.bearbeiten', 'anmeldungen.sehen', 'anwesenheit.erfassen', 'kummerkasten.lesen', 'ueben.begleiten']
		},
		{ name: 'Notenwart', description: 'Pflegt Noten, Stücke und das Archiv.', rights: ['stuecke.bearbeiten', 'archiv.bearbeiten'] },
		{ name: 'Instrumentenwart', description: 'Verleiht die Instrumente des Orchesters und behält im Blick, wer welches hat.', rights: ['instrumente.verwalten'] },
		{ name: 'Fotos', description: 'Gibt Fotos frei, die Mitglieder hochladen, und entscheidet, welche auf die Website dürfen.', rights: ['fotos.freigeben'] },
		{ name: 'Website', description: 'Ändert die Texte der Website, auf Deutsch und Englisch, und wählt ihre Fotos aus.', rights: ['website.bearbeiten'] },
		{ name: 'Dienstplanung', description: 'Teilt die Dienste für Konzerte ein: Aufbau, Abendkasse, Kuchenverkauf, Abbau.', rights: ['dienste.verwalten'] },
		{
			name: 'Orga',
			description: 'Organisiert Proben, Konzerte und Fahrten, plant Termine, sieht, wer kommt, und erfasst, wer da war.',
			rights: ['anmeldungen.sehen', 'anwesenheit.erfassen', 'termine.planen', 'kummerkasten.lesen', 'fahrten.bearbeiten']
		},
		{
			name: 'Vorstand',
			description: 'Verwaltet Mitglieder und Rechte.',
			rights: ['mitglieder.verwalten', 'programme.bearbeiten', 'stuecke.bearbeiten', 'archiv.bearbeiten', 'anmeldungen.sehen', 'anwesenheit.erfassen', 'termine.planen', 'fahrten.bearbeiten', 'instrumente.verwalten', 'dienste.verwalten', 'fotos.freigeben', 'website.bearbeiten']
		}
	],
	orchestras: ['EO', 'A', 'B'],
	// The grown-ups play in the EO; A and B are the young players (trips, #334).
	adultOrchestras: ['EO'],
	splitSections: ['Geige'],

	// No sourceUrl: many members are kids and teens, and the repository leads to a personal profile.

	// Flexible arrangements in numbered voices ("Stimme 3 in Es"): who plays which, the preferred one first.
	flexVoices: {
		Flöte: { key: 'C', voices: [1, 2] },
		Oboe: { key: 'C', voices: [1, 2] },
		'Klarinette 1': { key: 'B', voices: [1, 2, 3] },
		'Klarinette 2': { key: 'B', voices: [2, 3, 1] },
		Bassklarinette: { key: 'B', voices: [5, 4] },
		Fagott: { key: 'C', voices: [4, 5] },
		'Alt-Saxophon': { key: 'Es', voices: [2, 3, 4] },
		'Tenor-Saxophon': { key: 'B', voices: [4, 3] },
		'Bariton-Saxophon': { key: 'Es', voices: [5, 4] },
		Horn: { key: 'F', voices: [3, 4] },
		'Trompete 1': { key: 'B', voices: [1, 2, 3] },
		'Trompete 2': { key: 'B', voices: [2, 3, 1] },
		Posaune: { key: 'C', voices: [4, 5] },
		Bariton: { key: 'C', voices: [4, 5] },
		Tuba: { key: 'C', voices: [5] },
		'Geige 1': { key: 'C', voices: [1, 2] },
		'Geige 2': { key: 'C', voices: [2, 3] },
		'Geige 3': { key: 'C', voices: [3, 2] },
		Viola: { key: 'C', voices: [3, 4] },
		Violoncello: { key: 'C', voices: [4, 5] },
		Kontrabass: { key: 'C', voices: [5] }
	},

	// Flexible arrangements: who reads from the C, B, Es and F parts, and the family parts.
	sharedParts: {
		'C-Stimmen': ['Flöte', 'Piccolo', 'Blockflöte', 'Oboe', 'Geige', 'Klavier', 'Synthesizer', 'Glockenspiel'],
		'B-Stimmen': ['Klarinette', 'Trompete', 'Sopran-Saxophon', 'Tenor-Saxophon'],
		'Es-Stimmen': ['Alt-Saxophon', 'Bariton-Saxophon', 'Altklarinette'],
		'F-Stimmen': ['Horn', 'Englischhorn'],
		Holz: ['Flöte', 'Piccolo', 'Oboe', 'Englischhorn', 'Klarinette', 'Altklarinette', 'Bassklarinette', 'Fagott'],
		Blech: ['Horn', 'Trompete', 'Posaune', 'Bassposaune', 'Bariton', 'Tuba'],
		Saxophon: ['Sopran-Saxophon', 'Alt-Saxophon', 'Tenor-Saxophon', 'Bariton-Saxophon'],
		Percussion: ['Schlagwerk', 'Pauke', 'Glockenspiel', 'Xylophon', 'Becken', 'Bass Drum', 'Trommel', 'Tamburin', 'Tamtam'],
		Schlagwerk: ['Percussion', 'Becken', 'Bass Drum', 'Trommel', 'Tamburin', 'Tamtam'],
		// The percussionists play the drum kit.
		Drumset: ['Schlagwerk', 'Percussion'],
		// Small percussion with parts of its own is played by the percussionists, as it was under "Percussion".
		...Object.fromEntries(SMALL_PERCUSSION.map((name) => [name, ['Schlagwerk', 'Percussion']])),
		'Snare Drum': ['Trommel', 'Schlagwerk', 'Percussion'],
		// Marimba and vibraphone were under "Mallet Percussion" and are played by its players.
		Marimba: ['Mallet Percussion', 'Schlagwerk', 'Percussion'],
		Vibraphon: ['Mallet Percussion', 'Schlagwerk', 'Percussion'],
		Röhrenglocken: ['Mallet Percussion', 'Schlagwerk', 'Percussion'],
		Crotales: ['Mallet Percussion', 'Schlagwerk', 'Percussion'],
		Glocken: ['Mallet Percussion', 'Schlagwerk', 'Percussion'],
		Handglocken: ['Mallet Percussion', 'Schlagwerk', 'Percussion'],
		...Object.fromEntries(CYMBALS.map((name) => [name, ['Becken', 'Schlagwerk', 'Percussion']])),
		// Choir parts: each voice sings from them.
		Chor: ['Sopran', 'Alt', 'Tenor', 'Bassstimme', 'Gesang'],
		Frauenchor: ['Sopran', 'Alt'],
		Männerchor: ['Tenor', 'Bassstimme'],
		Continuo: ['Cembalo', 'Orgel', 'Violoncello', 'Kontrabass', 'Fagott'],
		// The pianist can rehearse from the piano reduction.
		Klavierauszug: ['Klavier'],
		// Most arrangements' bass guitar parts are played on the double bass.
		'E-Bass': ['Kontrabass']
	},

	// What a percussionist ticks in their profile, not each of the 50 instruments: not everyone
	// plays the mallets or has congas at home. "Schlagwerk (Trommeln, Stabspiele ohne Marimba)".
	instrumentSets: {
		Trommeln: ['Snare Drum', 'Bass Drum', 'Trommel', 'Tomtoms', 'Konzerttoms', 'Rototoms'],
		'Becken und Gongs': ['Becken', 'Hängendes Becken', 'Crash-Becken', 'Ride-Becken', 'China-Becken', 'Hi-Hat', 'Fingerzimbeln', 'Tamtam'],
		Kleinpercussion: ['Triangel', 'Tamburin', 'Schellen', 'Holzblock', 'Tempelblocks', 'Claves', 'Kuhglocke', 'Maracas', 'Shaker', 'Güiro', 'Agogo Bells'],
		Effekte: ['Ratsche', 'Peitsche', 'Vibraslap', 'Flexaton', 'Regenmacher', 'Windspiel', 'Bambus-Windspiel', 'Glas-Windspiel', 'Muschel-Windspiel', 'Weingläser', 'Klangschalen', 'Mark Tree', 'Glockenbaum', 'Amboss', 'Brake Drum'],
		'Latin und Karibik': ['Bongos', 'Congas', 'Djembe', 'Steel Drums'],
		Stabspiele: ['Glockenspiel', 'Xylophon', 'Marimba', 'Vibraphon', 'Röhrenglocken', 'Crotales', 'Glocken', 'Handglocken', 'Mallet Percussion'],
		Drumset: ['Drumset'],
		Pauken: ['Pauke']
	}
};
