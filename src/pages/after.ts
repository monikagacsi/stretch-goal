import { dayDate, formatDate, formatLong, formatMinutes } from "../core/dates";
import { longestRun, statsFor } from "../core/progress";
import { readNumber, unitLabel } from "../core/text";
import { PHOTO_SIDES } from "../core/types";
import type { CarryOver } from "../store";
import { button, checkbox, facts, note, pageTitle, row, section } from "../ui";
import type { PageContext } from "../view";
import { renderGrid } from "./grid";
import { SIDE_NAMES, photoSlot } from "./photos";

const KEEP: [keyof CarryOver, string][] = [
	["measurements", "Measurements, as the new start"], ["photos", "Photos, as the new start"], ["about", "About you"],
	["week", "My week"], ["minimum", "Daily minimum"], ["plan", "The same plan"],
];

export function renderAfter(body: HTMLElement, ctx: PageContext): void {
	const { data, plugin, save, today, memory } = ctx;
	const { goal, totalDays, after, folder } = data;
	const end = dayDate(goal.start, totalDays);
	pageTitle(body, "How did it go?", `${goal.name || "New goal"}, ${formatDate(goal.start)} to ${formatDate(end, true)}.`);
	if (today <= totalDays) {
		note(body, today < 1 ? `Your goal starts on ${formatDate(goal.start)}.` : `${totalDays - today + 1} days to go. You can already fill things in and come back later.`);
	}

	const compare = section(body, "Before and after");
	const columns = compare.createDiv({ cls: "sg-columns" });
	const pair = columns.createDiv({ cls: "sg-pair" });
	photoSlot(pair, ctx, "before", "front", "Front, before");
	photoSlot(pair, ctx, "after", "front", "Front, after");
	const table = columns.createDiv({ cls: "sg-table-scroll" }).createEl("table", { cls: "sg-table sg-numbers" });
	const head = table.createTHead().insertRow();
	for (const name of ["Measure", "Before", "After", "Change"]) head.createEl("th", { text: name, attr: { scope: "col" } });
	const rows = table.createTBody();
	for (const m of goal.measurements) {
		const now = after.measurements.find((a) => a.name === m.name)?.value ?? null;
		const line = rows.insertRow();
		line.createEl("th", { text: `${m.name}, ${unitLabel(m.kind, goal.units)}`, attr: { scope: "row" } });
		line.createEl("td", { text: m.value === null ? "–" : m.value.toFixed(1) });
		const input = line.createEl("td").createEl("input", {
			type: "text", value: now === null ? "" : String(now), attr: { inputmode: "decimal", "aria-label": `${m.name} after, in ${unitLabel(m.kind, goal.units)}` },
		});
		input.dataset["sgKey"] = `after ${m.name}`;
		input.addEventListener("change", () => void save(() => plugin.store.updateAfter(folder, (a) => {
			a.measurements = [...a.measurements.filter((x) => x.name !== m.name), { ...m, value: readNumber(input.value) }];
		}, goal.units)));
		const change = m.value === null || now === null ? null : Math.round((now - m.value) * 10) / 10;
		line.createEl("td", { text: change === null ? "–" : `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change).toFixed(1)}` });
	}

	const did = section(body, "What you did");
	const upTo = Math.max(0, Math.min(today, totalDays));
	const s = statsFor(data, 1, upTo);
	facts(did, [
		["Time in all", formatMinutes(s.doneMinutes)],
		["Workout days done", `${s.workoutDays} of ${s.workoutDaysPlanned}`],
		["Daily minimum", `${s.minimumDays} of ${s.minimumDaysPlanned}`],
		["Longest run of days", String(longestRun(data, today))],
	]);
	const hint = "Press a square to see that day.";
	const words = createEl("p", { cls: "sg-muted", text: hint, attr: { role: "status" } });
	renderGrid(did, ctx, null, (day) => {
		const square = did.querySelector<HTMLElement>(`[data-sg-key="day ${day}"]`);
		did.findAll(".sg-day.is-selected").forEach((el) => el.removeClass("is-selected"));
		square?.addClass("is-selected");
		words.setText(`${square?.getAttribute("aria-label") ?? formatLong(dayDate(goal.start, day))}.`);
	});
	did.append(words);

	const reached = section(body, "What you reached");
	if (!goal.aims.length) reached.createEl("p", { cls: "sg-muted", text: "You did not write down what you wanted to reach. You can still add it on the Before page." });
	const list = reached.createDiv();
	for (const aim of goal.aims) {
		checkbox(list, aim, after.reached.includes(aim), (on) => save(() => plugin.store.updateAfter(folder, (a) => {
			a.reached = on ? [...new Set([...a.reached, aim])] : a.reached.filter((r) => r !== aim);
		}, goal.units)));
	}

	const more = section(body, "More photos").createDiv({ cls: "sg-photo-sets" });
	for (const side of PHOTO_SIDES.filter((x) => x !== "front")) {
		const set = more.createDiv();
		set.createEl("h3", { text: SIDE_NAMES[side] });
		const two = set.createDiv({ cls: "sg-pair" });
		photoSlot(two, ctx, "before", side, "Before");
		photoSlot(two, ctx, "after", side, "After");
	}

	const next = body.createDiv({ cls: "sg-panel" });
	next.createEl("h2", { text: "Create your next goal" });
	next.createEl("p", { cls: "sg-muted", text: "This opens a fresh Before page in a new folder. This goal stays as it is." });
	next.createDiv({ cls: "sg-label", text: "Bring with you" });
	const keep = row(next, "sg-keep");
	for (const [key, text] of KEEP) checkbox(keep, text, memory.keep[key], (on) => { memory.keep[key] = on; });
	const create = button(row(next), "Create next goal", async () => {
		create.disabled = true;
		let folderOfNext = "";
		await save(async () => { folderOfNext = await plugin.store.createNextGoal(data, memory.keep); });
		if (folderOfNext) await ctx.view.goTo(folderOfNext, "before");
	}, { cta: true });
}
