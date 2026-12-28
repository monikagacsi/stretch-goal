export type DayType = "rest" | "minimum" | "normal" | "long";
export type PlanSource = "own" | "goal" | "both" | "existing";
export type Units = "metric" | "imperial";
export type GoalMonths = 1 | 3 | 6 | 9 | 12;
export type NextWeek = "plan" | "repeat" | "harder";

export const GOAL_LENGTHS: GoalMonths[] = [1, 3, 6, 9, 12];
export const DAY_TYPES: DayType[] = ["rest", "minimum", "normal", "long"];
export const PHOTO_SIDES = ["front", "side", "back", "face"] as const;
export type PhotoSide = (typeof PHOTO_SIDES)[number];

export interface Workout {
	id: number;
	title: string;
	focus: string;
	minutes: number;
	/** A path in the vault, or a web or file link. */
	source: string;
}

/** A workout in the plan: either a number from the library, or free text. */
export type PlanItem = { kind: "library"; id: number } | { kind: "text"; text: string };

export interface PlanDay {
	day: number;
	type: DayType;
	items: PlanItem[];
}

export interface PlanWeek {
	week: number;
	step: string;
	/** What to do instead when there are no weights at home. */
	withoutWeights: string;
}

export interface LighterWeek {
	week: number;
	reason: string;
	next: NextWeek;
}

export interface WeekSetup {
	/** Monday first. */
	types: DayType[];
	normalMinutes: number;
	longMinutes: number;
}

export interface Plan {
	source: PlanSource;
	setup: WeekSetup;
	weights: boolean;
	days: PlanDay[];
	weeks: PlanWeek[];
	lighter: LighterWeek[];
}

export interface Measurement {
	name: string;
	value: number | null;
	kind: "weight" | "length";
}

export interface Goal {
	name: string;
	start: string;
	months: GoalMonths;
	aims: string[];
	minimum: string[];
	level: string;
	hurts: string[];
	hurtsNote: string;
	gear: string[];
	units: Units;
	measurements: Measurement[];
}

/** What was ticked, by day number. Each entry is an item key. */
export type DoneMap = Map<number, Set<string>>;

export const defaultSetup = (): WeekSetup => ({
	types: ["normal", "long", "minimum", "normal", "normal", "long", "minimum"],
	normalMinutes: 35,
	longMinutes: 60,
});

export const emptyPlan = (): Plan => ({
	source: "own",
	setup: defaultSetup(),
	weights: false,
	days: [],
	weeks: [],
	lighter: [],
});

export const defaultMeasurements = (): Measurement[] => [
	{ name: "Weight", value: null, kind: "weight" },
	...["Waist", "Hips", "Chest", "Upper arm", "Thigh"].map(
		(name): Measurement => ({ name, value: null, kind: "length" }),
	),
];
