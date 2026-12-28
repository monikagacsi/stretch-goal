import { weekdayIndex, dayDate } from "./dates";
import { cleanText, findLink, findMinutes, withoutLink } from "./text";
import type { DayType, PlanDay, PlanItem, PlanSource, PlanWeek, WeekSetup, Workout } from "./types";

export interface ReadInput {
	text: string;
	totalDays: number;
	start: string;
	setup: WeekSetup;
	source: PlanSource;
	library: Workout[];
}
export interface ReadResult {
	days: PlanDay[];
	weeks: PlanWeek[];
	/** Lines that were not part of the plan. */
	leftOut: string[];
	missing: number[];
	/** Workout numbers that are not in the library, with the days that use them. */
	unknown: Map<number, number[]>;
	/** Links the chatbot added. They are often wrong. */
	links: { day: number; url: string }[];
	/** Days with "check" on them, from rewriting an existing plan. */
	unclear: number[];
	lastDay: number;
}

export const MAX_ITEM_LENGTH = 160;
const MAX_STEP_LENGTH = 200;

const TYPE_WORDS: [DayType, RegExp][] = [
	["rest", /^(?:rest|off|recovery|rest day|day off)$/i],
	["minimum", /^(?:minimum|min|minimal|basic|minimum day|daily minimum)$/i],
	["long", /^(?:long|longer|long day)$/i],
	["normal", /^(?:normal|short|medium|regular|moderate|easy|hard|workout|training|normal day|short day)$/i],
];
const readType = (text: string): DayType | null => TYPE_WORDS.find(([, p]) => p.test(text.trim()))?.[0] ?? null;

/** Removes list marks, bold, table edges and code marks that chatbots like to add. */
function tidy(line: string): string {
	return line
		.replace(/[*_`]{2,}/g, "")
		.replace(/`/g, "")
		.replace(/^[\s>#•*+-]+/, "")
		.replace(/^\d+[.)]\s+(?=(?:day|week)\b)/i, "")
		.replace(/^\|/, "")
		.replace(/\|\s*$/, "")
		.trim();
}

const LINE = /^(day|week)s?\s*(\d+)(?:\s*(?:-|–|—|to)\s*(?:(?:day|week)\s*)?(\d+))?\s*(?:\([^)]*\))?\s*(?:[|:.\t–—-]|$)\s*(.*)$/i;

function splitFields(rest: string): string[] {
	if (rest.includes("|")) return rest.split("|").map((f) => f.trim());
	// "normal: 3, 2" or "normal - 3, 2"
	const match = /^([a-z ]+?)\s*(?:[:–—]|\s-\s|$)\s*(.*)$/i.exec(rest);
	return match && readType(match[1] ?? "") ? [match[1] ?? "", match[2] ?? ""] : [rest];
}

const NUMBER = /^#?(\d{1,4})$/;

function readItems(text: string, numbers: boolean, library: Workout[]): PlanItem[] {
	const byTitle = (title: string) => library.find((w) => w.title.toLowerCase() === title.trim().toLowerCase());
	const toItem = (token: string): PlanItem | null => {
		if (numbers) {
			const id = NUMBER.exec(token.trim());
			if (id) return { kind: "library", id: Number(id[1]) };
			// Chatbots also write "3. Strong legs", "3 (Strong legs)" or only "Strong legs".
			const named = /^#?(\d{1,4})\s*[.:(–-]\s*(.+?)\)?$/.exec(token.trim());
			const match = byTitle(named?.[2] ?? token);
			if (match) return { kind: "library", id: match.id };
		}
		const clean = cleanText(token);
		return clean && clean !== "-" ? { kind: "text", text: shorten(clean, MAX_ITEM_LENGTH) } : null;
	};
	return text
		.split(";")
		.flatMap((part) => {
			// Commas only separate workouts when the pieces are numbers: "Squat 3 x 8, slow" is one workout.
			const pieces = part.split(/,|\+|&|\band\b/i).map((p) => p.trim()).filter(Boolean);
			const known = (p: string) => NUMBER.test(p) || byTitle(p.replace(/^#?\d{1,4}\s*[.:(–-]\s*/, "").replace(/\)$/, "")) !== undefined;
			return numbers && pieces.length > 1 && pieces.every(known) ? pieces : [part];
		})
		.map(toItem)
		.filter((i): i is PlanItem => i !== null);
}

/** Shortens long text, but never cuts a link in half. */
function shorten(text: string, max: number): string {
	if (text.length <= max) return text;
	const link = findLink(text);
	const plain = link ? withoutLink(text) : text;
	const cut = plain.length > max ? `${plain.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : plain;
	return link ? `${cut} ${link}` : cut;
}

export function readAnswer(input: ReadInput): ReadResult {
	const { totalDays, library, source, setup, start } = input;
	const numbers = source !== "existing" && source !== "goal" && library.length > 0;
	const totalWeeks = Math.ceil(totalDays / 7);
	const days = new Map<number, PlanDay>();
	const weeks = new Map<number, PlanWeek>();
	const leftOut: string[] = [];

	for (const raw of input.text.split(/\r?\n/)) {
		const line = tidy(raw);
		// Blank lines and table rules are not worth reporting.
		if (!line || /^[\s|:.…-]+$/.test(line)) continue;
		const match = LINE.exec(line);
		if (!match) {
			leftOut.push(raw.trim());
			continue;
		}
		const isDay = (match[1] ?? "").toLowerCase() === "day";
		const from = Number(match[2]);
		const to = Number(match[3] ?? match[2]);
		const rest = splitFields((match[4] ?? "").trim());
		const limit = isDay ? totalDays : totalWeeks;
		const taken = isDay ? days.has(from) : weeks.has(from);
		if (from < 1 || from > limit || to < from || taken || rest.every((f) => !f)) {
			leftOut.push(raw.trim());
			continue;
		}
		for (let n = from; n <= Math.min(to, limit); n++) {
			if (isDay) {
				if (days.has(n)) continue;
				const type = readType(rest[0] ?? "");
				const items = readItems(rest.slice(type ? 1 : 0).filter(Boolean).join("; "), numbers, library);
				days.set(n, buildDay(n, type, items, input));
			} else if (!weeks.has(n)) {
				const alt = rest.find((f) => /^(?:no|without) weights?\b/i.test(f)) ?? "";
				const step = rest.filter((f) => f && f !== alt).join(". ");
				weeks.set(n, {
					week: n,
					step: shorten(cleanText(step), MAX_STEP_LENGTH),
					withoutWeights: shorten(cleanText(alt.replace(/^(?:no|without) weights?\s*[:,–-]?\s*/i, "")), MAX_STEP_LENGTH),
				});
			}
		}
	}

	const sorted = [...days.values()].sort((a, b) => a.day - b.day);
	const lastDay = sorted[sorted.length - 1]?.day ?? 0;
	const result: ReadResult = {
		days: sorted, weeks: [...weeks.values()].sort((a, b) => a.week - b.week), leftOut,
		missing: [], unknown: new Map(), links: [], unclear: [], lastDay,
	};
	for (let n = 1; n < lastDay; n++) if (!days.has(n)) result.missing.push(n);
	for (const day of sorted) {
		for (const item of day.items) {
			if (item.kind === "library") {
				if (!library.some((w) => w.id === item.id)) {
					result.unknown.set(item.id, [...(result.unknown.get(item.id) ?? []), day.day]);
				}
			} else {
				const url = findLink(item.text);
				if (url) result.links.push({ day: day.day, url });
				if (source === "existing" && /\bcheck\b/i.test(item.text)) result.unclear.push(day.day);
			}
		}
	}
	return result;

	function buildDay(day: number, type: DayType | null, items: PlanItem[], ctx: ReadInput): PlanDay {
		if (type === "rest" || type === "minimum") return { day, type, items: [] };
		if (!type && items.length === 1 && items[0]?.kind === "text" && readType(items[0].text)) {
			return { day, type: readType(items[0].text) as DayType, items: [] };
		}
		if (type) return { day, type, items };
		const usual = setup.types[weekdayIndex(dayDate(start, day))] ?? "normal";
		const minutes = items.reduce(
			(sum, i) => sum + (i.kind === "library" ? ctx.library.find((w) => w.id === i.id)?.minutes ?? 0 : findMinutes(i.text) ?? 0), 0,
		);
		return { day, type: minutes >= 50 || (minutes === 0 && usual === "long") ? "long" : "normal", items };
	}
}

/** Puts another workout in place of an unknown number, or takes it out. */
export function replaceUnknown(days: PlanDay[], id: number, by: number | null): PlanDay[] {
	return days.map((d) => ({
		...d,
		items: d.items
			.filter((i) => by !== null || i.kind !== "library" || i.id !== id)
			.map((i) => (by !== null && i.kind === "library" && i.id === id ? { kind: "library" as const, id: by } : i)),
	}));
}

export function removeLinks(days: PlanDay[]): PlanDay[] {
	return days.map((d) => ({
		...d,
		items: d.items.map((i) => (i.kind === "text" ? { kind: "text" as const, text: withoutLink(i.text) || i.text } : i)),
	}));
}

/** Fills empty days from the same weekday in another week, or from the usual week. */
export function fillMissing(days: PlanDay[], missing: number[], start: string, setup: WeekSetup): PlanDay[] {
	const filled = missing.map((day): PlanDay => {
		const same = days.filter((d) => (d.day - day) % 7 === 0).sort((a, b) => Math.abs(a.day - day) - Math.abs(b.day - day))[0];
		if (same) return { day, type: same.type, items: [...same.items] };
		return { day, type: setup.types[weekdayIndex(dayDate(start, day))] ?? "minimum", items: [] };
	});
	return [...days, ...filled].sort((a, b) => a.day - b.day);
}

/** Repeats a shorter plan until the end of the goal. Whole weeks are repeated, so weekdays stay the same. */
export function repeatDays(days: PlanDay[], totalDays: number): PlanDay[] {
	const last = Math.max(0, ...days.map((d) => d.day));
	if (!last || last >= totalDays) return days;
	const cycle = Math.ceil(last / 7) * 7;
	const byDay = new Map(days.map((d) => [d.day, d]));
	const out: PlanDay[] = [];
	for (let day = 1; day <= totalDays; day++) {
		const source = byDay.get(((day - 1) % cycle) + 1);
		out.push(source ? { day, type: source.type, items: [...source.items] } : { day, type: "rest", items: [] });
	}
	return out;
}
export function repeatWeeks(weeks: PlanWeek[], lastDay: number, totalDays: number): PlanWeek[] {
	const cycle = Math.ceil(lastDay / 7);
	if (!cycle) return weeks;
	const byWeek = new Map(weeks.map((w) => [w.week, w]));
	const out: PlanWeek[] = [];
	for (let week = 1; week <= Math.ceil(totalDays / 7); week++) {
		const source = byWeek.get(week) ?? byWeek.get(((week - 1) % cycle) + 1);
		if (source) out.push({ ...source, week });
	}
	return out;
}

/** An empty plan that follows the usual week, to fill in by hand. */
export function daysFromSetup(setup: WeekSetup, start: string, totalDays: number): PlanDay[] {
	return Array.from({ length: totalDays }, (_, i) => ({
		day: i + 1, type: setup.types[weekdayIndex(dayDate(start, i + 1))] ?? "minimum", items: [],
	}));
}
