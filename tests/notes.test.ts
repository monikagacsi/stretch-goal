import { describe, expect, it } from "vitest";
import { DONE_BLOCK, PLAN_BLOCK, doneFromText, doneToText, libraryFromText, libraryToText, planFromText, planToText, readBlock, writeBlock } from "../src/core/notes";
import { convertMeasurement, measurementFromText, measurementToText, readNumber } from "../src/core/text";
import type { Plan } from "../src/core/types";
import { library, plan } from "./helpers";

const full: Plan = plan({
	source: "both", weights: true,
	days: [
		{ day: 1, type: "normal", items: [{ kind: "library", id: 3 }, { kind: "text", text: "Easy walk, 20 min https://example.com/a" }] },
		{ day: 2, type: "rest", items: [] },
	],
	weeks: [{ week: 1, step: "Add 1 kg", withoutWeights: "Go slower" }, { week: 2, step: "Same", withoutWeights: "" }],
	lighter: [{ week: 2, reason: "Busy week", next: "harder" }, { week: 3, reason: "", next: "plan" }],
});
describe("notes", () => {
	it("saves and reads everything back", () => {
		expect(planFromText(planToText(full))).toEqual(full);
		expect(libraryFromText(libraryToText(library))).toEqual(library);
		const done = new Map([[2, new Set(["minimum 1", "#3", "Easy walk, 20 min"])]]);
		expect(doneFromText(doneToText(done))).toEqual(done);
	});
	it("never touches the user's own text", () => {
		const note = "---\na: 1\n---\nMy notes\n\n```stretch-goal-plan\nold\n```\n\nMore $& notes\n";
		const next = writeBlock(note, PLAN_BLOCK, "new $1 $&");
		expect(next).toBe(note.replace("old", () => "new $1 $&"));
		expect(readBlock(next, PLAN_BLOCK)).toBe("new $1 $&\n");
		expect(readBlock(next, DONE_BLOCK)).toBeNull();
		expect(writeBlock("Hi\n", DONE_BLOCK, "x")).toBe("Hi\n\n```stretch-goal-done\nx\n```\n");
	});
	it("handles an empty block and Windows line ends", () => {
		expect(readBlock(writeBlock("", DONE_BLOCK, ""), DONE_BLOCK)?.trim()).toBe("");
		expect(planFromText("Day 1 | long | #2\r\nDay 2 | rest\r\n").days).toHaveLength(2);
	});
});
describe("measurements", () => {
	it("round trips and converts", () => {
		const m = { name: "Upper arm", value: 28.5, kind: "length" as const };
		expect(measurementFromText(measurementToText(m, "metric"))).toEqual(m);
		expect(measurementFromText("Waist: cm")).toEqual({ name: "Waist", value: null, kind: "length" });
		expect(measurementFromText(measurementToText({ ...m, value: null }, "imperial"))?.value).toBeNull();
		expect(convertMeasurement({ name: "Weight", value: 70, kind: "weight" }, "imperial").value).toBe(154.3);
		expect([readNumber("70,5"), readNumber(""), readNumber("abc"), readNumber("-3")]).toEqual([70.5, null, null, null]);
	});
});
