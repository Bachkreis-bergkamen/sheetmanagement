import { beforeEach, describe, expect, it, vi } from 'vitest';

const env: Record<string, string | undefined> = {};
const auth = vi.hoisted(() => ({ config: { mode: 'on', bootstrapAdmins: ['boss@example.org'] } as { mode: string; bootstrapAdmins?: string[] } }));

vi.mock('./env.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('./env.ts')>()),
	appEnv: () => env
}));
vi.mock('./auth/index.ts', () => ({ authConfig: () => auth.config }));

const { maintainers } = await import('./maintainers.ts');

describe('maintainers', () => {
	beforeEach(() => {
		delete env.MAINTAINERS;
		auth.config = { mode: 'on', bootstrapAdmins: ['boss@example.org'] };
	});

	it('takes MAINTAINERS, not the bootstrap admins', () => {
		env.MAINTAINERS = ' Dev@Example.org, ops@example.org;dev@example.org ';
		expect(maintainers()).toEqual(['dev@example.org', 'ops@example.org']);
	});

	it('falls back to the bootstrap admins', () => {
		expect(maintainers()).toEqual(['boss@example.org']);
	});

	it('is nobody without either', () => {
		auth.config = { mode: 'off' };
		expect(maintainers()).toEqual([]);
	});
});
