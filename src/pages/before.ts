import { formatDate, dayDate, isIsoDate } from "../core/dates";
import { readNumber, unitLabel } from "../core/text";
import { GOAL_LENGTHS, PHOTO_SIDES, type Goal } from "../core/types";
import { MeasurementsModal } from "../modals";
import { button, chips, dropdown, field, group, linesOf, note, pageTitle, row, section } from "../ui";
import type { PageContext } from "../view";
import { SIDE_NAMES, photoSlot } from "./photos";

const LEVELS = ["New to exercise", "I exercise sometimes", "I exercise every week"];
const BODY_PARTS = ["Neck", "Shoulder", "Elbow", "Wrist", "Back", "Hip", "Knee", "Ankle"];
const GEAR = ["Mat", "Bands", "Weights", "Bike", "Running shoes"];
const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
const options = (list: string[]) => list.map((value) => ({ value, text: value }));

export function renderBefore(body: HTMLElement, ctx: PageContext): void {
	const { data, plugin, save, view } = ctx;
	const { goal } = data;
	const update = (change: Partial<Goal> | ((g: Goal) => Partial<Goal>)) =>
		save(async () => {
			await plugin.store.updateGoal(data.folder, (g) => ({ ...g, ...(typeof change === "function" ? change(g) : change) }));
		});
	const rename = (change: Partial<Goal>) =>
		save(async () => {
			let old = goal;
			await plugin.store.updateGoal(data.folder, (g) => { old = g; return { ...g, ...change }; });
			view.setFolder(await plugin.store.renameToMatch(data.folder, old, { ...old, ...change }));
		});

	if (data.previous) {
		pageTitle(body, "Set your next goal", "What you chose to keep is filled in. Change anything you like.");
		previousGoal(body, ctx, (aim) => update((g) => ({ aims: [...g.aims, aim] })));
	} else {
		pageTitle(body, "Before you start", "Write down where you are now, so you can compare at the end.");
	}

	const about = section(body, "Your goal");
	field(about, "input", "Name", { value: goal.name, type: "text", placeholder: "Give this goal a name", onSave: (v) => rename({ name: v.trim() }) });
	const length = group(about, "How long");
	chips(length, "How long", GOAL_LENGTHS.map((m) => ({ value: m, text: m === 1 ? "1 month" : `${m} months` })), (m) => m === goal.months, (months) => update({ months }));
	field(length, "input", "First day", {
		value: goal.start, type: "date",
		onSave: (v) => (isIsoDate(v) ? rename({ start: v }) : ctx.redraw()),
		note: `Ends ${formatDate(dayDate(goal.start, data.totalDays), true)}. That is ${data.totalDays} days.${plugin.settings.colour === "length" ? " Each length has its own colour." : ""}`,
	});
	if (data.done.size && ctx.today >= 1) {
		length.createDiv({ cls: "sg-muted", text: "If you change the first day, your plan and ticks move along with it." });
	}
	field(about, "textarea", "What do you want to reach?", {
		value: goal.aims.join("\n"), rows: 3, placeholder: "For example: run a 5 km race", note: "One per line.", onSave: (v) => update({ aims: linesOf(v) }),
	});
	field(about, "textarea", "Daily minimum", {
		value: goal.minimum.join("\n"), rows: 2, placeholder: "Morning stretch, 10 min",
		note: "The small thing you do every day except rest days. One per line. To take turns, write: Yoga, 5 min / Stretch, 5 min",
		onSave: (v) => update({ minimum: linesOf(v) }),
	});
	if (data.library.length) {
		// Written as "name, minutes", which is how the day finds the workout to open.
		const line = row(about);
		const pick = dropdown(line, "From your library", data.library.map((w) => ({
			value: w.minutes ? `${w.title}, ${w.minutes} min` : w.title, text: w.title,
		})), "", () => undefined);
		pick.selectedIndex = 0;
		button(line, "Add to daily minimum", () => update((g) => ({ minimum: [...g.minimum, pick.value] })));
		about.createDiv({ cls: "sg-muted", text: "Workouts you add from your library get an Open button on the day." });
	}

	const you = section(body, "About you", "This helps the chatbot make a plan that suits you. You can skip any of it.");
	chips(group(you, "How active are you now?"), "How active are you now?", options(LEVELS), (v) => v === goal.level, (v) => update({ level: v === goal.level ? "" : v }));
	const hurts = group(you, "Does anything hurt?", "Choose all that apply.");
	chips(hurts, "Does anything hurt?", [{ value: "", text: "Nothing hurts" }, ...options(BODY_PARTS)],
		(v) => (v ? goal.hurts.includes(v) : !goal.hurts.length),
		(v) => update((g) => (v ? { hurts: toggle(g.hurts, v) } : { hurts: [], hurtsNote: "" })));
	if (goal.hurts.length) {
		field(hurts, "input", "Tell a bit more", {
			value: goal.hurtsNote, type: "text", hideLabel: true, placeholder: "Tell a bit more, such as: sore after stairs", onSave: (v) => update({ hurtsNote: v.trim() }),
		});
		note(hurts, `Your plan will go easy on: ${goal.hurts.join(", ").toLowerCase()}. If the pain is new, strong or getting worse, see a doctor or physio before you start.`);
	}
	chips(group(you, "What do you have at home?"), "What do you have at home?", options(GEAR), (v) => goal.gear.includes(v), (v) => update((g) => ({ gear: toggle(g.gear, v) })));

	const measures = section(body, "Measurements");
	const head = measures.querySelector<HTMLElement>(".sg-section-head");
	if (head) {
		chips(head, "Units", [{ value: "metric" as const, text: "kg and cm" }, { value: "imperial" as const, text: "lb and in" }],
			(u) => u === goal.units, (u) => save(() => plugin.store.changeUnits(data.folder, u)));
	}
	const grid = measures.createDiv({ cls: "sg-measures" });
	for (const m of goal.measurements) {
		const input = field(grid, "input", m.name, {
			value: m.value === null ? "" : String(m.value), type: "text",
			onSave: (v) => update((g) => ({ measurements: g.measurements.map((x) => (x.name === m.name ? { ...x, value: readNumber(v) } : x)) })),
		});
		input.setAttribute("inputmode", "decimal");
		input.parentElement?.createSpan({ cls: "sg-unit sg-muted", text: unitLabel(m.kind, goal.units) });
	}
	button(row(measures), "Choose measurements", () => new MeasurementsModal(plugin.app, goal.measurements, (list) => void update({ measurements: list })).open());

	const photos = section(body, "Photos", "All photos are optional. They are saved in this goal’s folder and stay in your vault.");
	const slots = photos.createDiv({ cls: "sg-photos" });
	for (const side of PHOTO_SIDES) photoSlot(slots, ctx, "before", side, SIDE_NAMES[side]);

	button(row(body), "Make a plan", () => ctx.go("plan"), { cta: true });
}

function previousGoal(body: HTMLElement, { data }: PageContext, add: (aim: string) => unknown) {
	const { previous, goal } = data;
	if (!previous || (!previous.reached.length && !previous.open.length)) return;
	const el = body.createDiv({ cls: "sg-panel" });
	el.createEl("h2", { text: `From ${previous.name || "your last goal"}` });
	if (previous.reached.length) el.createEl("p", { text: `Reached: ${previous.reached.join(", ")}.` });
	for (const aim of previous.open) {
		const line = row(el);
		line.createSpan({ text: `Not reached yet: ${aim}.` });
		const added = goal.aims.includes(aim);
		button(line, added ? "Added" : "Add it to this goal", () => add(aim), { disabled: added, key: `add ${aim}` });
	}
}
