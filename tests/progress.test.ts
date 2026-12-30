import { describe, expect, it } from "vitest";
import { itemsForDay, levelOf, longestRun, mergePlan, stateOfDay, statsFor, stepForWeek, swapDays, toggleDone, type Context } from "../src/core/progress";
import { findMinutes, guessFocus } from "../src/core/text";
import type { DoneMap, PlanDay, PlanItem } from "../src/core/types";
import { goal, library, plan } from "./helpers";

const lib = (id: number): PlanItem => ({ kind: "library", id });
const days: PlanDay[] = [
	{ day: 1, type: "normal", items: [lib(3), lib(2)] },
	{ day: 2, type: "long", items: [lib(1), lib(3), lib(4)] },
	{ day: 3, type: "minimum", items: [] },
	{ day: 4, type: "rest", items: [] },
	{ day: 5, type: "normal", items: [{ kind: "text", text: "Easy run" }, { kind: "text", text: "Easy run" }] },
];
const ctx = (done: DoneMap = new Map(), over = {}): Context =>
	({ goal: goal(), plan: plan({ days, ...over }), library, done, totalDays: 90 });
const tick = (...t: [number, string][]) => t.reduce<DoneMap>((d, [day, key]) => toggleDone(d, day, key), new Map());

describe("a day", () => {
	it("starts with the daily minimum, and rest days are empty", () => {
		expect(itemsForDay(ctx(), 1).map((i) => [i.title, i.minutes])).toEqual([["Morning stretch", 10], ["Strong legs", 20], ["Core in 15", 15]]);
		expect(itemsForDay(ctx(), 4)).toEqual([]);
	});
	it("takes turns when the minimum has a slash, and links to the library by name", () => {
		const c = { ...ctx(), goal: goal({ minimum: ["Yoga, 5 min / Core in 15"] }) };
		expect([1, 2, 3].map((d) => itemsForDay(c, d)[0]?.title)).toEqual(["Yoga", "Core in 15", "Yoga"]);
		expect(itemsForDay(c, 2)[0]).toMatchObject({ minutes: 15, source: "https://example.com/core" });
	});
	it("opens a library workout in the minimum, also when its name has minutes, commas or brackets", () => {
		const titles = ["10 min standing abs", "Stretch, Strengthen and Move", "Stop Elbow Pain! [Golfer’s Elbow]", "15 Min. Hamstrings"];
		const own = titles.map((title, i) => ({ id: i + 1, title, focus: "Mobility", minutes: 12, source: `Workouts/${i}.mp4` }));
		const c = { ...ctx(), library: own, goal: goal({ minimum: titles.map((t) => `${t}, 12 min`) }) };
		expect(itemsForDay(c, 3).map((i) => i.source)).toEqual(own.map((w) => w.source));
	});
	it("shares out minutes, and ticks twins separately", () => {
		const items = itemsForDay(ctx(tick([5, "Easy run"])), 5).filter((i) => !i.isMinimum);
		expect(items.map((i) => [i.minutes, i.done])).toEqual([[18, true], [18, false]]);
	});
	it("has the right level", () => {
		const level = (d: number, done: DoneMap) => levelOf(itemsForDay(ctx(done), d), days[d - 1]?.type);
		expect(level(1, new Map())).toBe(0);
		expect(level(1, tick([1, "minimum 1"]))).toBe(1);
		expect(level(1, tick([1, "#3"]))).toBe(2);
		expect(level(1, tick([1, "#3"], [1, "#2"]))).toBe(3);
		expect(level(2, tick([2, "#1"], [2, "#3"], [2, "#4"]))).toBe(4);
	});
	it("counts fully in a lighter week without the last workout", () => {
		const c = ctx(tick([1, "#3"]), { lighter: [{ week: 1, reason: "", next: "plan" }] });
		expect(itemsForDay(c, 1).map((i) => i.optional)).toEqual([false, false, true]);
		expect(levelOf(itemsForDay(c, 1), "normal")).toBe(3);
	});
	it("tells rest, future and missed apart", () => {
		expect([4, 5, 1].map((d) => stateOfDay(ctx(), d, 3).kind)).toEqual(["rest", "future", "level"]);
	});
});
describe("statistics", () => {
	const done = tick([1, "minimum 1"], [1, "#3"], [1, "#2"], [2, "minimum 1"], [2, "#1"]);
	it("adds up a week", () => {
		expect(statsFor(ctx(done), 1, 5)).toMatchObject({
			doneMinutes: 75, plannedMinutes: 40 + 35 + 55 + 36, workoutDays: 1, workoutDaysPlanned: 3, minimumDays: 2, minimumDaysPlanned: 4,
		});
	});
	it("does not break a run on rest days or before today is over", () => {
		const d = tick([1, "minimum 1"], [2, "minimum 1"], [3, "minimum 1"]);
		expect(longestRun(ctx(d), 5)).toBe(3);
		expect(longestRun(ctx(toggleDone(d, 5, "minimum 1")), 5)).toBe(4);
		expect(longestRun(ctx(toggleDone(d, 2, "minimum 1")), 5)).toBe(1);
	});
});
describe("changes", () => {
	const weeks = [1, 2, 3].map((week) => ({ week, step: `Step ${week}`, withoutWeights: week === 3 ? "Slowly" : "" }));
	it("follows a lighter week as chosen", () => {
		const p = (next: "plan" | "repeat" | "harder") => plan({ weeks, lighter: [{ week: 1, reason: "Period", next }] });
		expect(stepForWeek(p("plan"), 1)).toContain("Lighter week");
		expect(stepForWeek(p("plan"), 2)).toBe("Step 2");
		expect(stepForWeek(p("repeat"), 2)).toBe("Step 1");
		expect(stepForWeek(p("harder"), 2)).toBe("Step 2. If you feel good, add 1 more set.");
		expect(stepForWeek(plan({ weeks }), 3)).toBe("Slowly");
		expect(stepForWeek(plan({ weeks, weights: true }), 3)).toBe("Step 3");
	});
	it("swaps two days with their ticks, but not the minimum", () => {
		const r = swapDays(plan({ days }), tick([1, "#3"], [1, "minimum 1"]), 1, 4);
		expect(r.plan.days.map((d) => d.type)).toEqual(["rest", "long", "minimum", "normal", "normal"]);
		expect([...(r.done.get(4) ?? [])]).toEqual(["#3"]);
		expect([...(r.done.get(1) ?? [])]).toEqual(["minimum 1"]);
	});
	it("keeps finished days when a new plan is saved", () => {
		const next = plan({ days: days.map((d) => ({ ...d, type: "rest" as const, items: [] })) });
		const merged = mergePlan(plan({ days }), next, tick([1, "#3"], [5, "Easy run"]), 5);
		expect(merged.days.map((d) => d.type)).toEqual(["normal", "rest", "rest", "rest", "rest"]);
	});
	it("reads minutes and focus from words", () => {
		expect(["30 min", "1 h 15 min", "1,5 hours", "20-30 min", "3 x 8"].map(findMinutes)).toEqual([30, 75, 90, 30, null]);
		expect(["Run and walk", "Plank", "Squat", "Bench press", "Yoga", "Chess"].map(guessFocus)).toEqual(["Cardio", "Core", "Lower body", "Upper body", "Mobility", "Other"]);
	});
});
