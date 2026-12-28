import { App, Modal, Notice, Setting, TFile } from "obsidian";
import { WEEKDAYS, dayDate, dayNumber, formatLong, weekdayIndex } from "./core/dates";
import { describeItem } from "./core/progress";
import { FOCUS_OPTIONS, cleanText, findLink, findMinutes, guessFocus } from "./core/text";
import type { DayType, Measurement, PlanDay, PlanItem, Workout } from "./core/types";
import type { LoadedGoal } from "./store";
import { button, field, iconButton, linesOf } from "./ui";

export const DAY_NAMES: Record<DayType, string> = { rest: "Rest day", minimum: "Minimum day", normal: "Normal day", long: "Long day" };
export type NewWorkout = Omit<Workout, "id">;

/** Adds one workout, or changes one. */
export class WorkoutModal extends Modal {
	private value: NewWorkout;
	constructor(app: App, workout: Workout, private onSave: (w: NewWorkout) => void, private onRemove: () => void) {
		super(app);
		this.value = { ...workout };
	}
	override onOpen() {
		this.setTitle("Change workout");
		const { contentEl, value } = this;
		new Setting(contentEl).setName("Title").addText((t) => t.setValue(value.title).onChange((v) => { value.title = v; }));
		new Setting(contentEl).setName("Focus").addDropdown((d) => {
			for (const f of new Set([...FOCUS_OPTIONS, value.focus])) d.addOption(f, f);
			d.setValue(value.focus).onChange((v) => { value.focus = v; });
		});
		new Setting(contentEl).setName("Minutes").addText((t) => {
			t.inputEl.type = "number";
			t.inputEl.min = "0";
			t.setValue(value.minutes ? String(value.minutes) : "").onChange((v) => { value.minutes = Math.max(0, Math.round(Number(v)) || 0); });
		});
		new Setting(contentEl).setName("File or link").setDesc("A file in your vault, a web link, or a path on this computer.")
			.addText((t) => t.setValue(value.source).onChange((v) => { value.source = v; }));
		new Setting(contentEl)
			.addButton((b) => b.setButtonText("Remove").onClick(() => { this.close(); this.onRemove(); }))
			.addButton((b) => b.setButtonText("Save").setCta().onClick(() => {
				if (!value.title.trim()) { new Notice("Give the workout a title."); return; }
				this.close();
				this.onSave({ ...value, title: cleanText(value.title), source: toSource(value.source) });
			}));
	}
	override onClose() { this.contentEl.empty(); }
}

/** A path on the computer becomes a file link. Links and vault paths stay as they are. */
export function toSource(text: string): string {
	const path = text.trim().replace(/^["']|["']$/g, "");
	if (/^[a-z][a-z0-9+.-]+:\/\//i.test(path)) return path;
	if (/^[a-z]:[\\/]/i.test(path)) return `file:///${encodePath(path.replace(/\\/g, "/"))}`;
	return path.startsWith("/") ? `file://${encodePath(path)}` : path;
}
const encodePath = (path: string) => encodeURI(path).replace(/#/g, "%23").replace(/\?/g, "%3F");

/** A readable title from a file name or link. */
export function titleFrom(source: string): string {
	let name = source;
	try { name = decodeURIComponent(source); } catch { /* keep the name as it is */ }
	const last = name.replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop() ?? name;
	const title = cleanText(last.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " ")) || "Workout";
	return title.charAt(0).toUpperCase() + title.slice(1);
}
/** The minutes have their own place, so "Hip mobility 15 min" becomes "Hip mobility". */
const withoutMinutes = (title: string) => title.replace(/[\s,(-]*\d+\s*(?:min|mins|minutes)\)?$/i, "").trim() || title;
export function workoutFromLine(line: string): NewWorkout {
	const parts = line.split("|").map((p) => p.trim()).filter(Boolean);
	const at = Math.max(0, parts.findIndex((p) => findLink(p) !== null || /^["']?(?:\/|[a-z]:[\\/])/i.test(p)));
	const source = toSource(parts[at] ?? line);
	const rest = parts.filter((_, i) => i !== at);
	const minutes = rest.map((p) => findMinutes(p) ?? (/^\d{1,3}$/.test(p) ? Number(p) : null)).find((m) => m !== null);
	const title = rest.find((p) => !/^\d{1,3}(?:\s*min\w*)?$/i.test(p)) ?? titleFrom(source);
	return { title: withoutMinutes(cleanText(title)), source, minutes: minutes ?? findMinutes(title) ?? 0, focus: guessFocus(title) };
}

export class LinksModal extends Modal {
	constructor(app: App, private onAdd: (workouts: NewWorkout[]) => void) { super(app); }
	override onOpen() {
		this.setTitle("Add links");
		this.contentEl.addClass("stretch-goal-modal");
		const input = field(this.contentEl, "textarea", "One per line", {
			value: "", rows: 8, onSave: () => undefined,
			placeholder: "https://www.youtube.com/watch?v=…\nMorning yoga | 20 min | https://…",
			note: "You can add a title and minutes, with | between them. The full path of a file on this computer works too, but only on this computer.",
		});
		new Setting(this.contentEl).addButton((b) => b.setButtonText("Add").setCta().onClick(() => {
			const workouts = linesOf(input.value).map(workoutFromLine);
			if (!workouts.length) { new Notice("Paste at least one link."); return; }
			this.close();
			this.onAdd(workouts);
		}));
		input.focus();
	}
	override onClose() { this.contentEl.empty(); }
}

const WORKOUT_FILES = ["mp4", "m4v", "mov", "webm", "mkv", "ogv", "pdf", "mp3", "m4a", "ogg", "wav", "md"];
const VIDEO_FILES = ["mp4", "m4v", "mov", "webm", "mkv", "ogv"];
export class FilesModal extends Modal {
	private chosen = new Set<TFile>();
	constructor(app: App, private taken: Set<string>, private hidden: (f: TFile) => boolean, private onAdd: (workouts: NewWorkout[]) => void) { super(app); }
	override onOpen() {
		this.setTitle("Add files from your vault");
		this.contentEl.addClass("stretch-goal-modal");
		const files = this.app.vault.getFiles()
			.filter((f) => WORKOUT_FILES.includes(f.extension.toLowerCase()) && !this.taken.has(f.path) && !this.hidden(f))
			.sort((a, b) => Number(a.extension === "md") - Number(b.extension === "md") || a.path.localeCompare(b.path, undefined, { numeric: true }));
		const search = field(this.contentEl, "input", "Search by name or folder", { value: "", type: "search", onSave: () => undefined });
		const list = this.contentEl.createDiv({ cls: "sg-file-list" });
		const draw = () => {
			list.empty();
			const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
			const found = files.filter((f) => words.every((w) => f.path.toLowerCase().includes(w)));
			if (!found.length) list.createDiv({ cls: "sg-muted", text: "No videos, PDFs, sound files or notes found." });
			for (const f of found.slice(0, 200)) {
				const line = list.createEl("label", { cls: "sg-check" });
				const box = line.createEl("input", { type: "checkbox" });
				box.checked = this.chosen.has(f);
				box.addEventListener("change", () => { if (box.checked) this.chosen.add(f); else this.chosen.delete(f); });
				line.createSpan({ text: f.path });
			}
			if (found.length > 200) list.createDiv({ cls: "sg-muted", text: "Search to see more." });
		};
		search.addEventListener("input", draw);
		draw();
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Choose all shown").onClick(() => {
				list.findAll("input").forEach((el) => { if (el.instanceOf(HTMLInputElement) && !el.checked) el.click(); });
			}))
			.addButton((b) => b.setButtonText("Add").setCta().onClick(async () => {
				if (!this.chosen.size) { new Notice("Choose at least one file."); return; }
				b.setDisabled(true).setButtonText("Adding…");
				const workouts = await Promise.all([...this.chosen].map((f) => this.toWorkout(f)));
				this.close();
				this.onAdd(workouts);
			}));
	}
	private async toWorkout(file: TFile): Promise<NewWorkout> {
		const title = titleFrom(file.name);
		const minutes = findMinutes(title) ?? (VIDEO_FILES.includes(file.extension.toLowerCase()) ? await this.videoMinutes(file) : 0);
		return { title: withoutMinutes(title), source: file.path, minutes, focus: guessFocus(file.path) };
	}
	/** Reads how long a video is, so nobody has to type it. Gives up after a few seconds. */
	private videoMinutes(file: TFile): Promise<number> {
		return new Promise((resolve) => {
			const video = createEl("video");
			const finish = (minutes: number) => { window.clearTimeout(timer); video.removeAttribute("src"); video.load(); resolve(minutes); };
			const timer = window.setTimeout(() => finish(0), 5000);
			video.preload = "metadata";
			video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? Math.max(1, Math.round(video.duration / 60)) : 0);
			video.onerror = () => finish(0);
			video.src = this.app.vault.getResourcePath(file);
		});
	}
	override onClose() { this.contentEl.empty(); }
}

/** Changes what is planned on one day, or on every same weekday from then on. */
export class DayModal extends Modal {
	private type: DayType;
	private items: PlanItem[];
	private repeat = false;
	constructor(app: App, private day: number, entry: PlanDay | undefined, private data: LoadedGoal, private onSave: (day: PlanDay, repeat: boolean) => void) {
		super(app);
		this.type = entry?.type ?? "minimum";
		this.items = [...(entry?.items ?? [])];
	}
	override onOpen() {
		this.setTitle(formatLong(dayDate(this.data.goal.start, this.day)));
		this.contentEl.addClass("stretch-goal-modal");
		this.draw();
	}
	private draw() {
		const { contentEl } = this;
		contentEl.empty();
		new Setting(contentEl).setName("Kind of day").addDropdown((d) => {
			for (const [value, text] of Object.entries(DAY_NAMES)) d.addOption(value, text);
			d.setValue(this.type).onChange((v) => { this.type = v as DayType; this.draw(); });
		});
		if (this.type === "normal" || this.type === "long") {
			this.items.forEach((item, i) => {
				const line = contentEl.createDiv({ cls: "sg-row sg-spread" });
				const { title, minutes } = describeItem(item, this.data.library);
				line.createSpan({ text: minutes ? `${title}, ${minutes} min` : title });
				iconButton(line, "x", `Remove ${title}`, () => { this.items.splice(i, 1); this.draw(); });
			});
			if (this.data.library.length) {
				new Setting(contentEl).setName("Add from your workouts").addDropdown((d) => {
					d.addOption("", "Choose…");
					for (const w of this.data.library) d.addOption(String(w.id), w.title);
					d.onChange((v) => { if (v) { this.items.push({ kind: "library", id: Number(v) }); this.draw(); } });
				});
			}
			let text = "";
			const add = () => { if (cleanText(text)) { this.items.push({ kind: "text", text: cleanText(text) }); this.draw(); } };
			new Setting(contentEl).setName("Add in words")
				.addText((t) => {
					t.setPlaceholder("Easy run, 20 min").onChange((v) => { text = v; });
					t.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); add(); } });
				})
				.addButton((b) => b.setButtonText("Add").onClick(add));
		}
		const weekday = WEEKDAYS[weekdayIndex(dayDate(this.data.goal.start, this.day))] ?? "";
		new Setting(contentEl).setName(`Do the same every ${weekday} from here`)
			.addToggle((t) => t.setValue(this.repeat).onChange((v) => { this.repeat = v; }));
		new Setting(contentEl).addButton((b) => b.setButtonText("Save day").setCta().onClick(() => {
			this.close();
			const active = this.type === "normal" || this.type === "long";
			this.onSave({ day: this.day, type: this.type, items: active ? this.items : [] }, this.repeat);
		}));
	}
	override onClose() { this.contentEl.empty(); }
}

export class MoveModal extends Modal {
	constructor(app: App, private day: number, private data: LoadedGoal, private onMove: (to: number) => void) { super(app); }
	override onOpen() {
		const { goal, totalDays } = this.data;
		this.setTitle("Move to another day");
		this.contentEl.addClass("stretch-goal-modal");
		this.contentEl.createEl("p", { text: "The two days change places, so nothing gets lost." });
		const input = field(this.contentEl, "input", "New day", {
			type: "date", value: dayDate(goal.start, Math.min(totalDays, this.day + 1)), onSave: () => undefined,
		});
		input.min = goal.start;
		input.max = dayDate(goal.start, totalDays);
		new Setting(this.contentEl).addButton((b) => b.setButtonText("Move").setCta().onClick(() => {
			const to = input.value ? dayNumber(goal.start, input.value) : 0;
			if (to < 1 || to > totalDays || to === this.day) { new Notice("Choose another day within this goal."); return; }
			this.close();
			this.onMove(to);
		}));
	}
	override onClose() { this.contentEl.empty(); }
}

export class MeasurementsModal extends Modal {
	private list: Measurement[];
	constructor(app: App, current: Measurement[], private onSave: (m: Measurement[]) => void) {
		super(app);
		this.list = current.map((m) => ({ ...m }));
	}
	override onOpen() {
		this.setTitle("Choose measurements");
		this.contentEl.addClass("stretch-goal-modal");
		this.draw();
	}
	private draw() {
		this.contentEl.empty();
		this.list.forEach((m, i) => {
			const line = this.contentEl.createDiv({ cls: "sg-row sg-spread" });
			line.createSpan({ text: m.name });
			iconButton(line, "x", `Remove ${m.name}`, () => { this.list.splice(i, 1); this.draw(); });
		});
		let name = "";
		let kind: Measurement["kind"] = "length";
		new Setting(this.contentEl).setName("Add another")
			.addText((t) => t.setPlaceholder("Calf").onChange((v) => { name = v; }))
			.addDropdown((d) => d.addOption("length", "Length").addOption("weight", "Weight").onChange((v) => { kind = v as Measurement["kind"]; }))
			.addButton((b) => b.setButtonText("Add").onClick(() => {
				const clean = cleanText(name).replace(/:/g, "");
				if (!clean || this.list.some((m) => m.name.toLowerCase() === clean.toLowerCase())) { new Notice("Use a new name."); return; }
				this.list.push({ name: clean, value: null, kind });
				this.draw();
			}));
		const end = this.contentEl.createDiv({ cls: "modal-button-container" });
		button(end, "Save", () => { this.close(); this.onSave(this.list); }, { cta: true });
	}
	override onClose() { this.contentEl.empty(); }
}
