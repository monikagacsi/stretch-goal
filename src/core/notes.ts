import { cleanText, itemKey } from "./text";
import type {
	DayType, DoneMap, LighterWeek, NextWeek, Plan, PlanDay, PlanItem, PlanSource, PlanWeek, Workout,
} from "./types";
import { DAY_TYPES, emptyPlan } from "./types";

/**
 * Plans, ticks and the library are kept as plain lines in a code block, so they stay readable without the plugin.
 * Everything outside the block belongs to the user and is never touched.
 */
export const PLAN_BLOCK = "stretch-goal-plan";
export const DONE_BLOCK = "stretch-goal-done";
export const LIBRARY_BLOCK = "stretch-goal-library";

const blockPattern = (name: string) => new RegExp("^```" + name + "[ \\t]*\\r?\\n([\\s\\S]*?)^```[ \\t]*$", "m");

export function readBlock(note: string, name: string): string | null {
	return blockPattern(name).exec(note)?.[1] ?? null;
}
export function writeBlock(note: string, name: string, content: string): string {
	const block = "```" + name + "\n" + content.replace(/\n*$/, "") + "\n```";
	const pattern = blockPattern(name);
	if (pattern.test(note)) return note.replace(pattern, () => block);
	return `${note.replace(/\s*$/, "")}\n\n${block}\n`;
}

const fields = (line: string) => line.split("|").map((f) => f.trim());
const lines = (text: string) => text.split(/\r?\n/).filter((l) => l.trim() !== "");
const isDayType = (v: string): v is DayType => (DAY_TYPES as string[]).includes(v);

function itemsFromText(text: string): PlanItem[] {
	return text
		.split(";")
		.map((t) => t.trim())
		.filter(Boolean)
		.map((t): PlanItem => {
			const id = /^#(\d+)$/.exec(t);
			return id ? { kind: "library", id: Number(id[1]) } : { kind: "text", text: t };
		});
}

export function planToText(plan: Plan): string {
	const s = plan.setup;
	return [
		`From | ${plan.source}`,
		`Usual week | ${s.types.join(", ")}`,
		`Minutes | normal ${s.normalMinutes} | long ${s.longMinutes}`,
		`Weights | ${plan.weights ? "yes" : "no"}`,
		...plan.days.map((d) => [`Day ${d.day}`, d.type, d.items.map(itemKey).join("; ")].filter(Boolean).join(" | ")),
		...plan.weeks.map((w) =>
			[`Week ${w.week}`, cleanText(w.step), w.withoutWeights && `No weights: ${cleanText(w.withoutWeights)}`]
				.filter(Boolean)
				.join(" | "),
		),
		...plan.lighter.map((l) => `Lighter week ${l.week} | ${cleanText(l.reason) || "no reason"} | next: ${l.next}`),
	].join("\n");
}

export function planFromText(text: string): Plan {
	const plan = emptyPlan();
	for (const line of lines(text)) {
		const [head = "", second = "", third = ""] = fields(line);
		const day = /^day (\d+)$/i.exec(head);
		const week = /^week (\d+)$/i.exec(head);
		const lighter = /^lighter week (\d+)$/i.exec(head);
		if (day && isDayType(second)) {
			plan.days.push({ day: Number(day[1]), type: second, items: itemsFromText(third) });
		} else if (week) {
			plan.weeks.push({ week: Number(week[1]), step: second, withoutWeights: third.replace(/^no weights:\s*/i, "") });
		} else if (lighter) {
			const next = third.replace(/^next:\s*/i, "");
			plan.lighter.push({
				week: Number(lighter[1]),
				reason: second === "no reason" ? "" : second,
				next: (["repeat", "harder"].includes(next) ? next : "plan") as NextWeek,
			});
		} else if (/^from$/i.test(head) && ["own", "goal", "both", "existing"].includes(second)) {
			plan.source = second as PlanSource;
		} else if (/^usual week$/i.test(head)) {
			const types = second.split(",").map((t) => t.trim());
			if (types.length === 7 && types.every(isDayType)) plan.setup.types = types;
		} else if (/^minutes$/i.test(head)) {
			plan.setup.normalMinutes = Number(/\d+/.exec(second)?.[0]) || plan.setup.normalMinutes;
			plan.setup.longMinutes = Number(/\d+/.exec(third)?.[0]) || plan.setup.longMinutes;
		} else if (/^weights$/i.test(head)) {
			plan.weights = /^yes$/i.test(second);
		}
	}
	const byDay = (a: PlanDay, b: PlanDay) => a.day - b.day;
	const byWeek = (a: PlanWeek | LighterWeek, b: PlanWeek | LighterWeek) => a.week - b.week;
	plan.days.sort(byDay);
	plan.weeks.sort(byWeek);
	plan.lighter.sort(byWeek);
	return plan;
}

export function doneToText(done: DoneMap): string {
	return [...done.entries()]
		.filter(([, keys]) => keys.size > 0)
		.sort(([a], [b]) => a - b)
		.map(([day, keys]) => `Day ${day} | ${[...keys].join("; ")}`)
		.join("\n");
}
export function doneFromText(text: string): DoneMap {
	const done: DoneMap = new Map();
	for (const line of lines(text)) {
		const [head = "", keys = ""] = fields(line);
		const day = /^day (\d+)$/i.exec(head);
		if (day) done.set(Number(day[1]), new Set(keys.split(";").map((k) => k.trim()).filter(Boolean)));
	}
	return done;
}

export function libraryToText(library: Workout[]): string {
	return library
		.map((w) => `${w.id} | ${cleanText(w.title)} | ${cleanText(w.focus)} | ${w.minutes} min | ${w.source.replace(/\|/g, "%7C")}`)
		.join("\n");
}
export function libraryFromText(text: string): Workout[] {
	const library: Workout[] = [];
	for (const line of lines(text)) {
		const [id = "", title = "", focus = "", minutes = "", source = ""] = fields(line);
		if (!/^\d+$/.test(id) || !title || library.some((w) => w.id === Number(id))) continue;
		library.push({
			id: Number(id), title, focus: focus || "Other", minutes: Number(/\d+/.exec(minutes)?.[0] ?? 0),
			source: source.replace(/%7C/g, "|"),
		});
	}
	return library;
}
