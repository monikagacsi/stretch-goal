import type { GoalMonths } from "./types";

export const COLOURS = ["moss", "berry", "marigold", "lavender", "sea"] as const;
export type Colour = (typeof COLOURS)[number];

const BY_LENGTH: Record<GoalMonths, Colour> = { 1: "moss", 3: "berry", 6: "marigold", 9: "lavender", 12: "sea" };

export const colourFor = (months: GoalMonths, choice: Colour | "length"): Colour =>
	choice === "length" ? BY_LENGTH[months] : choice;
