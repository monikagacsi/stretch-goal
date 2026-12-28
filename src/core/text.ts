import type { Measurement, PlanItem, Units, Workout } from "./types";

const URL_PATTERN = /(?:https?|file):\/\/[^\s<>|)\]]+/i;

export function findLink(text: string): string | null {
	return URL_PATTERN.exec(text)?.[0].replace(/[.,;]+$/, "") ?? null;
}

/** The text without its link, ready to show. */
export function withoutLink(text: string): string {
	const link = findLink(text);
	if (!link) return text.trim();
	return text
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(link, "")
		.replace(/\(\s*\)/g, "")
		.replace(/[\s,;:–-]+$/, "")
		.trim();
}

/** Finds "30 min", "1 h" or "1 h 15 min". */
export function findMinutes(text: string): number | null {
	const hours = /(\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i.exec(text);
	const minutes = /(\d+)\s*(?:-|–|to)?\s*(\d+)?\s*(?:min|mins|minute|minutes)\b/i.exec(text);
	if (!hours && !minutes) return null;
	const h = hours ? Number((hours[1] ?? "0").replace(",", ".")) * 60 : 0;
	const m = minutes ? Number(minutes[2] ?? minutes[1]) : 0;
	return Math.round(h + m);
}

/** "Yoga, 5 min / Stretch, 5 min" takes turns: the first on odd days, the second on even days. */
export function minimumForDay(line: string, day: number): string {
	const turns = line.split(/\s+\/\s+/).map((t) => t.trim()).filter(Boolean);
	return turns[(day - 1) % Math.max(1, turns.length)] ?? line.trim();
}

export const FOCUS_OPTIONS = [
	"Upper body", "Lower body", "Core", "Glutes", "Inner thighs", "Posture", "Mobility", "Cardio", "Full body", "Other",
];

const FOCUS_WORDS: [string, RegExp][] = [
	["Inner thighs", /inner.?thigh|adductor/i],
	["Glutes", /glute|booty|butt|hip thrust/i],
	["Posture", /posture|neck|upper back|scapula/i],
	["Core", /\bcore\b|\babs?\b|plank|crunch/i],
	["Mobility", /stretch|yoga|mobility|flexib|pilates|foam roll/i],
	["Cardio", /\brun|\bjog|walk|bike|cycl|swim|row(?:ing)? machine|cardio|hiit|\b5 ?k|\b10 ?k|skip|interval/i],
	["Lower body", /lower.?body|\blegs?\b|squat|lunge|deadlift|thigh|calf|calves/i],
	["Upper body", /upper.?body|\barms?\b|push.?up|pull.?up|press|chest|shoulder|\brows?\b|bicep|tricep|\bback\b/i],
	["Full body", /full.?body|circuit|strength|total body/i],
];

export function guessFocus(text: string): string {
	return FOCUS_WORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? "Other";
}

export const findWorkout = (library: Workout[], id: number) => library.find((w) => w.id === id);

/** How an item is written in the notes and remembered when it is ticked. */
export function itemKey(item: PlanItem): string {
	return item.kind === "library" ? `#${item.id}` : cleanText(item.text);
}

/** Keeps free text safe inside one line of a plan. */
export const cleanText = (text: string): string => text.replace(/[|;\r\n]+/g, ",").replace(/\s+/g, " ").trim();

const KG_TO_LB = 2.20462262;
const CM_TO_IN = 1 / 2.54;
export function convertMeasurement(m: Measurement, to: Units): Measurement {
	if (m.value === null) return m;
	const factor = m.kind === "weight" ? KG_TO_LB : CM_TO_IN;
	const value = to === "imperial" ? m.value * factor : m.value / factor;
	return { ...m, value: Math.round(value * 10) / 10 };
}
export const unitLabel = (kind: Measurement["kind"], units: Units): string =>
	kind === "weight" ? (units === "metric" ? "kg" : "lb") : units === "metric" ? "cm" : "in";

export function measurementToText(m: Measurement, units: Units): string {
	return `${m.name}: ${m.value ?? ""} ${unitLabel(m.kind, units)}`.replace(/:\s+/, ": ");
}
export function measurementFromText(text: string): Measurement | null {
	const match = /^(.+?):\s*(-?\d+(?:[.,]\d+)?)?\s*(kg|lb|cm|in)\s*$/i.exec(text.trim());
	if (!match) return null;
	const unit = (match[3] ?? "").toLowerCase();
	return {
		name: (match[1] ?? "").trim(),
		value: match[2] ? Number(match[2].replace(",", ".")) : null,
		kind: unit === "kg" || unit === "lb" ? "weight" : "length",
	};
}
/** Reads "70,5" and "70.5". Empty or unreadable text gives null. */
export function readNumber(text: string): number | null {
	const value = Number(text.trim().replace(",", "."));
	return text.trim() !== "" && Number.isFinite(value) && value >= 0 ? value : null;
}
