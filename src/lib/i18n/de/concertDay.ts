/** The start page on the day of a concert. */
export const concertDay = {
	today: 'Heute ist Konzert',
	/** The question over the answers, on the day itself. */
	areYouIn: 'Bist du heute dabei?',
	/** Over the big countdown: what it runs to. */
	until: { duty: (name: string) => `Bis ${name}`, rehearsal: (name: string) => `Bis ${name}`, arrive: () => 'Bis du da sein musst', start: () => 'Bis zum ersten Ton', end: () => 'Bis zum Schlussapplaus' },
	stations: { arrive: 'Da sein', start: 'Konzertbeginn', end: 'Ende' },
	playing: 'Ihr spielt gerade. Toi, toi, toi!',
	over: 'Geschafft. Bravo!',
	/** "2 Std. 10 Min." */
	left: (minutes: number) => {
		const hours = Math.floor(minutes / 60);
		return [hours ? `${hours} Std.` : '', minutes % 60 || !hours ? `${minutes % 60} Min.` : ''].filter(Boolean).join(' ');
	},
	plan: 'Ablauf',
	next: 'als Nächstes',
	done: 'vorbei',
	pack: 'Eingepackt?',
	packed: 'Alles dabei.',
	music: 'Deine Noten',
	wear: 'Kleidung',
	note: 'Außerdem',
	route: 'Route',
	details: 'Alles zum Konzert'
};
