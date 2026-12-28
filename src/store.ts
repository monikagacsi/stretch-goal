import { App, TFile, TFolder, getFrontMatterInfo, normalizePath, parseYaml } from "obsidian";
import { goalEnd, goalLength, isIsoDate, todayIso } from "./core/dates";
import { DONE_BLOCK, LIBRARY_BLOCK, PLAN_BLOCK, doneFromText, doneToText, libraryFromText, libraryToText, planFromText, planToText, readBlock, writeBlock } from "./core/notes";
import type { Context } from "./core/progress";
import { convertMeasurement, measurementFromText, measurementToText } from "./core/text";
import {
	GOAL_LENGTHS, PHOTO_SIDES, defaultMeasurements, emptyPlan,
	type DoneMap, type Goal, type GoalMonths, type Measurement, type PhotoSide, type Plan, type Units, type Workout,
} from "./core/types";
import type { StretchGoalSettings } from "./settings";

export const PROPERTY = "stretch-goal";
export const PAGES = ["before", "plan", "progress", "after"] as const;
export type Page = (typeof PAGES)[number];
export type Moment = "before" | "after";
type Properties = Record<string, unknown>;

export interface GoalRef {
	folder: string;
	name: string;
	start: string;
	months: GoalMonths;
}
export type Photos = Partial<Record<PhotoSide, TFile>>;
export interface LoadedGoal extends Context {
	folder: string;
	photos: Record<Moment, Photos>;
	after: { measurements: Measurement[]; reached: string[] };
	/** The goal this one follows, if any. */
	previous: { name: string; reached: string[]; open: string[] } | null;
}
export interface CarryOver {
	measurements: boolean;
	photos: boolean;
	about: boolean;
	week: boolean;
	minimum: boolean;
	plan: boolean;
}

const NOTE_NAMES: Record<Page, string> = { before: "Before", plan: "Plan", progress: "Progress", after: "After" };
const NOTE_INTRO: Record<Page | "library", string> = {
	before: "Your starting point. Stretch Goal keeps its data in the properties above. You can write your own notes here.",
	plan: "Your plan, one line per day. You can write your own notes above or below the block.",
	progress: "What you have done, one line per day. You can write your own notes above or below the block.",
	after: "How it went. Stretch Goal keeps its data in the properties above. You can write your own notes here.",
	library: "Your workouts. The number is what a plan refers to, so keep it the same.",
};
export const IMAGE_TYPES = ["jpg", "jpeg", "png", "webp", "gif", "avif"];

const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : str(v) ? [str(v)] : []);

export class GoalStore {
	constructor(private app: App, private settings: () => StretchGoalSettings) {}

	// Finding things

	pageOf(file: TFile): Page | null {
		const value: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.[PROPERTY];
		return PAGES.find((p) => p === value) ?? null;
	}

	/** Goals are found by a property, not by their place, so folders can be moved and renamed. Newest first. */
	listGoals(): GoalRef[] {
		return this.app.vault.getMarkdownFiles()
			.filter((f) => this.pageOf(f) === "before" && f.parent)
			.map((f) => {
				const goal = readGoal(this.app.metadataCache.getFileCache(f)?.frontmatter ?? {}, this.settings().units);
				return { folder: f.parent?.path ?? "", name: goal.name, start: goal.start, months: goal.months };
			})
			.sort((a, b) => b.start.localeCompare(a.start) || a.folder.localeCompare(b.folder));
	}

	/** The goal that is running today, or else the next or latest one. */
	currentGoal(): GoalRef | null {
		const goals = this.listGoals();
		const today = todayIso();
		return goals.find((g) => g.start <= today && today <= goalEnd(g.start, g.months)) ??
			[...goals].reverse().find((g) => g.start > today) ?? goals[0] ?? null;
	}

	noteFor(folder: string, page: Page): TFile | null {
		const parent = this.app.vault.getAbstractFileByPath(folder);
		if (!(parent instanceof TFolder)) return null;
		const notes = parent.children.filter((c): c is TFile => c instanceof TFile && c.extension === "md");
		return notes.find((n) => this.pageOf(n) === page) ?? notes.find((n) => n.basename === NOTE_NAMES[page]) ?? null;
	}

	private async ensureNote(folder: string, page: Page): Promise<TFile> {
		const existing = this.noteFor(folder, page);
		if (existing) return existing;
		const block = page === "plan" ? PLAN_BLOCK : page === "progress" ? DONE_BLOCK : null;
		const text = `---\n${PROPERTY}: ${page}\n---\n${NOTE_INTRO[page]}\n`;
		return this.app.vault.create(normalizePath(`${folder}/${NOTE_NAMES[page]}.md`), block ? writeBlock(text, block, "") : text);
	}

	private async ensureFolder(path: string): Promise<void> {
		if (path === "/" || path === "" || this.app.vault.getAbstractFileByPath(path)) return;
		await this.app.vault.createFolder(path);
	}

	// Reading

	private async properties(file: TFile | null): Promise<Properties> {
		if (!file) return {};
		// Read from the note itself: the metadata cache can be a moment behind.
		const info = getFrontMatterInfo(await this.app.vault.read(file));
		if (!info.exists) return {};
		try {
			const parsed: unknown = parseYaml(info.frontmatter);
			return parsed && typeof parsed === "object" ? (parsed as Properties) : {};
		} catch {
			throw new Error(`The properties of “${file.path}” can't be read. Open it as a note and check them.`);
		}
	}

	async load(folder: string): Promise<LoadedGoal | null> {
		const before = this.noteFor(folder, "before");
		if (!before) return null;
		const planNote = this.noteFor(folder, "plan");
		const progressNote = this.noteFor(folder, "progress");
		const [props, afterProps, planText, doneText, library] = await Promise.all([
			this.properties(before),
			this.properties(this.noteFor(folder, "after")),
			planNote ? this.app.vault.read(planNote) : "",
			progressNote ? this.app.vault.read(progressNote) : "",
			this.loadLibrary(),
		]);
		const goal = readGoal(props, this.settings().units);
		const block = readBlock(planText, PLAN_BLOCK);
		return {
			folder, goal, library,
			totalDays: goalLength(goal.start, goal.months),
			plan: block ? planFromText(block) : emptyPlan(),
			done: doneFromText(readBlock(doneText, DONE_BLOCK) ?? ""),
			photos: { before: this.readPhotos(props, folder), after: this.readPhotos(afterProps, folder) },
			after: {
				measurements: strings(afterProps["measurements"]).map(measurementFromText).filter((m): m is Measurement => !!m),
				reached: strings(afterProps["reached"]),
			},
			previous: await this.loadPrevious(str(props["follows"]), before.path),
		};
	}

	private async loadPrevious(link: string, from: string): Promise<LoadedGoal["previous"]> {
		const file = link ? this.app.metadataCache.getFirstLinkpathDest(linkPath(link), from) : null;
		if (!file?.parent || file.path === from) return null;
		const goal = readGoal(await this.properties(file), "metric");
		const reached = strings((await this.properties(this.noteFor(file.parent.path, "after")))["reached"]);
		return {
			name: goal.name,
			reached: goal.aims.filter((a) => reached.includes(a)),
			open: goal.aims.filter((a) => !reached.includes(a)),
		};
	}

	private readPhotos(props: Properties, folder: string): Photos {
		const photos: Photos = {};
		for (const side of PHOTO_SIDES) {
			const path = linkPath(str(props[`photo-${side}`]));
			if (!path) continue;
			// Look in this goal first, so photos are still found after the folder has moved.
			const near = this.app.vault.getAbstractFileByPath(normalizePath(`${folder}/Photos/${path.split("/").pop() ?? ""}`));
			const file = near instanceof TFile ? near : this.app.metadataCache.getFirstLinkpathDest(path, folder);
			if (file) photos[side] = file;
		}
		return photos;
	}

	// Writing

	async updateGoal(folder: string, change: (goal: Goal) => Goal): Promise<void> {
		const note = await this.ensureNote(folder, "before");
		await this.app.fileManager.processFrontMatter(note, (fm: Properties) => {
			writeGoal(fm, change(readGoal(fm, this.settings().units)));
		});
	}

	/** Switches units and converts the numbers on both pages. */
	async changeUnits(folder: string, units: Units): Promise<void> {
		let changed = false;
		await this.updateGoal(folder, (goal) => {
			changed = goal.units !== units;
			return changed ? { ...goal, units, measurements: goal.measurements.map((m) => convertMeasurement(m, units)) } : goal;
		});
		if (!changed || !this.noteFor(folder, "after")) return;
		await this.updateAfter(folder, (after) => {
			after.measurements = after.measurements.map((m) => convertMeasurement(m, units));
		}, units);
	}

	async updateAfter(
		folder: string, change: (after: LoadedGoal["after"]) => void, units: Units,
	): Promise<void> {
		const note = await this.ensureNote(folder, "after");
		await this.app.fileManager.processFrontMatter(note, (fm: Properties) => {
			const after = {
				measurements: strings(fm["measurements"]).map(measurementFromText).filter((m): m is Measurement => !!m),
				reached: strings(fm["reached"]),
			};
			change(after);
			fm[PROPERTY] = "after";
			fm["measurements"] = after.measurements.map((m) => measurementToText(m, units));
			fm["reached"] = after.reached;
		});
	}

	async updatePlan(folder: string, change: (plan: Plan) => Plan): Promise<void> {
		const note = await this.ensureNote(folder, "plan");
		await this.app.vault.process(note, (text) => {
			const block = readBlock(text, PLAN_BLOCK);
			return writeBlock(text, PLAN_BLOCK, planToText(change(block ? planFromText(block) : emptyPlan())));
		});
	}

	async updateDone(folder: string, change: (done: DoneMap) => DoneMap): Promise<void> {
		const note = await this.ensureNote(folder, "progress");
		await this.app.vault.process(note, (text) =>
			writeBlock(text, DONE_BLOCK, doneToText(change(doneFromText(readBlock(text, DONE_BLOCK) ?? "")))));
	}

	async savePhoto(folder: string, moment: Moment, side: PhotoSide, extension: string, data: ArrayBuffer): Promise<void> {
		const note = await this.ensureNote(folder, moment);
		const old = this.readPhotos(await this.properties(note), folder)[side];
		await this.ensureFolder(normalizePath(`${folder}/Photos`));
		const file = await this.app.vault.createBinary(this.freePath(`${folder}/Photos/${moment}-${side}`, extension), data);
		await this.app.fileManager.processFrontMatter(note, (fm: Properties) => {
			fm[`photo-${side}`] = `[[${file.path}]]`;
		});
		if (old && old.parent?.path === file.parent?.path) await this.app.fileManager.trashFile(old);
	}

	async removePhoto(folder: string, moment: Moment, side: PhotoSide): Promise<void> {
		const note = this.noteFor(folder, moment);
		if (!note) return;
		const old = this.readPhotos(await this.properties(note), folder)[side];
		await this.app.fileManager.processFrontMatter(note, (fm: Properties) => {
			delete fm[`photo-${side}`];
		});
		if (old && old.parent?.path === normalizePath(`${folder}/Photos`)) await this.app.fileManager.trashFile(old);
	}

	private freePath(base: string, extension: string): string {
		for (let i = 1; ; i++) {
			const path = normalizePath(`${base}${i > 1 ? `-${i}` : ""}${extension ? `.${extension}` : ""}`);
			if (!this.app.vault.getAbstractFileByPath(path)) return path;
		}
	}

	// Library

	private libraryNote(): TFile | null {
		const byProperty = this.app.vault.getMarkdownFiles()
			.find((f) => this.app.metadataCache.getFileCache(f)?.frontmatter?.[PROPERTY] === "library");
		if (byProperty) return byProperty;
		const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings().folder}/Library.md`));
		return file instanceof TFile ? file : null;
	}
	async loadLibrary(): Promise<Workout[]> {
		const note = this.libraryNote();
		return note ? libraryFromText(readBlock(await this.app.vault.read(note), LIBRARY_BLOCK) ?? "") : [];
	}
	async updateLibrary(change: (library: Workout[]) => Workout[]): Promise<void> {
		let note = this.libraryNote();
		if (!note) {
			await this.ensureFolder(normalizePath(this.settings().folder));
			note = await this.app.vault.create(
				normalizePath(`${this.settings().folder}/Library.md`),
				writeBlock(`---\n${PROPERTY}: library\n---\n${NOTE_INTRO.library}\n`, LIBRARY_BLOCK, ""),
			);
		}
		await this.app.vault.process(note, (text) =>
			writeBlock(text, LIBRARY_BLOCK, libraryToText(change(libraryFromText(readBlock(text, LIBRARY_BLOCK) ?? "")))));
	}
	isLibrary(path: string): boolean {
		return this.libraryNote()?.path === path;
	}

	// Creating goals

	async createGoal(start = todayIso()): Promise<string> {
		return this.writeNewGoal({ ...blankGoal(this.settings().units), start }, emptyPlan(), {});
	}

	async createNextGoal(from: LoadedGoal, keep: CarryOver): Promise<string> {
		const dayAfter = goalEnd(from.goal.start, from.goal.months);
		const next = new Date(Date.parse(dayAfter) + 86_400_000).toISOString().slice(0, 10);
		const blank = blankGoal(from.goal.units);
		const old = from.goal;
		const latest = (m: Measurement): Measurement => {
			const after = from.after.measurements.find((a) => a.name === m.name)?.value ?? null;
			return { ...m, value: keep.measurements ? after ?? m.value : null };
		};
		const goal: Goal = {
			...blank,
			start: next > todayIso() ? next : todayIso(),
			months: old.months,
			measurements: old.measurements.map(latest),
			minimum: keep.minimum ? old.minimum : [],
			...(keep.about ? { level: old.level, hurts: old.hurts, hurtsNote: old.hurtsNote, gear: old.gear } : {}),
		};
		const plan: Plan = {
			...emptyPlan(),
			...(keep.week || keep.plan ? { setup: from.plan.setup, source: from.plan.source, weights: from.plan.weights } : {}),
			...(keep.plan ? { days: from.plan.days, weeks: from.plan.weeks } : {}),
		};
		const before = this.noteFor(from.folder, "before");
		const folder = await this.writeNewGoal(goal, plan, before ? { follows: `[[${before.path}]]` } : {});
		if (keep.photos) {
			for (const side of PHOTO_SIDES) {
				const photo = from.photos.after[side];
				if (photo) await this.savePhoto(folder, "before", side, photo.extension, await this.app.vault.readBinary(photo));
			}
		}
		return folder;
	}

	private async writeNewGoal(goal: Goal, plan: Plan, extra: Properties): Promise<string> {
		const root = normalizePath(this.settings().folder);
		await this.ensureFolder(root);
		const folder = this.freePath(`${root}/${goal.start.slice(0, 7)} ${goal.name || "New goal"}`, "");
		await this.app.vault.createFolder(folder);
		for (const page of PAGES) await this.ensureNote(folder, page);
		const before = await this.ensureNote(folder, "before");
		await this.app.fileManager.processFrontMatter(before, (fm: Properties) => {
			writeGoal(fm, goal);
			Object.assign(fm, extra);
		});
		await this.updatePlan(folder, () => plan);
		return folder;
	}

	/** Keeps the folder name in step with the goal, unless the user chose a name of their own. */
	async renameToMatch(folder: string, old: Goal, next: Goal): Promise<string> {
		const label = (g: Goal) => `${g.start.slice(0, 7)} ${safeName(g.name) || "New goal"}`;
		const entry = this.app.vault.getAbstractFileByPath(folder);
		const current = entry?.name.replace(/-\d+$/, "");
		if (!(entry instanceof TFolder) || label(old) === label(next) || (current !== label(old) && entry.name !== label(old))) return folder;
		const parent = entry.parent && entry.parent.path !== "/" ? `${entry.parent.path}/` : "";
		const target = this.freePath(`${parent}${label(next)}`, "");
		await this.app.fileManager.renameFile(entry, target);
		return target;
	}
}

const safeName = (name: string) => name.replace(/[\\/:*?"<>|#^[\]]/g, "").replace(/^\.+/, "").trim().slice(0, 60).trim();
/** "[[Folder/photo.jpg|Front]]" becomes "Folder/photo.jpg". */
const linkPath = (link: string) => link.replace(/^!?\[\[/, "").replace(/\]\]$/, "").split(/[|#]/)[0]?.trim() ?? "";

const blankGoal = (units: Units): Goal => ({
	name: "", start: todayIso(), months: 3, aims: [], minimum: [], level: "", hurts: [], hurtsNote: "", gear: [],
	units, measurements: defaultMeasurements(),
});

function readGoal(fm: Properties, units: Units): Goal {
	const months = Number(fm["months"]);
	const start = str(fm["start"]).slice(0, 10);
	const measurements = strings(fm["measurements"]).map(measurementFromText).filter((m): m is Measurement => !!m);
	return {
		name: str(fm["name"]),
		start: isIsoDate(start) ? start : todayIso(),
		months: GOAL_LENGTHS.find((m) => m === months) ?? 3,
		aims: strings(fm["goals"]),
		minimum: strings(fm["daily-minimum"]),
		level: str(fm["level"]),
		hurts: strings(fm["go-easy-on"]),
		hurtsNote: str(fm["go-easy-note"]),
		gear: strings(fm["equipment"]),
		units: fm["units"] === "metric" || fm["units"] === "imperial" ? fm["units"] : units,
		measurements: Array.isArray(fm["measurements"]) ? measurements : defaultMeasurements(),
	};
}
function writeGoal(fm: Properties, goal: Goal): void {
	fm[PROPERTY] = "before";
	fm["name"] = goal.name;
	fm["start"] = goal.start;
	fm["months"] = goal.months;
	fm["goals"] = goal.aims;
	fm["daily-minimum"] = goal.minimum;
	fm["level"] = goal.level;
	fm["go-easy-on"] = goal.hurts;
	fm["go-easy-note"] = goal.hurtsNote;
	fm["equipment"] = goal.gear;
	fm["units"] = goal.units;
	fm["measurements"] = goal.measurements.map((m) => measurementToText(m, goal.units));
}
