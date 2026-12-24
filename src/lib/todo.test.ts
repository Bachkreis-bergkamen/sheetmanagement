import { describe, expect, it } from 'vitest';
import type { OpenItem } from '#lib/server/todo.ts';
import { countTodo, firstTodo, groupTodo } from './todo.ts';

const item = (kind: OpenItem['kind'], title: string, count?: number): OpenItem => ({ kind, title, href: '/', count });
const items = [item('wish', 'Metronom'), item('report', 'A'), item('report', 'B'), item('report', 'C'), item('request', 'Nele'), item('scans', 'Stimmen', 5)];

describe('open work', () => {
	it('groups by kind in the order it is dealt with', () => {
		expect(groupTodo(items).map((group) => group.key)).toEqual(['report', 'request', 'wish', 'other']);
	});

	it('counts what a row stands for', () => {
		expect(countTodo(items)).toBe(10);
	});

	it('shows one of each kind before a second of any', () => {
		expect(firstTodo(items, 5).map((one) => one.title)).toEqual(['A', 'B', 'Nele', 'Metronom', 'Stimmen']);
		expect(firstTodo(items, 2).map((one) => one.title)).toEqual(['A', 'Nele']);
		expect(firstTodo(items, 20)).toHaveLength(6);
		expect(firstTodo([], 5)).toEqual([]);
	});
});
