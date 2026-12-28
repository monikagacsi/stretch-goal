import { Notice, setIcon } from "obsidian";
import type { PhotoSide } from "../core/types";
import { IMAGE_TYPES, type Moment } from "../store";
import { iconButton } from "../ui";
import type { PageContext } from "../view";

export const SIDE_NAMES: Record<PhotoSide, string> = { front: "Front", side: "Side", back: "Back", face: "Face" };

/** A photo, or an empty place to add one by clicking or dropping. */
export function photoSlot(parent: HTMLElement, ctx: PageContext, moment: Moment, side: PhotoSide, caption: string): void {
	const { data, plugin, save } = ctx;
	const name = `${SIDE_NAMES[side]} photo, ${moment}`;
	const slot = parent.createDiv({ cls: "sg-photo" });
	const file = data.photos[moment][side];
	const label = slot.createEl("label", { attr: { title: file ? "Change this photo" : "Add a photo" } });
	const input = label.createEl("input", { cls: "sg-hidden", attr: { type: "file", accept: IMAGE_TYPES.map((t) => `.${t}`).join(","), "aria-label": name } });
	input.dataset["sgKey"] = `photo ${moment} ${side}`;
	if (file) {
		label.createEl("img", { attr: { src: plugin.app.vault.getResourcePath(file), alt: name } });
	} else {
		setIcon(label.createSpan({ attr: { "aria-hidden": "true" } }), "image-plus");
	}
	label.createSpan({ text: caption });

	const add = (picked: File | null | undefined) => {
		if (!picked) return;
		const extension = picked.name.split(".").pop()?.toLowerCase() ?? "";
		if (!IMAGE_TYPES.includes(extension)) {
			new Notice("Use a JPG, PNG or WebP photo. iPhone photos in HEIC need to be converted first.");
			return;
		}
		void save(async () => plugin.store.savePhoto(data.folder, moment, side, extension, await picked.arrayBuffer()));
	};
	input.addEventListener("change", () => add(input.files?.[0]));
	slot.addEventListener("dragover", (e) => { e.preventDefault(); slot.addClass("is-over"); });
	slot.addEventListener("dragleave", () => slot.removeClass("is-over"));
	slot.addEventListener("drop", (e) => { e.preventDefault(); e.stopPropagation(); slot.removeClass("is-over"); add(e.dataTransfer?.files[0]); });
	if (file) {
		iconButton(slot, "x", `Remove ${name.toLowerCase()}`, () => save(() => plugin.store.removePhoto(data.folder, moment, side)))
			.addClass("sg-photo-remove");
	}
}
