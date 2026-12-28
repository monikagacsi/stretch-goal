import { describe, expect, it } from "vitest";
import { fillMissing, readAnswer, removeLinks, repeatDays, repeatWeeks, replaceUnknown, type ReadInput } from "../src/core/reader";
import { itemKey } from "../src/core/text";
import { defaultSetup } from "../src/core/types";
import { library } from "./helpers";

const read = (text: string, over: Partial<ReadInput> = {}) =>
	readAnswer({ text, totalDays: 31, start: "2027-01-01", setup: defaultSetup(), source: "own", library, ...over });
const short = (r: ReturnType<typeof read>) => r.days.map((d) => `${d.day} ${d.type} ${d.items.map(itemKey).join("; ")}`.trim());

describe("reading an answer", () => {
	it("reads the form that the prompt asks for", () => {
		const r = read("Day 1 | normal | 3, 2\nDay 2 | long | 1, 3, 4\nDay 3 | minimum\nDay 4 | rest\nWeek 1 | Learn the moves\nWeek 2 | Add 1 to 2 kg | No weights: lower slowly");
		expect(short(r)).toEqual(["1 normal #3; #2", "2 long #1; #3; #4", "3 minimum", "4 rest"]);
		expect(r.weeks[1]).toEqual({ week: 2, step: "Add 1 to 2 kg", withoutWeights: "lower slowly" });
		expect([r.leftOut, r.missing, r.links, r.unknown.size]).toEqual([[], [], [], 0]);
	});
	it("leaves out chatter and reports it", () => {
		const r = read("Great goal! Here is your plan:\n\nDay 1 | normal | 3\n---\nRemember to drink water.\nWould you like a meal plan too?");
		expect(short(r)).toEqual(["1 normal #3"]);
		expect(r.leftOut).toHaveLength(3);
	});
	it("copes with tables, bold text, lists and code marks", () => {
		const r = read("```\n| Day | Type | Workouts |\n|---|---|---|\n| Day 1 | Normal | 3, 2 |\n| **Day 2** | Long | 1 and 3 |\n- Day 3: minimum\n* **Day 4** - Rest day\n1. Day 5: normal: 4\n```");
		expect(short(r)).toEqual(["1 normal #3; #2", "2 long #1; #3", "3 minimum", "4 rest", "5 normal #4"]);
	});
	it("understands numbers with names, and names alone", () => {
		const r = read("Day 1 | short | 3. Strong legs, 2. Core in 15\nDay 2 | normal | strong legs\nDay 3 | normal | 1 (Upper body basics)");
		expect(short(r)).toEqual(["1 normal #3; #2", "2 normal #3", "3 normal #1"]);
	});
	it("expands ranges and ignores days outside the goal and repeats", () => {
		const r = read("Day 1-3 | normal | 1\nDay 2 | rest\nDay 32 | normal | 1\nDay 0 | rest");
		expect(short(r)).toEqual(["1 normal #1", "2 normal #1", "3 normal #1"]);
		expect(r.leftOut).toHaveLength(3);
	});
	it("finds missing days and unknown workouts", () => {
		const r = read("Day 1 | normal | 9, 2\nDay 4 | normal | 9");
		expect(r.missing).toEqual([2, 3]);
		expect(r.unknown.get(9)).toEqual([1, 4]);
		expect(replaceUnknown(r.days, 9, 2)[1]?.items).toEqual([{ kind: "library", id: 2 }]);
		expect(replaceUnknown(r.days, 9, null)[1]?.items).toEqual([]);
	});
	it("keeps commas inside described workouts, and finds added links", () => {
		const r = read("Day 1 | normal | Strength at home, 30 min, https://example.com/a?b=1\nDay 2 | long | Run and walk, 45 min; Stretching, 15 min", { source: "goal" });
		expect(r.days[0]?.items).toHaveLength(1);
		expect(r.days[1]?.items).toHaveLength(2);
		expect(r.links).toEqual([{ day: 1, url: "https://example.com/a?b=1" }]);
		expect(removeLinks(r.days)[0]?.items).toEqual([{ kind: "text", text: "Strength at home, 30 min" }]);
	});
	it("keeps a trainer's plan as written", () => {
		const r = read("Day 1 | normal | Squat 3 x 8, 60 kg; Press 3 x 8\nDay 2 | normal | Row 3 x 10 check", { source: "existing" });
		expect(r.days[0]?.items.map(itemKey)).toEqual(["Squat 3 x 8, 60 kg", "Press 3 x 8"]);
		expect(r.unclear).toEqual([2]);
	});
	it("guesses the kind of day when it is not given", () => {
		expect(short(read("Day 1: 1, 2\nDay 2: 1, 2, 3\nDay 3: rest"))).toEqual(["1 normal #1; #2", "2 long #1; #2; #3", "3 rest"]);
	});
	it("shortens very long text and survives nonsense", () => {
		const r = read(`Day 1 | normal | ${"very ".repeat(100)}`, { source: "goal" });
		expect(itemKey(r.days[0]!.items[0]!).length).toBeLessThanOrEqual(160);
		expect(read("").days).toEqual([]);
		expect(read("Day | | \nDay x\n<script>alert(1)</script>").days).toEqual([]);
	});
});
describe("finishing a plan", () => {
	it("fills gaps from the same weekday", () => {
		const r = read("Day 1 | normal | 1\nDay 2 | long | 3\nDay 9 | long | 4");
		const days = fillMissing(r.days, r.missing, "2027-01-01", defaultSetup());
		expect(days).toHaveLength(9);
		expect(days[7]).toEqual({ day: 8, type: "normal", items: [{ kind: "library", id: 1 }] });
	});
	it("repeats whole weeks until the goal ends", () => {
		const r = read("Day 1 | normal | 1\nDay 2 | rest\nDay 5 | long | 3\nWeek 1 | Easy", { totalDays: 90 });
		const days = repeatDays(r.days, 90);
		expect(days).toHaveLength(90);
		expect([days[7]?.type, days[8]?.type, days[11]?.type, days[5]?.type]).toEqual(["normal", "rest", "long", "rest"]);
		expect(repeatWeeks(r.weeks, 5, 90)).toHaveLength(13);
	});
});
