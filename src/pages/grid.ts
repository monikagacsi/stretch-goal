import { MONTHS, dayDate, formatLong, weekdayIndex } from "../core/dates";
import { stateOfDay, type DayState } from "../core/progress";
import { swatch } from "../ui";
import type { PageContext } from "../view";

const LEVEL_NAMES = ["missed", "minimum done", "part of the workout done", "normal day done", "long day done"];
const describe = (s: DayState) => (s.kind === "future" ? "still to come" : s.kind === "rest" ? "rest day" : LEVEL_NAMES[s.level] ?? "");

/** One square per day, one column per calendar week. The arrow keys move between days. */
export function renderGrid(parent: HTMLElement, ctx: PageContext, selected: number | null, onPick: (day: number) => void): void {
	const { data, today } = ctx;
	const lead = weekdayIndex(data.goal.start);
	const columns = Math.ceil((lead + data.totalDays) / 7);
	const wrap = parent.createDiv({ cls: "sg-grid-scroll" });
	const grid = wrap.createDiv({ cls: "sg-grid", attr: { role: "group", "aria-label": "All days of this goal" } });
	grid.style.setProperty("--sg-columns", String(columns));

	const months: { name: string; column: number }[] = [];
	for (let day = 1; day <= data.totalDays; day++) {
		const date = dayDate(data.goal.start, day);
		if (day > 1 && !date.endsWith("-01")) continue;
		months.push({ name: MONTHS[Number(date.slice(5, 7)) - 1] ?? "", column: Math.floor((lead + day - 1) / 7) + 1 });
	}
	months.forEach(({ name, column }, i) => {
		// A goal that starts late in a month has no room for that month's name.
		const room = (months[i + 1]?.column ?? columns + 1) - column;
		if (room < 2 && i < months.length - 1) return;
		const label = grid.createSpan({ cls: "sg-month", text: columns > 30 || room < 3 ? name.slice(0, 3) : name, attr: { "aria-hidden": "true" } });
		label.style.gridColumn = `${column} / span ${Math.max(1, room)}`;
	});
	const squares: HTMLButtonElement[] = [];
	const focusDay = selected ?? Math.max(1, Math.min(today, data.totalDays));
	for (let day = 1; day <= data.totalDays; day++) {
		const state = stateOfDay(data, day, today);
		const index = lead + day - 1;
		const text = `${formatLong(dayDate(data.goal.start, day))}: ${describe(state)}`;
		const square = grid.createEl("button", {
			cls: `sg-day sg-level-${state.kind === "level" ? state.level : state.kind}${day === selected ? " is-selected" : ""}${day === today ? " is-today" : ""}`,
			attr: { type: "button", "aria-label": text, tabindex: day === focusDay ? "0" : "-1" },
		});
		square.style.gridColumn = String(Math.floor(index / 7) + 1);
		square.style.gridRow = String((index % 7) + 2);
		square.dataset["sgKey"] = `day ${day}`;
		square.addEventListener("click", () => onPick(day));
		squares.push(square);
	}
	grid.addEventListener("keydown", (e) => {
		const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
		const at = squares.findIndex((s) => s === e.target);
		if (!step || at < 0) return;
		e.preventDefault();
		squares[Math.max(0, Math.min(squares.length - 1, at + step))]?.focus();
	});

	const legend = parent.createDiv({ cls: "sg-legend" });
	for (const [level, name] of [["0", "Missed"], ["rest", "Rest day"], ["1", "Minimum"], ["2", "Part done"], ["3", "Normal day"], ["4", "Long day"]] as const) {
		const item = legend.createSpan();
		swatch(item, level);
		item.appendText(name);
	}
}
