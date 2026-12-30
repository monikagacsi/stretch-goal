// Starts a real Obsidian with an empty vault in a temporary folder, with only this plugin turned on.
import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { chromium } from "playwright-core";

const places = ["/Applications/Obsidian.app/Contents/MacOS/Obsidian", "/usr/bin/obsidian", `${process.env.LOCALAPPDATA ?? ""}\\Programs\\Obsidian\\Obsidian.exe`];

export async function startObsidian(port = Number(process.env.PORT ?? 9411)) {
	const binary = process.env.OBSIDIAN_PATH ?? places.find((p) => existsSync(p));
	if (!binary) throw new Error("Obsidian was not found. Set OBSIDIAN_PATH to the app.");
	const root = await mkdtemp(join(tmpdir(), "stretch-goal-"));
	const vault = join(root, "vault");
	const profile = join(root, "profile");
	const plugin = join(vault, ".obsidian", "plugins", "stretch-goal");
	await mkdir(plugin, { recursive: true });
	await mkdir(profile, { recursive: true });
	for (const file of ["main.js", "manifest.json", "styles.css"]) await cp(file, join(plugin, file));
	await writeFile(join(profile, "obsidian.json"), JSON.stringify({ vaults: { a1b2c3d4e5f60718: { path: vault, ts: 1, open: true } }, updateDisabled: true }));

	// A newer version than the installed app, such as obsidian-1.16.2.asar from the folder where Obsidian keeps its updates.
	if (process.env.OBSIDIAN_ASAR) await cp(process.env.OBSIDIAN_ASAR, join(profile, basename(process.env.OBSIDIAN_ASAR)));

	const app = spawn(binary, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "--no-sandbox", "--disable-gpu"], { stdio: "ignore" });
	let browser;
	for (let i = 0; i < 60 && !browser; i++) {
		await new Promise((r) => setTimeout(r, 500));
		browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => undefined);
	}
	if (!browser) { app.kill(); throw new Error("Obsidian did not start."); }
	let page;
	for (let i = 0; i < 60 && !page; i++) {
		page = browser.contexts()[0]?.pages().find((p) => p.url().startsWith("app://obsidian.md/index.html"));
		if (!page) await new Promise((r) => setTimeout(r, 250));
	}
	await page.waitForFunction(() => window.app?.workspace?.layoutReady, null, { timeout: 30_000 });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e)));
	page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
	// Obsidian asks this for every new vault that has plugins. This one only holds the plugin under test.
	await page.getByRole("button", { name: "Trust author and enable plugins" }).click({ timeout: 8000 }).catch(() => undefined);
	await page.waitForTimeout(500);
	await page.keyboard.press("Escape");
	await page.evaluate(async () => {
		await window.app.plugins.setEnable(true);
		await window.app.plugins.enablePluginAndSave("stretch-goal");
	});
	await page.setViewportSize({ width: 1360, height: 1000 });
	return {
		page, vault, errors, plugin,
		read: (path) => readFile(join(vault, path), "utf8"),
		list: (path = "") => readdir(join(vault, path)),
		async stop() {
			await browser.close().catch(() => undefined);
			app.kill();
			await new Promise((r) => setTimeout(r, 500));
			await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
		},
	};
}
