import { dayNumber, weekOfDay } from "./dates";
import { cleanText, findMinutes, findWorkout, guessFocus, itemKey, minimumForDay, withoutLink } from "./text";
import type { DoneMap, Goal, LighterWeek, Plan, PlanDay, PlanItem, Workout } from "./types";

export const LIGHTER_STEP = "Lighter week. 1 set fewer, and the last workout of each day is optional.";

/** 0 missed, 1 minimum, 2 part done, 3 normal day done, 4 long day done. */
export type Level = 0 | 1 | 2 | 3 | 4;
export interface DayItem {
	key: string;
	title: string;
	minutes: number;
	focus: string;
	source: string;
	isMinimum: boolean;
	optional: boolean;
	done: boolean;
}
export interface Context {
	goal: Goal;
	plan: Plan;
	library: Workout[];
	done: DoneMap;
	totalDays: number;
}

export const planDay = (plan: Plan, day: number): PlanDay | undefined => plan.days.find((d) => d.day === day);
export const lighterWeek = (plan: Plan, week: number): LighterWeek | undefined => plan.lighter.find((l) => l.week === week);

export function describeItem(item: PlanItem, library: Workout[]): Pick<DayItem, "title" | "minutes" | "focus" | "source"> {
	if (item.kind === "library") {
		const w = findWorkout(library, item.id);
		return w
			? { title: w.title, minutes: w.minutes, focus: w.focus, source: w.source }
			: { title: `Workout ${item.id} (no longer in the library)`, minutes: 0, focus: "Other", source: "" };
	}
	return textItem(item.text, library);
}
function textItem(text: string, library: Workout[]) {
	const title = withoutLink(text);
	const plain = title.replace(/,?\s*\d+\s*(?:min|mins|minutes)\b\.?$/i, "").trim();
	// "Morning stretch, 10 min" opens the library workout "Morning stretch", if there is one.
	const match = library.find((w) => w.title.toLowerCase() === plain.toLowerCase());
	const link = title === text.trim() ? "" : text.replace(title, "").replace(/^[\s,;:()[\]-]+|[\s)\]]+$/g, "");
	return {
		title: plain || title || text,
		minutes: findMinutes(title) ?? match?.minutes ?? 0,
		focus: match?.focus ?? guessFocus(title),
		source: link || match?.source || "",
	};
}

export function itemsForDay(ctx: Context, day: number): DayItem[] {
	const { goal, plan, library, done } = ctx;
	const entry = planDay(plan, day);
	const ticks = done.get(day) ?? new Set<string>();
	if (entry?.type === "rest") return [];
	const minimum = goal.minimum.filter((l) => l.trim()).map((line, i): DayItem => {
		const key = `minimum ${i + 1}`;
		return { key, ...textItem(minimumForDay(line, day), library), isMinimum: true, optional: false, done: ticks.has(key) };
	});
	if (!entry) return minimum;

	const light = lighterWeek(plan, weekOfDay(day)) !== undefined;
	const seen = new Map<string, number>();
	const workouts = entry.items.map((item, i): DayItem => {
		const base = itemKey(item);
		const count = (seen.get(base) ?? 0) + 1;
		seen.set(base, count);
		const key = count > 1 ? `${base} (${count})` : base;
		return {
			key, ...describeItem(item, library), isMinimum: false,
			optional: light && entry.items.length > 1 && i === entry.items.length - 1,
			done: ticks.has(cleanText(key)),
		};
	});
	// Workouts without minutes share what is left of the day.
	const target = entry.type === "long" ? plan.setup.longMinutes : plan.setup.normalMinutes;
	const open = workouts.filter((w) => !w.minutes);
	const known = workouts.reduce((sum, w) => sum + w.minutes, 0);
	for (const w of open) w.minutes = Math.max(5, Math.round((target - known) / open.length));
	return [...minimum, ...workouts];
}

export function levelOf(items: DayItem[], type: PlanDay["type"] | undefined): Level {
	const workouts = items.filter((i) => !i.isMinimum);
	const needed = workouts.filter((w) => !w.optional);
	if (needed.length && needed.every((w) => w.done)) return type === "long" ? 4 : 3;
	if (workouts.some((w) => w.done)) return 2;
	return items.some((i) => i.isMinimum && i.done) ? 1 : 0;
}

export type DayState = { kind: "future" } | { kind: "rest" } | { kind: "level"; level: Level };
export function stateOfDay(ctx: Context, day: number, today: number): DayState {
	const type = planDay(ctx.plan, day)?.type;
	if (type === "rest") return { kind: "rest" };
	const items = itemsForDay(ctx, day);
	const level = levelOf(items, type);
	if (day > today && level === 0) return { kind: "future" };
	// Nothing planned at all is a free day, not a missed one.
	return items.length ? { kind: "level", level } : { kind: "rest" };
}

export interface Stats {
	doneMinutes: number;
	plannedMinutes: number;
	workoutDays: number;
	workoutDaysPlanned: number;
	minimumDays: number;
	minimumDaysPlanned: number;
	focus: { name: string; done: number; planned: number }[];
}
export function statsFor(ctx: Context, from: number, to: number): Stats {
	const s: Stats = {
		doneMinutes: 0, plannedMinutes: 0, workoutDays: 0, workoutDaysPlanned: 0, minimumDays: 0, minimumDaysPlanned: 0, focus: [],
	};
	const focus = new Map<string, { name: string; done: number; planned: number }>();
	for (let day = Math.max(1, from); day <= Math.min(to, ctx.totalDays); day++) {
		const items = itemsForDay(ctx, day);
		const minimum = items.filter((i) => i.isMinimum);
		const workouts = items.filter((i) => !i.isMinimum);
		if (minimum.length) {
			s.minimumDaysPlanned++;
			if (minimum.every((m) => m.done)) s.minimumDays++;
		}
		if (workouts.length) {
			s.workoutDaysPlanned++;
			if (levelOf(items, planDay(ctx.plan, day)?.type) >= 3) s.workoutDays++;
		}
		for (const item of items) {
			s.plannedMinutes += item.minutes;
			if (item.done) s.doneMinutes += item.minutes;
			if (item.isMinimum) continue;
			const f = focus.get(item.focus) ?? { name: item.focus, done: 0, planned: 0 };
			f.planned += item.minutes;
			if (item.done) f.done += item.minutes;
			focus.set(item.focus, f);
		}
	}
	s.focus = [...focus.values()].sort((a, b) => b.planned - a.planned || a.name.localeCompare(b.name));
	return s;
}

/** The most days in a row with something done. Rest days neither break a run nor count, and today isn't missed yet. */
export function longestRun(ctx: Context, today: number): number {
	let best = 0;
	let run = 0;
	for (let day = 1; day <= Math.min(today, ctx.totalDays); day++) {
		const state = stateOfDay(ctx, day, today);
		if (state.kind !== "level") continue;
		if (state.level > 0) best = Math.max(best, ++run);
		else if (day < today) run = 0;
	}
	return best;
}

/** What to do in a week, with lighter weeks and what follows them taken into account. */
export function stepForWeek(plan: Plan, week: number): string {
	if (lighterWeek(plan, week)) return LIGHTER_STEP;
	const own = plannedStep(plan, week);
	const before = lighterWeek(plan, week - 1);
	if (before?.next === "repeat") return plannedStep(plan, week - 1) || own;
	if (before?.next === "harder") return `${own.replace(/[.\s]*$/, own ? ". " : "")}If you feel good, add 1 more set.`;
	return own;
}
export function plannedStep(plan: Plan, week: number): string {
	const entry = plan.weeks.find((w) => w.week === week);
	if (!entry) return "";
	return !plan.weights && entry.withoutWeights ? entry.withoutWeights : entry.step;
}

export function toggleDone(done: DoneMap, day: number, key: string): DoneMap {
	const next: DoneMap = new Map(done);
	const keys = new Set(next.get(day) ?? []);
	const clean = cleanText(key);
	if (!keys.delete(clean)) keys.add(clean);
	next.set(day, keys);
	return next;
}

/** Swaps what is planned on two days. Ticks move along with the workouts. */
export function swapDays(plan: Plan, done: DoneMap, a: number, b: number): { plan: Plan; done: DoneMap } {
	const dayA = planDay(plan, a);
	const dayB = planDay(plan, b);
	const days = plan.days.filter((d) => d.day !== a && d.day !== b);
	if (dayA) days.push({ ...dayA, day: b });
	if (dayB) days.push({ ...dayB, day: a });
	const isMinimum = (k: string) => k.startsWith("minimum ");
	const pick = (day: number, minimum: boolean) => [...(done.get(day) ?? [])].filter((k) => isMinimum(k) === minimum);
	const next: DoneMap = new Map(done);
	next.set(a, new Set([...pick(a, true), ...pick(b, false)]));
	next.set(b, new Set([...pick(b, true), ...pick(a, false)]));
	return { plan: { ...plan, days: days.sort((x, y) => x.day - y.day) }, done: next };
}

/** A new plan keeps the old days that already have ticks, so progress is never lost. */
export function mergePlan(old: Plan, next: Plan, done: DoneMap, today: number): Plan {
	const kept = old.days.filter((d) => d.day < today && [...(done.get(d.day) ?? [])].some((k) => !k.startsWith("minimum ")));
	const keptDays = new Set(kept.map((d) => d.day));
	return {
		...next, lighter: old.lighter,
		days: [...kept, ...next.days.filter((d) => !keptDays.has(d.day))].sort((a, b) => a.day - b.day),
	};
}

export const todayNumber = (goal: Goal, today: string): number => dayNumber(goal.start, today);
