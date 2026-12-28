import { describe, expect, it } from "vitest";
import { dayDate, dayNumber, formatMinutes, formatRange, goalEnd, goalLength, isIsoDate, todayIso, weekOfDay, weekdayIndex } from "../src/core/dates";
import { GOAL_LENGTHS } from "../src/core/types";

describe("goal length", () => {
	it("ends the day before the same date", () => {
		expect(GOAL_LENGTHS.map((m) => goalEnd("2027-01-01", m))).toEqual([
			"2027-01-31", "2027-03-31", "2027-06-30", "2027-09-30", "2027-12-31",
		]);
		expect(GOAL_LENGTHS.map((m) => goalLength("2027-01-01", m))).toEqual([31, 90, 181, 273, 365]);
	});
	it("handles short months and leap years", () => {
		expect(goalEnd("2027-01-31", 1)).toBe("2027-02-27");
		expect(goalLength("2027-04-01", 12)).toBe(366);
		expect(goalEnd("2027-11-30", 3)).toBe("2028-02-28");
	});
});
describe("days", () => {
	it("counts from day 1 and crosses clock changes", () => {
		expect(dayDate("2027-01-01", 90)).toBe("2027-03-31");
		expect(dayNumber("2027-03-01", "2027-04-01")).toBe(32);
		expect(weekdayIndex("2027-01-01")).toBe(4);
		expect([1, 7, 8, 14, 15].map(weekOfDay)).toEqual([1, 1, 2, 2, 3]);
	});
	it("uses the local date for today", () => {
		expect(todayIso(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
		expect(todayIso(new Date(2027, 0, 5, 0, 1))).toBe("2027-01-05");
	});
	it("checks and formats", () => {
		expect([isIsoDate("2027-02-29"), isIsoDate("2028-02-29"), isIsoDate("soon")]).toEqual([false, true, false]);
		expect(formatRange("2027-01-01", "2027-01-07")).toBe("1 to 7 January");
		expect(formatRange("2027-01-29", "2027-02-04")).toBe("29 January to 4 February");
		expect([formatMinutes(45), formatMinutes(60), formatMinutes(305)]).toEqual(["45 min", "1 h", "5 h 5 min"]);
	});
});
