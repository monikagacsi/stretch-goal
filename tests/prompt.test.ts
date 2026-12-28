import { describe, expect, it } from "vitest";
import { buildCorrection, buildPrompt, ranges } from "../src/core/prompt";
import { readAnswer } from "../src/core/reader";
import { defaultSetup, type PlanSource } from "../src/core/types";
import { goal, library } from "./helpers";

const prompt = (source: PlanSource, over = {}) => buildPrompt({ goal: goal(over), setup: defaultSetup(), source, library });
describe("the prompt", () => {
	it("never includes measurements, photos or the name of the goal", () => {
		const text = prompt("own", { measurements: [{ name: "Weight", value: 70.4, kind: "weight" }] });
		expect(text).not.toMatch(/70\.4|Weight:|photo|Spring reset/i);
		expect(text).toContain("3. Strong legs, lower body, 20 min");
	});
	it("asks for a full plan up to 3 months, and for 4 weeks when it is longer", () => {
		expect(prompt("own")).toContain("every day, 1 to 90");
		expect(prompt("own", { months: 12 })).toContain("days 1 to 28 only");
	});
	it("only offers the library when it is used", () => {
		expect(prompt("goal")).not.toContain("Strong legs");
		expect(prompt("existing")).toContain("exactly as written");
	});
	it("shows examples that the plugin can read itself", () => {
		for (const source of ["own", "goal", "both", "existing"] as const) {
			const examples = prompt(source).split("\n").filter((l) => /^(Day|Week) \d+ \|/.test(l));
			const r = readAnswer({ text: examples.join("\n"), totalDays: 90, start: "2027-01-01", setup: defaultSetup(), source, library });
			expect([r.leftOut, r.unknown.size, r.links]).toEqual([[], 0, []]);
			expect(r.days.length + r.weeks.length).toBe(examples.length);
		}
	});
	it("writes a correction", () => {
		expect(ranges([1, 2, 3, 7, 9, 10])).toBe("1 to 3, 7, 9, 10");
		expect(buildCorrection([4, 5, 6], [9], library)).toContain("Missing days: 4 to 6.");
	});
});
