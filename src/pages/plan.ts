import { Notice } from "obsidian";
import { WEEKDAYS, dayDate, formatDate, formatLong, formatRange, weekOfDay } from "../core/dates";
import { describeItem, lighterWeek, mergePlan, planDay, plannedStep, stepForWeek } from "../core/progress";
import { REPEATED_DAYS, buildCorrection, buildPrompt, daysToAskFor, ranges } from "../core/prompt";
import { daysFromSetup, fillMissing, readAnswer, removeLinks, repeatDays, repeatWeeks, replaceUnknown } from "../core/reader";
import { findMinutes } from "../core/text";
import type { DayType, Plan, PlanDay, PlanSource, Workout } from "../core/types";
import { DAY_NAMES, DayModal, FilesModal, LinksModal, WorkoutModal, type NewWorkout } from "../modals";
import { button, chips, dropdown, field, iconButton, note, pageTitle, row, swatch } from "../ui";
import type { Draft, PageContext } from "../view";
import { lighterControls, openSource } from "./progress";

const LEVEL_OF: Record<DayType, string> = { rest: "rest", minimum: "1", normal: "3", long: "4" };
const SOURCES: { value: PlanSource; text: string }[] = [
	{ value: "own", text: "My own workouts" }, { value: "goal", text: "Only my goal" },
	{ value: "both", text: "Both" }, { value: "existing", text: "A plan I already have" },
];

export function renderPlan(body: HTMLElement, ctx: PageContext): void {
	pageTitle(body, "Make your plan", "Let any AI chatbot arrange it, add a plan you already have, or fill in the days yourself.");
	stepSource(step(body, 1, "Where does your plan come from?", "Make a new one with a chatbot, or add one you already have."), ctx);
	const existing = ctx.data.plan.source === "existing";
	stepWeek(step(body, 2, "Choose your week", existing
		? "Nothing to do here. The plan you add already decides the days."
		: "You decide how many days you exercise and rest. Pick one of these four for each day."), ctx, existing);
	stepPrompt(step(body, 3, existing ? "Turn your plan into lines" : "Copy this into any AI chatbot", existing
		? "Skip this if your plan has one line per day. If not, copy this into a chatbot and add your plan under it, as text, photo or PDF."
		: "It includes your goal, activity level, sore spots, equipment and week. Photos and measurements stay out."), ctx);
	stepAnswer(step(body, 4, "Paste the answer here", existing
		? "Paste your plan, or the lines from the chatbot. Compare them with the original before you save."
		: "Paste all of it. The plugin keeps the day and week lines and leaves out the rest."), ctx);
	stepWhole(step(body, 5, "Look over the whole plan", "Each week shows its days and what gets harder. Press a week to open it."), ctx);
}

function step(body: HTMLElement, number: number, title: string, text: string): HTMLElement {
	const el = body.createEl("section", { cls: "sg-step" });
	el.createSpan({ cls: "sg-number", text: String(number), attr: { "aria-hidden": "true" } });
	const inner = el.createDiv({ cls: "sg-section" });
	const head = inner.createDiv();
	head.createEl("h2", { text: title });
	head.createEl("p", { cls: "sg-muted", text });
	return inner;
}

const usesLibrary = (source: PlanSource) => source === "own" || source === "both";

function stepSource(el: HTMLElement, ctx: PageContext) {
	const { data, plugin, save, memory } = ctx;
	const { source } = data.plan;
	chips(el, "Plan source", SOURCES, (s) => s === source, (s) => {
		memory.draft = null;
		return save(() => plugin.store.updatePlan(data.folder, (p) => ({ ...p, source: s })));
	});
	if (source === "existing") {
		el.createEl("p", { text: "For a plan from a trainer, a book or an app. Your workouts stay exactly as they were written." });
	} else if (source === "goal") {
		el.createEl("p", { text: "No files needed. The chatbot suggests each workout in words, such as “Run and walk, 30 min”." });
	}
	if (!usesLibrary(source)) return;
	if (source === "both") el.createEl("p", { text: "The chatbot uses your list first and fills the gaps with its own ideas." });

	const add = (workouts: NewWorkout[]) => void save(async () => {
		await plugin.store.updateLibrary((library) => {
			let id = Math.max(0, ...library.map((w) => w.id));
			return [...library, ...workouts.map((w): Workout => ({ ...w, id: ++id }))];
		});
		new Notice(workouts.length === 1 ? "Added 1 workout." : `Added ${workouts.length} workouts.`);
	});
	if (data.library.length) {
		const table = el.createDiv({ cls: "sg-table-scroll" }).createEl("table", { cls: "sg-table" });
		const head = table.createTHead().insertRow();
		for (const name of ["No.", "Title", "From", "Focus", "Minutes", ""]) {
			head.createEl("th", { text: name, attr: { scope: "col", ...(name ? {} : { "aria-label": "Change" }) } });
		}
		const rows = table.createTBody();
		for (const w of data.library) {
			const line = rows.insertRow();
			line.createEl("td", { text: String(w.id) });
			line.createEl("td", { text: w.title });
			line.createEl("td", { text: kindOf(w.source) });
			line.createEl("td", { text: w.focus });
			line.createEl("td", { text: w.minutes ? String(w.minutes) : "?" });
			iconButton(line.createEl("td"), "pencil", `Change ${w.title}`, () => new WorkoutModal(plugin.app, w,
				(next) => void save(() => plugin.store.updateLibrary((l) => l.map((x) => (x.id === w.id ? { ...next, id: w.id } : x)))),
				() => void save(() => plugin.store.updateLibrary((l) => l.filter((x) => x.id !== w.id))),
			).open());
		}
		if (data.library.some((w) => !w.minutes)) {
			el.createEl("p", { cls: "sg-muted", text: "Fill in the minutes marked with ?, so the plan fits your days." });
		}
	} else {
		el.createEl("p", { cls: "sg-muted", text: "Add videos, PDFs or notes from your vault, YouTube links or web pages. Your list is shared by all your goals." });
	}
	const buttons = row(el);
	button(buttons, "Add files", () => new FilesModal(plugin.app, new Set(data.library.map((w) => w.source)),
		(f) => plugin.store.pageOf(f) !== null || plugin.store.isLibrary(f.path), add).open());
	button(buttons, "Add links", () => new LinksModal(plugin.app, add).open());
}

function kindOf(source: string): string {
	if (/^https?:\/\/(?:[\w-]+\.)*(?:youtube\.com|youtu\.be)\//i.test(source)) return "YouTube";
	if (/^https?:/i.test(source)) return "Web link";
	const type = /\.([a-z0-9]+)$/i.exec(source)?.[1]?.toLowerCase() ?? "";
	const name = type === "pdf" ? "PDF" : type === "md" ? "Note" : ["mp3", "m4a", "ogg", "wav"].includes(type) ? "Sound file" : type ? "Video file" : "File";
	return /^file:/i.test(source) ? `${name}, this computer` : name;
}

function stepWeek(el: HTMLElement, ctx: PageContext, hidden: boolean) {
	if (hidden) return;
	const { data, plugin, save } = ctx;
	const { setup } = data.plan;
	const update = (change: Partial<Plan["setup"]>) =>
		save(() => plugin.store.updatePlan(data.folder, (p) => ({ ...p, setup: { ...p.setup, ...change } })));
	const count = (t: DayType) => setup.types.filter((x) => x === t).length;
	const minimum = data.goal.minimum.reduce((sum, l) => sum + (findMinutes(l) ?? 0), 0);
	const list = el.createDiv({ cls: "sg-list" });
	const kinds: [DayType, string][] = [
		["rest", "No exercise at all."], ["minimum", "Only your daily minimum."],
		["normal", "Your daily minimum, then a normal workout."], ["long", "Your daily minimum, then a longer workout."],
	];
	for (const [type, text] of kinds) {
		const line = list.createDiv({ cls: "sg-kind" });
		swatch(line, LEVEL_OF[type]);
		const words = line.createSpan({ cls: "sg-item-text" });
		words.createEl("strong", { text: DAY_NAMES[type] });
		words.createSpan({ cls: "sg-muted", text });
		if (type === "normal" || type === "long") {
			const key = type === "normal" ? "normalMinutes" : "longMinutes";
			const label = line.createEl("label", { cls: "sg-minutes" });
			const input = label.createEl("input", { type: "number", value: String(setup[key]), attr: { min: "5", max: "300", "aria-label": `Minutes for a ${DAY_NAMES[type].toLowerCase()}` } });
			input.dataset["sgKey"] = `minutes ${type}`;
			input.addEventListener("change", () => void update({ [key]: Math.min(300, Math.max(5, Math.round(Number(input.value)) || setup[key])) }));
			label.appendText("min");
		} else if (type === "minimum" && minimum) {
			line.createSpan({ cls: "sg-muted", text: `${minimum} min` });
		}
		line.createSpan({ cls: "sg-count", text: count(type) === 1 ? "1 day a week" : `${count(type)} days a week` });
	}
	const week = el.createDiv({ cls: "sg-week" });
	setup.types.forEach((type, i) => {
		const day = week.createDiv();
		day.createDiv({ cls: "sg-label", text: (WEEKDAYS[i] ?? "").slice(0, 3) });
		day.createDiv({ cls: `sg-stripe sg-level-${LEVEL_OF[type]}` });
		dropdown<DayType>(day, WEEKDAYS[i] ?? "", [
			{ value: "rest", text: "Rest" }, { value: "minimum", text: "Minimum" }, { value: "normal", text: "Normal" }, { value: "long", text: "Long" },
		], type, (t) => update({ types: setup.types.map((x, j) => (j === i ? t : x)) }), false);
	});
	const parts = ([[count("normal") + count("long"), "workout"], [count("minimum"), "minimum"], [count("rest"), "rest"]] as [number, string][])
		.filter(([n]) => n).map(([n, name]) => `${n} ${name} ${n === 1 ? "day" : "days"}`);
	el.createEl("p", { cls: "sg-label", text: `${parts.join(", ").replace(/, ([^,]*)$/, " and $1")} each week.` });
}

async function copy(text: string, what: string) {
	try {
		await navigator.clipboard.writeText(text);
		new Notice(`${what} copied.`);
	} catch {
		new Notice("Copying did not work. Select the text and copy it yourself.");
	}
}

function stepPrompt(el: HTMLElement, { data, today }: PageContext) {
	const { goal, plan, library } = data;
	if (usesLibrary(plan.source) && !library.length) {
		note(el, "Add your workouts in step 1 first, or choose “Only my goal”.");
		if (plan.source === "own") return;
	}
	const prompt = buildPrompt({ goal, setup: plan.setup, source: plan.source, library });
	el.createEl("pre", { cls: "sg-prompt", text: prompt, attr: { tabindex: "0" } });
	button(row(el), "Copy prompt", () => copy(prompt, "Prompt"), { cta: true });
	if (plan.days.length && today > 1) {
		el.createEl("p", { cls: "sg-muted", text: "Making a new plan along the way? Days with ticks stay as they are." });
	}
}

/** Reads the pasted text. Long goals get four weeks from the chatbot, and those are repeated here. */
function read(ctx: PageContext): void {
	const { data, memory } = ctx;
	const { goal, plan, library, totalDays } = data;
	const result = readAnswer({ text: memory.answer, totalDays, start: goal.start, setup: plan.setup, source: plan.source, library });
	memory.showLeftOut = false;
	memory.openWeek = 1;
	memory.draft = result.days.length ? { days: result.days, weeks: result.weeks, result, settled: new Set(), instead: new Map() } : null;
	if (!result.days.length) {
		new Notice("No days found. Each day needs its own line, such as: Day 1 | normal | 3, 2");
	} else if (memory.draft && plan.source !== "existing" && daysToAskFor(totalDays) < totalDays && result.lastDay === REPEATED_DAYS) {
		memory.draft.settled.add("short");
	}
}

interface Question {
	id: string;
	text: string;
	/** Draws the answers. Calling settle marks the question as answered. */
	actions: (el: HTMLElement, settle: (change?: () => void) => void) => void;
}
function questions(ctx: PageContext, draft: Draft): Question[] {
	const { data } = ctx;
	const { result } = draft;
	const { library, goal, plan, totalDays } = data;
	const list: Question[] = [];
	for (const [id, days] of result.unknown) {
		list.push({
			id: `unknown ${id}`, text: `Workout ${id} is not in your list. It is used on day ${ranges(days)}.`,
			actions: (el, settle) => {
				let by = (library.find((w) => w.id === draft.instead.get(id)) ?? library[0])?.id ?? 0;
				if (by) {
					dropdown(el, `Use instead of workout ${id}`, library.map((w) => ({ value: String(w.id), text: w.title })), String(by), (v) => { by = Number(v); draft.instead.set(id, by); }, false);
					button(el, "Use this", () => settle(() => { draft.days = replaceUnknown(draft.days, id, by); }), { key: `use ${id}` });
				}
				button(el, "Leave it out", () => settle(() => { draft.days = replaceUnknown(draft.days, id, null); }), { key: `drop ${id}` });
			},
		});
	}
	if (result.missing.length) {
		list.push({
			id: "missing", text: `${result.missing.length === 1 ? "Day" : "Days"} ${ranges(result.missing)} ${result.missing.length === 1 ? "is" : "are"} missing.`,
			actions: (el, settle) => {
				button(el, "Fill from other weeks", () => settle(() => { draft.days = fillMissing(draft.days, result.missing, goal.start, plan.setup); }));
				button(el, "Make them rest days", () => settle(() => {
					draft.days = [...draft.days, ...result.missing.map((day): PlanDay => ({ day, type: "rest", items: [] }))].sort((a, b) => a.day - b.day);
				}));
			},
		});
	}
	if (result.links.length) {
		list.push({
			id: "links", text: `The chatbot added ${result.links.length === 1 ? "a link" : `${result.links.length} links`}. Open ${result.links.length === 1 ? "it" : "them"} before you keep ${result.links.length === 1 ? "it" : "them"}, because chatbots often make links up.`,
			actions: (el, settle) => {
				[...new Map(result.links.map((l) => [l.url, l])).values()].slice(0, 5).forEach((l) =>
					button(el, `Open day ${l.day}`, () => openSource(ctx, l.url), { key: `open ${l.url}` }));
				button(el, "Keep links", () => settle());
				button(el, "Remove links", () => settle(() => { draft.days = removeLinks(draft.days); }));
			},
		});
	}
	if (result.unclear.length) {
		list.push({
			id: "unclear", text: `Something was unclear on day ${ranges([...new Set(result.unclear)])}. Compare it with your original.`,
			actions: (el, settle) => { button(el, "I checked it", () => settle()); },
		});
	}
	if (result.lastDay < totalDays) {
		list.push({
			id: "short", text: `This plan has ${result.lastDay} days, and your goal has ${totalDays}.`,
			actions: (el, settle) => {
				button(el, "Repeat the plan", () => settle());
				button(el, `Stop after day ${result.lastDay}`, () => { draft.settled.add("stop"); settle(); });
			},
		});
	}
	return list;
}
/** The draft as it will be saved. */
function finished(draft: Draft, totalDays: number): Pick<Plan, "days" | "weeks"> {
	const { lastDay } = draft.result;
	if (draft.settled.has("stop") || !draft.settled.has("short")) return { days: draft.days, weeks: draft.weeks };
	return { days: repeatDays(draft.days, totalDays), weeks: repeatWeeks(draft.weeks, lastDay, totalDays) };
}

function stepAnswer(el: HTMLElement, ctx: PageContext) {
	const { memory, redraw, data } = ctx;
	const input = field(el, "textarea", "Answer from the chatbot", {
		value: memory.answer, rows: 9, hideLabel: true, placeholder: "Day 1 | normal | 3, 2\nDay 2 | long | 5, 3, 4\nDay 3 | minimum", onSave: (v) => { memory.answer = v; },
	});
	button(row(el), "Check the answer", () => { memory.answer = input.value; read(ctx); return redraw(); }, { cta: true });
	const { draft } = memory;
	if (!draft) return;
	const { result } = draft;
	const report = el.createDiv({ cls: "sg-list", attr: { role: "status" } });
	const line = (strong: string, text = "") => {
		const r = report.createDiv({ cls: "sg-row sg-spread sg-report" });
		const words = r.createSpan();
		words.createEl("strong", { text: strong });
		if (text) words.appendText(` ${text}`);
		return r;
	};
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
	line(`${plural(result.days.length, "day", "days")} and ${plural(result.weeks.length, "weekly step", "weekly steps")} found.`,
		draft.settled.has("short") && !draft.settled.has("stop") ? `The plan repeats until day ${data.totalDays}.` : "");
	if (result.leftOut.length) {
		const r = line(`${plural(result.leftOut.length, "line", "lines")} left out.`, "They were not part of the plan.");
		button(r, memory.showLeftOut ? "Hide them" : "Show them", () => { memory.showLeftOut = !memory.showLeftOut; return redraw(); }, { key: "left out" });
		if (memory.showLeftOut) report.createDiv({ cls: "sg-muted sg-left-out", text: result.leftOut.join("\n") });
	}
	for (const q of questions(ctx, draft).filter((x) => !draft.settled.has(x.id))) {
		const r = line("To check:", q.text);
		q.actions(row(r), (change) => { change?.(); draft.settled.add(q.id); void redraw(); });
	}
	if (result.missing.length || result.unknown.size) {
		const p = el.createEl("p", { cls: "sg-muted", text: "Too much missing? " });
		button(p, "Copy a correction", () => copy(buildCorrection(result.missing, [...result.unknown.keys()], data.library), "Correction"));
		p.appendText(" and send it to the chatbot. Then paste both answers here.");
	}
}

function stepWhole(el: HTMLElement, ctx: PageContext) {
	const { data, memory, plugin, save, redraw, today } = ctx;
	const { goal, totalDays } = data;
	const { draft } = memory;
	const plan: Plan = draft ? { ...data.plan, ...finished(draft, totalDays) } : data.plan;
	if (!plan.days.length) {
		el.createEl("p", { text: "Your plan will show up here." });
		button(row(el), "Fill in the days myself", () => save(() => plugin.store.updatePlan(data.folder, (p) => ({
			...p, days: daysFromSetup(p.setup, goal.start, totalDays), weeks: [],
		}))));
		return;
	}
	if (draft) note(el, data.plan.days.length ? "This is the new plan. Your old one stays until you save." : "This plan is not saved yet.");
	if (plan.weeks.some((w) => w.withoutWeights)) {
		chips(el, "Weights", [{ value: false, text: "Without weights" }, { value: true, text: "With weights" }], (w) => w === plan.weights,
			(weights) => save(() => plugin.store.updatePlan(data.folder, (p) => ({ ...p, weights }))));
	}

	const list = el.createDiv({ cls: "sg-weeks" });
	for (let week = 1; week <= Math.ceil(totalDays / 7); week++) {
		const first = (week - 1) * 7 + 1;
		const last = Math.min(first + 6, totalDays);
		const open = memory.openWeek === week;
		const box = list.createDiv({ cls: `sg-week-row${!draft && week === weekOfDay(today) ? " is-now" : ""}` });
		const head = box.createEl("button", { cls: "sg-week-head", attr: { type: "button", "aria-expanded": String(open) } });
		head.dataset["sgKey"] = `week ${week}`;
		head.addEventListener("click", () => { memory.openWeek = open ? 0 : week; void redraw(); });
		const name = head.createSpan({ cls: "sg-item-text" });
		name.createEl("strong", { text: `Week ${week}` });
		name.createSpan({ cls: "sg-muted", text: formatRange(dayDate(goal.start, first), dayDate(goal.start, last)) });
		const cells = head.createSpan({ cls: "sg-cells", attr: { "aria-hidden": "true" } });
		for (let day = first; day <= last; day++) {
			const type = planDay(plan, day)?.type;
			cells.createSpan({ cls: `sg-level-${type ? LEVEL_OF[type] : "future"}` });
		}
		head.createSpan({ cls: "sg-week-step", text: (draft ? plannedStep(plan, week) : stepForWeek(plan, week)) || "As planned." });
		if (open) openWeek(box.createDiv({ cls: "sg-panel" }), ctx, plan, week, first, last);
	}
	note(el, "Only step up if last week felt steady and nothing hurt. If not, repeat the week. Stop if something hurts sharply.");
	const buttons = row(el);
	if (draft) {
		const open = questions(ctx, draft).filter((q) => !draft.settled.has(q.id)).length;
		button(buttons, "Save plan", async () => {
			await save(async () => {
				const next = finished(draft, totalDays);
				await plugin.store.updatePlan(data.folder, (old) => mergePlan(old, { ...old, ...next, weights: old.days.length ? old.weights : goal.gear.includes("Weights") }, data.done, today));
				memory.draft = null;
				memory.answer = "";
				new Notice("Plan saved.");
			});
		}, { cta: true, disabled: open > 0 });
		button(buttons, "Throw it away", () => { memory.draft = null; return redraw(); });
		if (open) buttons.createSpan({ cls: "sg-muted", text: "Answer what is left to check in step 4 first." });
	} else {
		button(buttons, today < 1 ? "See the first day" : "Go to today", () => ctx.go("progress"), { cta: true });
	}
}

function openWeek(el: HTMLElement, ctx: PageContext, plan: Plan, week: number, first: number, last: number) {
	const { data, plugin, save, memory, redraw } = ctx;
	const { draft } = memory;
	const light = !draft && lighterWeek(plan, week) !== undefined;
	for (let day = first; day <= last; day++) {
		const entry = planDay(plan, day);
		const line = el.createDiv({ cls: "sg-plan-day" });
		const date = dayDate(data.goal.start, day);
		line.createEl("strong", { text: `${formatLong(date).slice(0, 3)} ${formatDate(date)}` });
		const names = (entry?.items ?? []).map((i) => describeItem(i, data.library).title);
		if (light && names.length > 1) names[names.length - 1] += " (optional)";
		line.createSpan({ text: names.join(", ") || (entry?.type === "normal" || entry?.type === "long" ? `${DAY_NAMES[entry.type]}, nothing chosen yet` : entry ? DAY_NAMES[entry.type] : "Daily minimum") });
		iconButton(line, "pencil", `Change ${formatLong(date)}`, () => new DayModal(plugin.app, day, entry, data, (next, repeat) => {
			const change = (days: PlanDay[]) => {
				const targets = new Set<number>();
				for (let d = day; d <= (repeat ? data.totalDays : day); d += 7) targets.add(d);
				return [...days.filter((d) => !targets.has(d.day)), ...[...targets].map((d) => ({ ...next, day: d }))].sort((a, b) => a.day - b.day);
			};
			if (draft) {
				// From here on the plan is written out in full, so it must not be repeated again.
				const full = finished(draft, data.totalDays);
				draft.days = change(full.days);
				draft.weeks = full.weeks;
				if (draft.settled.has("short")) draft.settled.add("stop");
				void redraw();
			} else {
				void save(() => plugin.store.updatePlan(data.folder, (p) => ({ ...p, days: change(p.days) })));
			}
		}).open());
	}
	if (!draft) lighterControls(row(el), el, plan, week, (change) => save(() => plugin.store.updatePlan(data.folder, change)));
}
