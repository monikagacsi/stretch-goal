import { Notice, Platform, TFile } from "obsidian";
import { dayDate, formatDate, formatLong, formatMinutes, weekOfDay } from "../core/dates";
import { itemsForDay, lighterWeek, longestRun, planDay, statsFor, stepForWeek, swapDays, toggleDone, type DayItem } from "../core/progress";
import type { LighterWeek, NextWeek, Plan } from "../core/types";
import { MoveModal } from "../modals";
import { button, chips, dropdown, facts, iconButton, note, pageTitle, row, section } from "../ui";
import type { PageContext } from "../view";
import { renderGrid } from "./grid";

const REASONS = ["", "Period", "Luteal phase", "Tired", "Unwell", "Busy week"];

export function renderProgress(body: HTMLElement, ctx: PageContext): void {
	const { data, memory, today, plugin, redraw, save } = ctx;
	const { totalDays, goal, plan } = data;
	const now = Math.max(1, Math.min(today, totalDays));
	const day = Math.max(1, Math.min(memory.day ?? now, totalDays));
	const show = (d: number) => { memory.day = d === now ? null : Math.max(1, Math.min(d, totalDays)); return redraw(); };

	if (today > totalDays) {
		const done = note(body);
		const line = row(done, "sg-spread");
		line.createSpan({ text: "This goal is finished. Well done for following it through!" });
		button(line, "See how it went", () => ctx.go("after"));
	}

	const items = itemsForDay(data, day);
	const left = items.filter((i) => !i.done && !i.optional).length;
	const status = today < 1 ? `Your goal starts on ${formatDate(goal.start)}.`
		: day > today ? "You can tick these on the day."
		: !items.length ? "Rest day. Nothing to do."
		: !left ? "All done."
		: `${items.filter((i) => i.done).length} of ${items.length} done.`;
	const main = body.createEl("section", { cls: "sg-section" });
	const title = pageTitle(main, formatLong(dayDate(goal.start, day)), `${day === today ? "Today, day" : "Day"} ${day} of ${totalDays}. ${status}`);
	title.addClass("sg-day-title");
	const nav = row(title);
	button(nav, "Today", () => show(now), { disabled: day === now });
	iconButton(nav, "chevron-left", "Day before", () => show(day - 1)).disabled = day <= 1;
	iconButton(nav, "chevron-right", "Next day", () => show(day + 1)).disabled = day >= totalDays;

	if (plan.days.length) {
		const week = weekOfDay(day);
		const box = note(main);
		const head = row(box, "sg-spread");
		const text = head.createSpan();
		text.createEl("strong", { text: `Week ${week}: ` });
		text.appendText(stepForWeek(plan, week) || "Follow the plan at your own pace.");
		lighterControls(head, box, plan, week, (change) => save(() => plugin.store.updatePlan(data.folder, change)));
	} else {
		const box = row(note(main), "sg-spread");
		box.createSpan({ text: "There is no plan yet." });
		button(box, "Make a plan", () => ctx.go("plan"));
	}

	const list = main.createDiv({ cls: "sg-list" });
	for (const item of items) {
		const line = list.createDiv({ cls: "sg-item" });
		const label = line.createEl("label");
		const box = label.createEl("input", { type: "checkbox" });
		box.checked = item.done;
		box.disabled = day > today;
		box.dataset["sgKey"] = `item ${item.key}`;
		box.addEventListener("change", () => void save(() => plugin.store.updateDone(data.folder, (done) => toggleDone(done, day, item.key))));
		const words = label.createSpan({ cls: "sg-item-text" });
		words.createEl("strong", { text: item.title });
		words.createSpan({ cls: "sg-muted", text: describeItem(item) });
		if (item.source) button(line, "Open", () => openSource(ctx, item.source), { label: `Open ${item.title}` });
	}
	const type = planDay(plan, day)?.type;
	if (type === "normal" || type === "long") {
		button(row(main), "Move these workouts to another day", () =>
			new MoveModal(plugin.app, day, data, (to) => void save(async () => {
				const swapped = swapDays(plan, data.done, day, to);
				await plugin.store.updatePlan(data.folder, () => swapped.plan);
				await plugin.store.updateDone(data.folder, () => swapped.done);
				new Notice(`Moved to ${formatLong(dayDate(goal.start, to))}.`);
			})).open());
	}

	const stats = section(body, "Statistics");
	const head = stats.querySelector<HTMLElement>(".sg-section-head");
	if (head) {
		chips(head, "Period", [{ value: "week" as const, text: `Week ${weekOfDay(day)}` }, { value: "goal" as const, text: "So far" }],
			(p) => p === memory.period, (p) => { memory.period = p; return redraw(); });
	}
	const first = (weekOfDay(day) - 1) * 7 + 1;
	const s = memory.period === "week" ? statsFor(data, first, first + 6) : statsFor(data, 1, now);
	const columns = stats.createDiv({ cls: "sg-columns" });
	const bars = columns.createDiv({ cls: "sg-bars" });
	if (!s.focus.length) bars.createDiv({ cls: "sg-muted", text: "No workouts planned in this time." });
	for (const f of s.focus) {
		const bar = bars.createDiv();
		const line = bar.createDiv({ cls: "sg-row sg-spread" });
		line.createSpan({ text: f.name });
		line.createSpan({ cls: "sg-muted", text: `${f.done} of ${f.planned} min` });
		const fill = bar.createDiv({ cls: "sg-track" }).createDiv();
		fill.style.width = `${f.planned ? Math.round((f.done / f.planned) * 100) : 0}%`;
	}
	facts(columns, [
		["Time done", formatMinutes(s.doneMinutes)],
		["Time planned", formatMinutes(s.plannedMinutes)],
		["Workout days done", `${s.workoutDays} of ${s.workoutDaysPlanned}`],
		["Daily minimum", `${s.minimumDays} of ${s.minimumDaysPlanned}`],
		["Longest run of days", String(longestRun(data, today))],
	]);

	const all = section(body, `${formatDate(goal.start)} to ${formatDate(dayDate(goal.start, totalDays))}`);
	renderGrid(all, ctx, day, (d) => void show(d));
	all.createEl("p", { cls: "sg-muted", text: "Press a square to open that day." });
}

const describeItem = (i: DayItem) =>
	[`${i.minutes} min`, i.isMinimum ? "daily minimum" : i.focus.toLowerCase(), i.optional ? "optional this week" : ""]
		.filter((t) => t && t !== "0 min").join(", ").replace(/^./, (c) => c.toUpperCase());

/** The button and choices for a lighter week. Used on the Plan page too. */
export function lighterControls(
	head: HTMLElement, below: HTMLElement, plan: Plan, week: number, update: (change: (p: Plan) => Plan) => unknown,
): void {
	const current = lighterWeek(plan, week);
	const others = (p: Plan) => p.lighter.filter((l) => l.week !== week);
	// Build on what is saved, not on what this page showed, so two quick choices are both kept.
	const set = (change: Partial<LighterWeek>) => update((p) => ({
		...p, lighter: [...others(p), { week, reason: "", next: "plan", ...lighterWeek(p, week), ...change }],
	}));
	button(head, current ? "Back to the normal week" : "Make this week lighter", () =>
		current ? update((p) => ({ ...p, lighter: others(p) })) : set({}), { key: `lighter ${week}` });
	if (!current) return;
	const choices = row(below);
	const reasons = REASONS.includes(current.reason) ? REASONS : [...REASONS, current.reason];
	dropdown(choices, "Reason, if you like", reasons.map((r) => ({ value: r, text: r || "No reason" })), current.reason, (reason) => set({ reason }));
	dropdown<NextWeek>(choices, "Next week", [
		{ value: "plan", text: "As planned" }, { value: "repeat", text: "Do this week’s step then" }, { value: "harder", text: "A bit harder" },
	], current.next, (next) => set({ next }));
	below.createDiv({ cls: "sg-small", text: "A lighter day still counts as a full day in your grid. The reason stays in your notes and is never added to the chatbot prompt." });
}

export async function openSource({ plugin, data }: PageContext, source: string): Promise<void> {
	if (/^[a-z][a-z0-9+.-]+:\/\//i.test(source)) {
		// Only open what a workout can be: a web page, or a file on this computer.
		if (!/^(?:https?|file):/i.test(source)) { new Notice("This kind of link can't be opened."); return; }
		if (/^file:/i.test(source) && Platform.isMobile) { new Notice("This file is on your computer. Open it there."); return; }
		window.open(source);
		return;
	}
	const file = plugin.app.vault.getAbstractFileByPath(source) ?? plugin.app.metadataCache.getFirstLinkpathDest(source, data.folder);
	if (!(file instanceof TFile)) { new Notice(`“${source}” was not found in your vault.`); return; }
	await plugin.app.workspace.getLeaf("tab").openFile(file);
}
