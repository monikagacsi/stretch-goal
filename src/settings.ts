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

	/** Obsidian 1.13 and later shows these itself, and finds them in its settings search. */
	override getSettingDefinitions(): { name: string; desc?: string; render: (setting: Setting) => void }[] {
		const { plugin } = this;
		return [{
			name: "Folder for new goals",
			desc: "You can move goals anywhere in your vault later. They will still be found.",
			render: (setting) => void setting.addText((text) => text
				.setPlaceholder(DEFAULT_SETTINGS.folder)
				.setValue(plugin.settings.folder)
				.onChange(async (value) => {
					plugin.settings.folder = value.trim() || DEFAULT_SETTINGS.folder;
					await plugin.saveSettings();
				})),
		}, {
			name: "Colour",
			desc: "Each goal length has its own colour, or you can use one colour for all.",
			render: (setting) => void setting.addDropdown((drop) => {
				for (const c of ["length", ...COLOURS] as const) drop.addOption(c, COLOUR_NAMES[c]);
				drop.setValue(plugin.settings.colour).onChange(async (value) => {
					plugin.settings.colour = value as Colour | "length";
					await plugin.saveSettings();
				});
			}),
		}, {
			name: "Units for new goals",
			render: (setting) => void setting.addDropdown((drop) => drop
				.addOption("metric", "Kilograms and centimetres")
				.addOption("imperial", "Pounds and inches")
				.setValue(plugin.settings.units)
				.onChange(async (value) => {
					plugin.settings.units = value as Units;
					await plugin.saveSettings();
				})),
		}, {
			name: "Open goal notes as pages",
			desc: "Turn this off to see the plain notes when you open them from the file list.",
			render: (setting) => void setting.addToggle((toggle) => toggle
				.setValue(plugin.settings.openAsPages)
				.onChange(async (value) => {
					plugin.settings.openAsPages = value;
					await plugin.saveSettings();
				})),
		}];
	}

	/** Shows the same settings in Obsidian before 1.13. */
	override display(): void {
		this.containerEl.empty();
		for (const { name, desc, render } of this.getSettingDefinitions()) {
			const setting = new Setting(this.containerEl).setName(name);
			if (desc) setting.setDesc(desc);
			render(setting);
		}
	}
}
