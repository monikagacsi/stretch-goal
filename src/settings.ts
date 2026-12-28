import { App, PluginSettingTab, Setting } from "obsidian";
import { COLOURS, type Colour } from "./core/colours";
import type { Units } from "./core/types";
import type StretchGoalPlugin from "./main";

export interface StretchGoalSettings {
	folder: string;
	colour: Colour | "length";
	units: Units;
	openAsPages: boolean;
}
export const DEFAULT_SETTINGS: StretchGoalSettings = {
	folder: "Stretch Goal", colour: "length", units: "metric", openAsPages: true,
};

const COLOUR_NAMES: Record<Colour | "length", string> = {
	length: "By length of the goal", moss: "Moss", berry: "Berry", marigold: "Marigold", lavender: "Lavender", sea: "Sea",
};

export class StretchGoalSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: StretchGoalPlugin) {
		super(app, plugin);
	}

	override display(): void {
		const { containerEl, plugin } = this;
		containerEl.empty();
		new Setting(containerEl)
			.setName("Folder for new goals")
			.setDesc("You can move goals anywhere in your vault later. They will still be found.")
			.addText((text) => text
				.setPlaceholder(DEFAULT_SETTINGS.folder)
				.setValue(plugin.settings.folder)
				.onChange(async (value) => {
					plugin.settings.folder = value.trim() || DEFAULT_SETTINGS.folder;
					await plugin.saveSettings();
				}));
		new Setting(containerEl)
			.setName("Colour")
			.setDesc("Each goal length has its own colour, or you can use one colour for all.")
			.addDropdown((drop) => {
				for (const c of ["length", ...COLOURS] as const) drop.addOption(c, COLOUR_NAMES[c]);
				drop.setValue(plugin.settings.colour).onChange(async (value) => {
					plugin.settings.colour = value as Colour | "length";
					await plugin.saveSettings();
				});
			});
		new Setting(containerEl)
			.setName("Units for new goals")
			.addDropdown((drop) => drop
				.addOption("metric", "Kilograms and centimetres")
				.addOption("imperial", "Pounds and inches")
				.setValue(plugin.settings.units)
				.onChange(async (value) => {
					plugin.settings.units = value as Units;
					await plugin.saveSettings();
				}));
		new Setting(containerEl)
			.setName("Open goal notes as pages")
			.setDesc("Turn this off to see the plain notes when you open them from the file list.")
			.addToggle((toggle) => toggle.setValue(plugin.settings.openAsPages).onChange(async (value) => {
				plugin.settings.openAsPages = value;
				await plugin.saveSettings();
			}));
	}
}
