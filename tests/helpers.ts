import { defaultMeasurements, defaultSetup, emptyPlan, type Goal, type Plan, type Workout } from "../src/core/types";

export const library: Workout[] = [
	{ id: 1, title: "Upper body basics", focus: "Upper body", minutes: 20, source: "Workouts/upper.mp4" },
	{ id: 2, title: "Core in 15", focus: "Core", minutes: 15, source: "https://example.com/core" },
	{ id: 3, title: "Strong legs", focus: "Lower body", minutes: 20, source: "Workouts/legs.pdf" },
	{ id: 4, title: "Hip and back mobility", focus: "Mobility", minutes: 15, source: "https://example.com/hips" },
];
export const goal = (over: Partial<Goal> = {}): Goal => ({
	name: "Spring reset", start: "2027-01-01", months: 3, aims: ["Feel stronger"], minimum: ["Morning stretch, 10 min"],
	level: "I exercise sometimes", hurts: [], hurtsNote: "", gear: ["Mat"], units: "metric",
	measurements: defaultMeasurements(), ...over,
});
export const plan = (over: Partial<Plan> = {}): Plan => ({ ...emptyPlan(), setup: defaultSetup(), ...over });
