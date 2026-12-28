import { MarkdownView, Notice, Plugin, TFile, WorkspaceLeaf } from "obsidian";
import { DEFAULT_SETTINGS, StretchGoalSettingTab, type StretchGoalSettings } from "./settings";
import { GoalStore, type Page } from "./store";
import { StretchGoalView, VIEW_TYPE } from "./view";

export default class StretchGoalPlugin extends Plugin {
	override settings: StretchGoalSettings = DEFAULT_SETTINGS;
	store: GoalStore = new GoalStore(this.app, () => this.settings);
	private opened: { path: string; at: number } | null = null;
	/** Tabs where the user asked for the plain note, with the note they asked for. */
	private plain = new WeakMap<WorkspaceLeaf, string>();

	override async onload(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<StretchGoalSettings> | null) };
		this.registerView(VIEW_TYPE, (leaf) => new StretchGoalView(leaf, this));
		this.addSettingTab(new StretchGoalSettingTab(this.app, this));
		this.addRibbonIcon("dumbbell", "Open today’s workouts", () => void this.openPage("progress"));
		this.addCommand({ id: "open-today", name: "Open today’s workouts", callback: () => void this.openPage("progress") });
		this.addCommand({ id: "open-plan", name: "Open the plan", callback: () => void this.openPage("plan") });
		this.addCommand({ id: "create-goal", name: "Create a goal", callback: () => void this.createGoal() });
		this.registerEvent(this.app.workspace.on("file-open", (file) => {
			this.opened = file ? { path: file.path, at: Date.now() } : null;
			if (file) this.showAsPage(file);
		}));
		// A note that was just changed or moved may not be indexed yet when it opens. Try once more when it is.
		this.registerEvent(this.app.metadataCache.on("changed", (file) => {
			if (this.opened?.path === file.path && Date.now() - this.opened.at < 3000) this.showAsPage(file);
		}));
		this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
			const page = file instanceof TFile ? this.store.pageOf(file) : null;
			if (!page || !file.parent) return;
			const folder = file.parent.path;
			menu.addItem((item) => item.setTitle("Open as goal page").setIcon("dumbbell")
				.onClick(() => void this.openPage(page, folder)));
		}));
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof StretchGoalView) await leaf.view.draw();
		}
	}

	/** Opens a page, in the tab that already shows a goal if there is one. */
	async openPage(page: Page, folder = this.store.currentGoal()?.folder ?? "", leaf?: WorkspaceLeaf): Promise<void> {
		const { workspace } = this.app;
		const target = leaf ?? workspace.getLeavesOfType(VIEW_TYPE)[0] ?? workspace.getLeaf("tab");
		await target.setViewState({ type: VIEW_TYPE, active: true, state: { folder, page } });
		await workspace.revealLeaf(target);
	}

	async createGoal(leaf?: WorkspaceLeaf): Promise<void> {
		try {
			await this.openPage("before", await this.store.createGoal(), leaf);
		} catch (error) {
			console.error("Stretch Goal", error);
			new Notice("The goal could not be created. Check the folder in the settings.");
		}
	}

	async openAsNote(leaf: WorkspaceLeaf, folder: string, page: Page): Promise<void> {
		const note = this.store.noteFor(folder, page);
		if (!note) return;
		this.plain.set(leaf, note.path);
		await leaf.openFile(note);
	}

	private showAsPage(file: TFile): void {
		const page = this.settings.openAsPages ? this.store.pageOf(file) : null;
		if (!page) return;
		// Obsidian is still busy opening the note here, and ignores a new view until it is done.
		const tryNow = (left: number) => {
			const view = this.app.workspace.getActiveViewOfType(MarkdownView);
			if (!file.parent || view?.file !== file || this.plain.get(view.leaf) === file.path) return;
			void this.openPage(page, file.parent.path, view.leaf);
			if (left > 0) window.setTimeout(() => tryNow(left - 1), 100);
		};
		window.setTimeout(() => tryNow(5), 0);
	}
}
