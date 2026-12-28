import { describe, expect, it } from 'vitest';
import { isRename, proposalProblem } from './split-proposal.ts';

const parts = (...pages: string[]) => pages.map((each, i) => ({ part: `Percussion ${i + 1}`, pages: each }));

describe('a proposal to cut a file', () => {
	it('is fine when every page is in a part or left out, in any order, shared ones too', () => {
		expect(proposalProblem({ parts: parts('1, 3, 2', '4') }, 4)).toBeNull();
		expect(proposalProblem({ parts: parts('1-2', '2-3'), leaveOut: '4' }, 4)).toBeNull();
	});

	it('says which page is wrong or forgotten', () => {
		expect(proposalProblem({ parts: [] }, 4)).toContain('1 to 20');
		expect(proposalProblem({ parts: parts('1-5') }, 4)).toContain('1 to 4');
		expect(proposalProblem({ parts: parts('1, 1-4') }, 4)).toContain('twice');
		expect(proposalProblem({ parts: parts('1-2') }, 4)).toContain('page 3-4 is in no part');
		expect(proposalProblem({ parts: parts('1-4'), leaveOut: '4' }, 4)).toContain('page 4 is in leaveOut');
		expect(proposalProblem({ parts: parts('1-3'), leaveOut: '9' }, 4)).toContain('leaveOut');
	});

	it('is only a new name when one part has all pages as they lie', () => {
		expect(isRename([{ pages: [0, 1] }], 2)).toBe(true);
		expect(isRename([{ pages: [1, 0] }], 2)).toBe(false);
		expect(isRename([{ pages: [0] }], 2)).toBe(false);
	});
});
