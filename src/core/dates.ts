import type { GoalMonths } from "./types";

const DAY_MS = 86_400_000;
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const MONTHS = [
	"January", "February", "March", "April", "May", "June",
	"July", "August", "September", "October", "November", "December",
];

/** Dates are plain "2027-01-31" text, and all maths is done in UTC, so clock changes can't shift a day. */
const toTime = (iso: string): number => {
	const [y, m, d] = iso.split("-").map(Number);
	return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};
const toIso = (time: number): string => new Date(time).toISOString().slice(0, 10);

export function isIsoDate(value: unknown): value is string {
	return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && toIso(toTime(value)) === value;
}

export function todayIso(now = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const addDays = (iso: string, days: number): string => toIso(toTime(iso) + days * DAY_MS);
export const daysBetween = (from: string, to: string): number =>
	Math.round((toTime(to) - toTime(from)) / DAY_MS);

/** 0 is Monday, 6 is Sunday. */
export const weekdayIndex = (iso: string): number => (new Date(toTime(iso)).getUTCDay() + 6) % 7;

/** The last day of a goal. One month from 1 January ends on 31 January. */
export function goalEnd(start: string, months: GoalMonths): string {
	const [y, m, d] = start.split("-").map(Number) as [number, number, number];
	const lastOfMonth = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
	return toIso(Date.UTC(y, m - 1 + months, Math.min(d, lastOfMonth)) - DAY_MS);
}

export const goalLength = (start: string, months: GoalMonths): number =>
	daysBetween(start, goalEnd(start, months)) + 1;

export const dayDate = (start: string, day: number): string => addDays(start, day - 1);
export const dayNumber = (start: string, date: string): number => daysBetween(start, date) + 1;

/** Week 1 is days 1 to 7, whatever weekday the goal starts on. */
export const weekOfDay = (day: number): number => Math.floor((day - 1) / 7) + 1;

const parts = (iso: string) => {
	const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
	return { y, month: MONTHS[m - 1] ?? "", d };
};
export const formatDate = (iso: string, withYear = false): string => {
	const { y, month, d } = parts(iso);
	return `${d} ${month}${withYear ? ` ${y}` : ""}`;
};
export const formatLong = (iso: string): string => `${WEEKDAYS[weekdayIndex(iso)]}, ${formatDate(iso)}`;
export const formatRange = (from: string, to: string): string => {
	const a = parts(from);
	const b = parts(to);
	if (from === to) return formatDate(from);
	return a.month === b.month && a.y === b.y ? `${a.d} to ${formatDate(to)}` : `${formatDate(from)} to ${formatDate(to)}`;
};
export const formatMinutes = (minutes: number): string => {
	const m = Math.round(minutes);
	if (m < 60) return `${m} min`;
	return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
};
