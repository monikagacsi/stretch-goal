import { WEEKDAYS, formatDate, goalLength, weekdayIndex } from "./dates";
import type { Goal, PlanSource, WeekSetup, Workout } from "./types";

/** Above this, chatbots tend to cut the answer short, so they write four weeks and the plugin repeats them. */
export const LONGEST_FULL_PLAN = 92;
export const REPEATED_DAYS = 28;
export const daysToAskFor = (goalDays: number): number => (goalDays > LONGEST_FULL_PLAN ? REPEATED_DAYS : goalDays);

export interface PromptInput {
	goal: Goal;
	setup: WeekSetup;
	source: PlanSource;
	library: Workout[];
}

const list = (items: string[]) => items.map((i) => i.trim()).filter(Boolean).join(", ");

export function buildPrompt({ goal, setup, source, library }: PromptInput): string {
	return source === "existing" ? existingPlanPrompt() : newPlanPrompt({ goal, setup, source, library });
}

function newPlanPrompt({ goal, setup, source, library }: PromptInput): string {
	const total = goalLength(goal.start, goal.months);
	const ask = daysToAskFor(total);
	const weeks = Math.ceil(total / 7);
	const weights = goal.gear.includes("Weights");
	const useLibrary = source !== "goal" && library.length > 0;
	const out: string[] = [`Make me a ${total}-day workout plan.`, ""];

	if (list(goal.aims)) out.push(`My goal: ${list(goal.aims)}.`);
	if (goal.level) out.push(`My level: ${goal.level}.`);
	if (goal.hurts.length) {
		out.push(`Go easy on: ${list(goal.hurts).toLowerCase()}${goal.hurtsNote ? ` (${goal.hurtsNote})` : ""}.`);
	}
	out.push(`I have at home: ${list(goal.gear).toLowerCase() || "no equipment"}.${weights ? "" : " No weights."}`);
	out.push(`My week: ${setup.types.map((t, i) => `${WEEKDAYS[i]} ${t}`).join(", ")}.`);
	out.push(`Day 1 is ${WEEKDAYS[weekdayIndex(goal.start)]} ${formatDate(goal.start)}. Week 1 is days 1 to 7.`);
	out.push(`Normal workouts are about ${setup.normalMinutes} minutes. Long workouts are about ${setup.longMinutes} minutes.`);
	if (list(goal.minimum)) {
		out.push(`Every day except rest days also has my daily minimum: ${list(goal.minimum)}. Do not list it.`);
	}

	out.push("");
	if (useLibrary) {
		out.push("Use these workouts, by number:");
		out.push(...library.map((w) => `${w.id}. ${w.title}, ${w.focus.toLowerCase()}${w.minutes ? `, ${w.minutes} min` : ""}`));
	}
	if (source === "own") {
		out.push("Do not add other workouts.");
	} else {
		out.push(useLibrary
			? "You may add a few of your own, in a few words with minutes."
			: "I have no workout files. Suggest the workouts yourself, in a few words with minutes.");
		out.push("Only add a link if you are sure it exists.");
	}

	out.push(
		"", "Keep it safe:",
		"Start easy and build up slowly. Change one thing at a time.",
		"Make every fourth or fifth week easier.",
		"For each step that uses weights, also give a way without them.",
		"", "Answer only with lines like these. No introduction, no tips, no table.",
	);
	if (ask < total) {
		out.push(
			`Write days 1 to ${ask} only. I will repeat them until day ${total}.`,
			`Then write one line for every week, 1 to ${weeks}, saying what gets harder.`,
		);
	} else {
		out.push(`Write one line for every day, 1 to ${total}. Then write one line for every week, 1 to ${weeks}.`);
	}
	const a = library[0]?.id ?? 1;
	const b = library[1]?.id ?? 2;
	out.push(
		useLibrary ? `Day 1 | normal | ${a}, ${b}` : "Day 1 | normal | Strength at home, 30 min",
		...(source === "goal" || !useLibrary ? ["Day 2 | long | Run and walk, 45 min; Stretching, 15 min"] : []),
		...(source === "both" && useLibrary ? [`Day 2 | long | ${a}; Easy walk, 20 min`] : []),
		"Day 3 | minimum", "Day 4 | rest", "Week 6 | Add 1 to 2 kg | No weights: lower slowly, for 3 counts",
	);
	return out.join("\n");
}

function existingPlanPrompt(): string {
	return [
		"Rewrite my workout plan below as short lines.", "",
		"Keep every exercise, set, repeat and weight exactly as written.",
		"Do not add, remove or improve anything.",
		'If something is unclear, write "check" on that line.', "",
		"Answer only with lines like these. No introduction, no tips, no table.",
		"Write one line for every day, counting from day 1. If the plan has notes for a week, add a line for that week.",
		"Use normal for most workouts, long for workouts of an hour or more, and rest for days off.",
		"Put ; between exercises.",
		"Day 1 | normal | Squat 3 x 8; Press 3 x 8", "Day 2 | rest", "Week 2 | Add 1 repeat to each set", "",
		"My plan:",
	].join("\n");
}

export function buildCorrection(missing: number[], unknown: number[], library: Workout[]): string {
	const out = ["Your answer was not complete. Please send only the lines below, in the same form as before.", ""];
	if (missing.length) out.push(`Missing days: ${ranges(missing)}.`);
	if (unknown.length) {
		out.push(`These workout numbers are not in my list: ${unknown.join(", ")}. Use only ${library.map((w) => w.id).join(", ")}.`);
	}
	out.push("", "Day 1 | normal | ...", "No introduction and no tips.");
	return out.join("\n");
}

/** [1,2,3,7] becomes "1 to 3, 7". */
export function ranges(days: number[]): string {
	const sorted = [...days].sort((x, y) => x - y);
	const out: string[] = [];
	for (let i = 0; i < sorted.length; i++) {
		const from = sorted[i] as number;
		let to = from;
		while (sorted[i + 1] === to + 1) to = sorted[++i] as number;
		out.push(from === to ? `${from}` : to === from + 1 ? `${from}, ${to}` : `${from} to ${to}`);
	}
	return out.join(", ");
}
