import { setIcon } from "obsidian";

/** Small building blocks. Every control has a key, so focus can return to it after the page is drawn again. */
export function section(parent: HTMLElement, title: string, note?: string): HTMLElement {
	const el = parent.createEl("section", { cls: "sg-section" });
	const head = el.createDiv({ cls: "sg-section-head" });
	const text = head.createDiv();
	text.createEl("h2", { text: title });
	if (note) text.createEl("p", { cls: "sg-muted", text: note });
	return el;
}
export function pageTitle(parent: HTMLElement, title: string, note: string): HTMLElement {
	const el = parent.createEl("header", { cls: "sg-title" });
	el.createEl("h1", { text: title });
	el.createEl("p", { cls: "sg-muted", text: note });
	return el;
}
export const row = (parent: HTMLElement, cls = "") => parent.createDiv({ cls: `sg-row ${cls}`.trim() });

export function button(
	parent: HTMLElement, text: string, onClick: () => unknown, opts: { cta?: boolean; key?: string; disabled?: boolean; label?: string } = {},
): HTMLButtonElement {
	const el = parent.createEl("button", { text, cls: opts.cta ? "sg-button mod-cta" : "sg-button", attr: { type: "button" } });
	el.dataset["sgKey"] = opts.key ?? `button ${opts.label ?? text}`;
	if (opts.label) el.setAttribute("aria-label", opts.label);
	el.disabled = opts.disabled ?? false;
	el.addEventListener("click", () => void onClick());
	return el;
}
export function iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => unknown): HTMLButtonElement {
	const el = parent.createEl("button", { cls: "sg-button sg-icon-button", attr: { type: "button", "aria-label": label } });
	el.dataset["sgKey"] = `icon ${label}`;
	setIcon(el, icon);
	el.addEventListener("click", () => void onClick());
	return el;
}
export function chips<T extends string | number | boolean>(
	parent: HTMLElement, label: string, options: { value: T; text: string }[], isOn: (value: T) => boolean, onPick: (value: T) => unknown,
): HTMLElement {
	const el = parent.createDiv({ cls: "sg-chips", attr: { role: "group", "aria-label": label } });
	for (const o of options) {
		const on = isOn(o.value);
		const chip = el.createEl("button", {
			text: o.text, cls: `sg-button sg-chip${on ? " is-on" : ""}`, attr: { type: "button", "aria-pressed": String(on) },
		});
		chip.dataset["sgKey"] = `${label} ${o.value}`;
		chip.addEventListener("click", () => void onPick(o.value));
	}
	return el;
}
export function group(parent: HTMLElement, title: string, note?: string): HTMLElement {
	const el = parent.createDiv({ cls: "sg-group" });
	el.createDiv({ cls: "sg-label", text: title });
	if (note) el.createDiv({ cls: "sg-muted", text: note });
	return el;
}

let nextId = 0;
export function field<T extends "input" | "textarea">(
	parent: HTMLElement, tag: T, label: string,
	opts: { value: string; type?: string; placeholder?: string; rows?: number; note?: string; hideLabel?: boolean; onSave: (value: string) => unknown },
): HTMLElementTagNameMap[T] {
	const el = parent.createDiv({ cls: "sg-field" });
	const id = `sg-field-${nextId++}`;
	el.createEl("label", { cls: opts.hideLabel ? "sg-hidden" : "sg-label", text: label, attr: { for: id } });
	const input = el.createEl(tag, { attr: { id } });
	if (opts.type) input.setAttribute("type", opts.type);
	if (opts.placeholder) input.setAttribute("placeholder", opts.placeholder);
	if (opts.rows) input.setAttribute("rows", String(opts.rows));
	input.value = opts.value;
	input.dataset["sgKey"] = `field ${label}`;
	input.addEventListener("change", () => void opts.onSave(input.value));
	if (opts.note) el.createDiv({ cls: "sg-muted", text: opts.note });
	return input;
}
export function dropdown<T extends string>(
	parent: HTMLElement, label: string, options: { value: T; text: string }[], value: T, onPick: (value: T) => unknown, showLabel = true,
): HTMLSelectElement {
	const wrap = parent.createEl("label", { cls: "sg-dropdown" });
	if (showLabel) wrap.createSpan({ text: label });
	const el = wrap.createEl("select", { cls: "dropdown" });
	if (!showLabel) el.setAttribute("aria-label", label);
	for (const o of options) el.createEl("option", { text: o.text, value: o.value });
	el.value = value;
	el.dataset["sgKey"] = `select ${label}`;
	el.addEventListener("change", () => void onPick(el.value as T));
	return el;
}
export function checkbox(parent: HTMLElement, text: string, checked: boolean, onChange: (checked: boolean) => unknown): HTMLInputElement {
	const label = parent.createEl("label", { cls: "sg-check" });
	const el = label.createEl("input", { type: "checkbox" });
	el.checked = checked;
	el.dataset["sgKey"] = `check ${text}`;
	el.addEventListener("change", () => void onChange(el.checked));
	label.createSpan({ text });
	return el;
}
export const note = (parent: HTMLElement, text?: string) => parent.createDiv({ cls: "sg-note", ...(text ? { text } : {}) });
export function swatch(parent: HTMLElement, level: string): HTMLElement {
	return parent.createSpan({ cls: `sg-swatch sg-level-${level}`, attr: { "aria-hidden": "true" } });
}
export function facts(parent: HTMLElement, items: [string, string][]): void {
	const el = parent.createEl("dl", { cls: "sg-facts" });
	for (const [name, value] of items) {
		const line = el.createDiv();
		line.createEl("dt", { text: name });
		line.createEl("dd", { text: value });
	}
}
export const linesOf = (text: string): string[] => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
