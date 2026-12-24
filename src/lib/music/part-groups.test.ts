import { describe, expect, it } from 'vitest';
import { groupParts } from './part-groups.ts';

describe('groupParts', () => {
	it('puts the score and solos first, then the families, and leaves empty heads out', () => {
		const violin = { kind: 'stimme', family: 'streicher' } as const;
		const flute = { kind: 'stimme', family: 'holz' } as const;
		const score = { kind: 'partitur', family: 'partitur' } as const;
		expect(groupParts([violin, score, flute])).toEqual([
			{ key: 'featured', parts: [score] },
			{ key: 'holz', parts: [flute] },
			{ key: 'streicher', parts: [violin] }
		]);
	});

	it('keeps recordings, other files and parts without a family together at the end', () => {
		const audio = { kind: 'audio', family: 'holz' } as const;
		const other = { kind: 'sonstiges' } as const;
		const unknown = { kind: 'stimme' } as const;
		expect(groupParts([audio, other, unknown])).toEqual([{ key: 'other', parts: [audio, other, unknown] }]);
	});
});
