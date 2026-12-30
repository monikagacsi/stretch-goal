import { ItemView, Notice, WorkspaceLeaf, debounce, type ViewStateResult } from "obsidian";
import { colourFor } from "./core/colours";
import { todayIso } from "./core/dates";
import { todayNumber } from "./core/progress";
import type { PlanDay, PlanWeek } from "./core/types";
import type { ReadResult } from "./core/reader";
import type StretchGoalPlugin from "./main";
import { renderAfter } from "./pages/after";
import { renderBefore } from "./pages/before";
import { renderPlan } from "./pages/plan";
import { renderProgress } from "./pages/progress";
import { PAGES, type CarryOver, type LoadedGoal, type Page } from "./store";
import { button, dropdown } from "./ui";

export const VIEW_TYPE = "stretch-goal-view";
const PAGE_NAMES: Record<Page, string> = { before: "Before", plan: "Plan", progress: "Progress", after: "After" };

/** A pasted answer that has not been saved yet. */
export interface Draft {
	days: PlanDay[];
	weeks: PlanWeek[];
	result: ReadResult;
	/** Questions the user has answered. */
	settled: Set<string>;
	/** The workout picked to replace one that is not in the list, by its number. Kept here because the page can be drawn again at any time. */
	instead: Map<number, number>;
}
/** What the page remembers while it is open. */
export interface PageMemory {
	day: number | null;
	period: "week" | "goal";
	answer: string;
	draft: Draft | null;
	openWeek: number;
	showLeftOut: boolean;
	keep: CarryOver;
}
export interface PageContext {
	view: StretchGoalView;
	plugin: StretchGoalPlugin;
	data: LoadedGoal;
	memory: PageMemory;
	/** Today as a day number. Below 1 before the goal starts, above the total after it ends. */
	today: number;
	/** Saves something and draws the page again. */
	save: (work: () => Promise<unknown>) => Promise<void>;
	redraw: () => Promise<void>;
	go: (page: Page) => Promise<void>;
}
const freshMemory = (): PageMemory => ({
	day: null, period: "week", answer: "", draft: null, openWeek: 1, showLeftOut: false,
	keep: { measurements: true, photos: true, about: true, week: true, minimum: true, plan: false },
});

export class StretchGoalView extends ItemView {
	override navigation = true;
	folder = "";
	page: Page = "progress";
	private memory = freshMemory();
	private drawing = 0;
	private waiting = false;
	private saving: Promise<void> = Promise.resolve();
	private data: LoadedGoal | null = null;
	private title = "Stretch Goal";
	private dateShown = todayIso();

	constructor(leaf: WorkspaceLeaf, private plugin: StretchGoalPlugin) {
		super(leaf);
	}

	override getViewType() { return VIEW_TYPE; }
	override getDisplayText() { return this.title; }
	override getIcon() { return "dumbbell"; }
	override getState(): Record<string, unknown> {
		return { ...super.getState(), folder: this.folder, page: this.page };
	}
	override async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const { folder, page } = (state ?? {}) as { folder?: string; page?: string };
		if (typeof folder === "string" && folder !== this.folder) {
			this.folder = folder;
			this.memory = freshMemory();
		}
		this.page = PAGES.find((p) => p === page) ?? this.page;
		await super.setState(state, result);
		await this.draw(true);
	}

	protected override async onOpen(): Promise<void> {
		this.contentEl.addClass("stretch-goal");
		this.addAction("file-text", "Open as note", () => void this.plugin.openAsNote(this.leaf, this.folder, this.page));
		const later = debounce(() => void this.draw(), 250, true);
		const mine = (path: string) => (this.folder !== "" && path.startsWith(`${this.folder}/`)) || this.plugin.store.isLibrary(path);
		this.registerEvent(this.app.vault.on("modify", (file) => { if (mine(file.path)) later(); }));
		this.registerEvent(this.app.vault.on("delete", (file) => { if (mine(file.path) || file.path === this.folder) later(); }));
		this.registerEvent(this.app.vault.on("rename", (file, old) => {
			if (old === this.folder || this.folder.startsWith(`${old}/`)) {
				this.setFolder(file.path + this.folder.slice(old.length));
				this.app.workspace.requestSaveLayout();
			}
			later();
		}));
		// Notes that were changed while someone was typing are drawn once they leave the field.
		this.registerDomEvent(this.contentEl, "change", (e) => {
			const field = e.target as Element | null;
			if (isTextField(field)) field.dataset["sgSaved"] = field.value;
		}, { capture: true });
		this.registerDomEvent(this.contentEl, "focusout", () => { if (this.waiting) later(); });
		// Move on to the new day when the app stays open past midnight.
		this.registerInterval(window.setInterval(() => {
			if (todayIso() === this.dateShown) return;
			this.memory.day = null;
			later();
		}, 60_000));
		await this.draw(true);
	}

	/** True while a field holds text that is not saved yet. Drawing the page now would lose it. */
	private isTyping(): boolean {
		const el = this.contentEl.ownerDocument.activeElement;
		return isTextField(el) && this.contentEl.contains(el) && el.value !== el.dataset["sgSaved"];
	}

	/** Saves run one after another, so quick changes never overwrite each other. */
	private save(work: () => Promise<unknown>): Promise<void> {
		this.saving = this.saving.then(async () => {
			try {
				await work();
			} catch (error) {
				console.error("Stretch Goal", error);
				new Notice(`This could not be saved. ${error instanceof Error ? error.message : ""}`.trim());
			}
			await this.draw();
		});
		return this.saving;
	}

	/** Follows a goal whose folder was renamed or moved. */
	setFolder(folder: string): void {
		this.folder = folder;
		if (this.data) this.data.folder = folder;
	}

	/** Loads the notes and draws the page. The place on the page and the focus stay where they were. */
	async draw(toTop = false): Promise<void> {
		const turn = ++this.drawing;
		if (!this.folder) this.folder = this.plugin.store.currentGoal()?.folder ?? "";
		let data: LoadedGoal | null = null;
		let problem = "";
		try {
			data = this.folder ? await this.plugin.store.load(this.folder) : null;
		} catch (error) {
			problem = error instanceof Error ? error.message : String(error);
		}
		if (turn !== this.drawing) return;
		this.waiting = !toTop && this.isTyping();
		if (this.waiting) return;
		this.data = data;

		const el = this.contentEl;
		const scroll = toTop ? 0 : el.scrollTop;
		const active = el.ownerDocument.activeElement as HTMLElement | null;
		const key = active && el.contains(active) ? active.dataset["sgKey"] : undefined;
		const caret = isTextField(active) ? [active.selectionStart, active.selectionEnd] as const : null;
		this.dateShown = todayIso();
		el.empty();
		for (const cls of [...el.classList]) if (cls.startsWith("sg-colour-")) el.removeClass(cls);
		el.addClass(`sg-colour-${colourFor(data?.goal.months ?? 1, this.plugin.settings.colour)}`);
		const body = el.createDiv({ cls: "sg-page" });
		this.title = data ? `${data.goal.name || "New goal"}: ${PAGE_NAMES[this.page]}` : "Stretch Goal";

		if (problem) {
			body.createEl("p", { text: problem });
			button(body, "Try again", () => this.draw());
		} else if (!data) {
			this.drawWelcome(body);
		} else {
			this.drawTabs(body, data);
			const context: PageContext = {
				view: this, plugin: this.plugin, data, memory: this.memory, today: todayNumber(data.goal, todayIso()),
				save: (work) => this.save(work),
				redraw: () => this.draw(),
				go: async (page) => { await this.goTo(this.folder, page); },
			};
			({ before: renderBefore, plan: renderPlan, progress: renderProgress, after: renderAfter })[this.page](body, context);
		}
		for (const input of el.findAll("input, textarea")) if (isTextField(input)) input.dataset["sgSaved"] = input.value;
		el.scrollTop = scroll;
		if (key) {
			for (const target of el.findAll("[data-sg-key]")) {
				if (target.dataset["sgKey"] === key) {
					target.focus({ preventScroll: true });
					// Date and number fields have no caret to put back.
					if (caret && caret[0] !== null && isTextField(target)) target.setSelectionRange(caret[0], caret[1]);
					break;
				}
			}
		}
	}

	async goTo(folder: string, page: Page): Promise<void> {
		await this.leaf.setViewState({ type: VIEW_TYPE, active: true, state: { folder, page } });
	}

	private drawTabs(body: HTMLElement, data: LoadedGoal) {
		const bar = body.createDiv({ cls: "sg-bar" });
		const nav = bar.createEl("nav", { cls: "sg-tabs", attr: { "aria-label": "Goal pages" } });
		for (const page of PAGES) {
			const tab = nav.createEl("button", { text: PAGE_NAMES[page], cls: `sg-tab${page === this.page ? " is-on" : ""}`, attr: { type: "button" } });
			tab.dataset["sgKey"] = `tab ${page}`;
			if (page === this.page) tab.setAttribute("aria-current", "page");
			tab.addEventListener("click", () => void this.goTo(this.folder, page));
		}
		const goals = this.plugin.store.listGoals();
		if (!goals.some((g) => g.folder === data.folder)) {
			goals.unshift({ folder: data.folder, name: data.goal.name, start: data.goal.start, months: data.goal.months });
		}
		dropdown(
			bar, "Goal",
			[...goals.map((g) => ({ value: g.folder, text: g.name || "New goal" })), { value: "", text: "New goal…" }],
			data.folder,
			async (folder) => { await (folder ? this.goTo(folder, this.page) : this.plugin.createGoal(this.leaf)); },
			false,
		);
	}

	private drawWelcome(body: HTMLElement) {
		const el = body.createDiv({ cls: "sg-welcome" });
		el.createEl("h1", { text: "Set your first goal" });
		el.createEl("p", {
			cls: "sg-muted",
			text: "Write down where you are now, make a plan with any chatbot or by hand, tick off each day, and compare at the end.",
		});
		button(el, "Create a goal", () => this.plugin.createGoal(this.leaf), { cta: true });
	}
}

type TextField = HTMLInputElement | HTMLTextAreaElement;
function isTextField(el: Element | null | undefined): el is TextField {
	return !!el?.matches("textarea, input:not([type=checkbox], [type=file])");
}
