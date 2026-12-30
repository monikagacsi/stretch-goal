// Clicks through every page in a real Obsidian and checks what is saved in the notes. Run: npm run test:app
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { startObsidian } from "./obsidian.mjs";

const shots = process.env.SHOTS;
const o = await startObsidian();
const { page } = o;
console.log(`Obsidian ${await page.evaluate(() => document.title.match(/[\d.]+$/)?.[0])}`);
page.setDefaultTimeout(4000);
let passed = 0;
let failed = 0;
async function test(name, work) {
	if (failed >= 6) return;
	try {
		await work();
		passed++;
		console.log(`  ✓ ${name}`);
	} catch (error) {
		failed++;
		console.log(`  ✗ ${name}\n    ${String(error.message).split("\n").slice(0, 8).join("\n    ")}`);
		if (shots) await page.screenshot({ path: join(shots, `failed-${failed}.png`) });
		await page.keyboard.press("Escape");
	}
}
const shot = async (name) => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`) }); };
const view = page.locator(".workspace-leaf.mod-active .stretch-goal");
const press = (name, options = {}) => view.getByRole("button", { name, exact: true, ...options }).click();
const fill = async (label, text) => { const f = view.getByLabel(label, { exact: true }); await f.fill(text); await f.press("Tab"); };
const until = async (check, what) => {
	let last;
	for (let i = 0; i < 40; i++) {
		try { if (await check()) return; last = undefined; } catch (e) { last = e; }
		await page.waitForTimeout(100);
	}
	throw last ?? new Error(`Not true in time: ${what ?? check}`);
};
const saved = (path, pattern) => until(async () => pattern.test(await o.read(path)), `${path} has ${pattern}`).catch(async (e) => {
	throw new Error(`${e.message}\n${await o.read(path).catch(() => "no file")}`);
});
const tab = async (name) => { await view.locator(".sg-tab", { hasText: name }).click(); await view.locator(".sg-tab.is-on", { hasText: name }).waitFor(); };
const iso = (offset) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const start = iso(-9);
const goal = `Stretch Goal/${start.slice(0, 7)} Spring reset`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

console.log("\nBefore");
await test("welcomes a new user and creates a goal with four notes", async () => {
	await page.locator(".side-dock-ribbon-action[aria-label='Open today’s workouts']").click();
	await shot("0-welcome");
	await press("Create a goal");
	await view.getByRole("heading", { name: "Before you start" }).waitFor();
	const [folder] = await o.list("Stretch Goal");
	assert.deepEqual((await o.list(`Stretch Goal/${folder}`)).sort(), ["After.md", "Before.md", "Plan.md", "Progress.md"]);
});
await test("renames the folder with the goal", async () => {
	await fill("Name", "Spring reset");
	await fill("First day", start);
	await until(async () => (await o.list("Stretch Goal")).includes(goal.split("/")[1]), "folder is renamed");
	await saved(`${goal}/Before.md`, /name: Spring reset/);
});
await test("keeps up with fast typing from field to field", async () => {
	await view.getByLabel("What do you want to reach?").focus();
	await page.keyboard.type("First aim", { delay: 5 });
	await page.keyboard.press("Tab");
	await page.keyboard.type("Quick stretch, 5 min", { delay: 15 });
	await page.keyboard.press("Tab");
	await saved(`${goal}/Before.md`, /goals:\n  - First aim\ndaily-minimum:\n  - Quick stretch, 5 min\n/);
});
await test("saves the goal and what suits the person", async () => {
	await press("1 month");
	await fill("What do you want to reach?", "Feel stronger\nKeep a steady routine");
	await fill("Daily minimum", "Morning stretch, 10 min");
	await press("I exercise sometimes");
	await press("Knee");
	await press("Wrist");
	await press("Knee");
	await press("Mat");
	await saved(`${goal}/Before.md`, /months: 1\ngoals:\n  - Feel stronger\n  - Keep a steady routine\ndaily-minimum:\n  - Morning stretch, 10 min\nlevel: I exercise sometimes\ngo-easy-on:\n  - Wrist\n[\s\S]*equipment:\n  - Mat/);
	assert.match(await view.getAttribute("class"), /sg-colour-moss/);
});
await test("saves and converts measurements", async () => {
	await fill("Weight", "70,5");
	await fill("Waist", "80");
	await saved(`${goal}/Before.md`, /Weight: 70\.5 kg"?\n  - "?Waist: 80 cm/);
	await press("lb and in");
	await saved(`${goal}/Before.md`, /Weight: 155\.4 lb"?\n  - "?Waist: 31\.5 in/);
	await press("kg and cm");
	await saved(`${goal}/Before.md`, /Weight: 70\.5 kg"?\n  - "?Waist: 80 cm/);
});
await test("adds a measurement", async () => {
	await press("Choose measurements");
	await page.locator(".modal input[type=text]").fill("Calf");
	await page.locator(".modal").getByRole("button", { name: "Add", exact: true }).click();
	await page.locator(".modal").getByRole("button", { name: "Save", exact: true }).click();
	await saved(`${goal}/Before.md`, /Calf: cm/);
});
await test("adds, shows and replaces a photo", async () => {
	const input = view.getByLabel("Face photo, before", { exact: true });
	await input.setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png });
	await until(async () => (await o.list(`${goal}/Photos`)).includes("before-face.png"));
	await view.getByRole("img", { name: "Face photo, before" }).waitFor();
	await input.setInputFiles({ name: "me.webp", mimeType: "image/webp", buffer: png });
	await until(async () => (await o.list(`${goal}/Photos`)).join() === "before-face.webp", "only the new photo is left");
	await saved(`${goal}/Before.md`, /photo-face: "?\[\[.*before-face\.webp\]\]/);
});
await shot("1-before");

console.log("\nPlan");
await test("adds links to the library", async () => {
	await tab("Plan");
	await press("Add links");
	await page.locator(".modal textarea").fill("Upper body basics | 20 min | https://www.youtube.com/watch?v=abc\nCore in 15 | 15 min | https://example.com/core\nhttps://example.com/strong_legs.pdf\n/Users/me/My videos/Hip mobility 15 min.mp4");
	await page.locator(".modal").getByRole("button", { name: "Add", exact: true }).click();
	await saved("Stretch Goal/Library.md", /1 \| Upper body basics \| Upper body \| 20 min \| https:\/\/www\.youtube\.com\/watch\?v=abc\n2 \| Core in 15 \| Core \| 15 min .*\n3 \| Strong legs \| Lower body \| 0 min .*\n4 \| Hip mobility \| Mobility \| 15 min \| file:\/\/\/Users\/me\/My%20videos/);
});
await test("adds a file from the vault", async () => {
	await mkdir(join(o.vault, "Workouts"));
	await writeFile(join(o.vault, "Workouts/Glutes 20 min.pdf"), "%PDF-1.4");
	await until(() => page.evaluate(() => !!window.app.vault.getAbstractFileByPath("Workouts/Glutes 20 min.pdf")));
	await press("Add files");
	await page.locator(".modal").getByText("Workouts/Glutes 20 min.pdf").click();
	await page.locator(".modal").getByRole("button", { name: "Add", exact: true }).click();
	await saved("Stretch Goal/Library.md", /5 \| Glutes \| Glutes \| 20 min \| Workouts\/Glutes 20 min\.pdf/);
});
await test("changes a workout", async () => {
	await press("Change Strong legs");
	await page.locator(".modal input[type=number]").fill("20");
	await page.locator(".modal").getByRole("button", { name: "Save", exact: true }).click();
	await saved("Stretch Goal/Library.md", /3 \| Strong legs \| Lower body \| 20 min/);
});
await test("adds a library workout to the daily minimum, and opens it from the day", async () => {
	await tab("Before");
	await view.getByLabel("From your library").selectOption({ label: "Core in 15" });
	await press("Add to daily minimum");
	await saved(`${goal}/Before.md`, /daily-minimum:\n  - Morning stretch, 10 min\n  - Core in 15, 15 min\n/);
	await tab("Progress");
	await view.getByRole("button", { name: "Open Core in 15" }).waitFor();
	await shot("2-minimum");
	await tab("Before");
	await fill("Daily minimum", "Morning stretch, 10 min");
	await saved(`${goal}/Before.md`, /daily-minimum:\n  - Morning stretch, 10 min\nlevel/);
	await tab("Plan");
});
await test("puts the week and the person in the prompt, but no measurements", async () => {
	await view.getByLabel("Sunday").selectOption("rest");
	await saved(`${goal}/Plan.md`, /Usual week \| normal, long, minimum, normal, normal, long, rest/);
	await view.locator(".sg-prompt", { hasText: "Sunday rest" }).waitFor();
	const prompt = await view.locator(".sg-prompt").textContent();
	assert.match(prompt, /31-day/);
	assert.match(prompt, /Go easy on: wrist/);
	assert.match(prompt, /Sunday rest/);
	assert.match(prompt, /5\. Glutes, glutes, 20 min/);
	assert.doesNotMatch(prompt, /70\.5|Weight:/);
	await press("Copy prompt");
	await until(async () => (await page.evaluate(() => navigator.clipboard.readText())) === prompt, "prompt is on the clipboard");
});
const answer = (() => {
	const lines = ["Great goal! Here is your plan:", "", "```"];
	for (let d = 1; d <= 31; d++) {
		if (d === 13) continue;
		lines.push(d % 7 === 4 ? `Day ${d} | rest` : d % 7 === 3 ? `Day ${d} | minimum` : d % 7 === 2 ? `**Day ${d}** | long | 1, 3, 4` : `Day ${d} | normal | ${d === 19 ? 9 : 3}, 2`);
	}
	for (let w = 1; w <= 5; w++) lines.push(`Week ${w} | Step ${w}${w === 3 ? " | No weights: go slower" : ""}`);
	return [...lines, "```", "Remember to drink water!"].join("\n");
})();
await test("reads a messy answer and asks about what does not fit", async () => {
	await view.getByLabel("Answer from the chatbot").fill(answer);
	await press("Check the answer");
	await view.getByText("30 days and 5 weekly steps found.").waitFor();
	await view.getByText("2 lines left out.").waitFor();
	await shot("2-plan-check");
	assert.equal(await view.getByRole("button", { name: "Save plan" }).isDisabled(), true);
	await view.getByLabel("Use instead of workout 9").selectOption({ label: "Core in 15" });
	// The page can be drawn again at any time, and the choice has to survive that.
	await page.evaluate(() => window.app.workspace.getLeavesOfType("stretch-goal-view")[0].view.draw());
	await press("Use this");
	await press("Fill from other weeks");
	await press("Save plan");
	await saved(`${goal}/Plan.md`, /Day 1 \| normal \| #3; #2\nDay 2 \| long \| #1; #3; #4\nDay 3 \| minimum\nDay 4 \| rest\n[\s\S]*Day 13 \| normal \| #3; #2\n[\s\S]*Day 19 \| normal \| #2; #2\n/);
	await saved(`${goal}/Plan.md`, /Week 3 \| Step 3 \| No weights: go slower/);
});
await test("changes one day by hand, for every same weekday", async () => {
	await view.locator(".sg-week-head").nth(1).click();
	await view.locator(".sg-plan-day .sg-icon-button").nth(0).click();
	await page.locator(".modal select").first().selectOption("long");
	await page.locator(".modal input[placeholder='Easy run, 20 min']").fill("Easy run, 25 min");
	await page.keyboard.press("Enter");
	await page.locator(".modal .checkbox-container").click();
	await page.locator(".modal").getByRole("button", { name: "Save day" }).click();
	await saved(`${goal}/Plan.md`, /Day 1 \| normal \| #3; #2\n[\s\S]*Day 8 \| long \| #3; #2; Easy run, 25 min\n[\s\S]*Day 15 \| long \| #3; #2; Easy run, 25 min\n/);
});
await shot("3-plan");

console.log("\nProgress");
await test("opens on today and saves ticks", async () => {
	await tab("Progress");
	await view.getByText(/Today, day 10 of 31/).waitFor();
	const boxes = view.locator(".sg-item input");
	await until(async () => (await boxes.count()) === 1, "a minimum day has one tick");
	await boxes.first().click();
	await saved(`${goal}/Progress.md`, /Day 10 \| minimum 1/);
	await view.getByText(/All done\./).waitFor();
});
await test("goes back a day, and quick ticks are all kept", async () => {
	await press("Day before");
	await view.getByText(/Day 9 of 31/).waitFor();
	const count = await view.locator(".sg-item input").count();
	assert.equal(count, 4);
	await page.evaluate(() => document.querySelectorAll(".workspace-leaf.mod-active .sg-item input").forEach((b) => b.click()));
	await saved(`${goal}/Progress.md`, /Day 9 \| minimum 1; #1; #3; #4\nDay 10 \| minimum 1/);
	assert.equal(await view.locator(".sg-day.sg-level-4").count(), 1);
});
await test("unticks", async () => {
	await until(async () => view.locator(".sg-item input").nth(3).isChecked());
	await view.locator(".sg-item input").nth(3).click();
	await saved(`${goal}/Progress.md`, /Day 9 \| minimum 1; #1; #3\n/);
	await until(async () => (await view.locator(".sg-day.sg-level-2").count()) === 1);
});
await test("makes a week lighter, and the last workout optional", async () => {
	await press("Make this week lighter");
	await view.getByLabel("Reason, if you like").selectOption("Period");
	await view.getByLabel("Next week").selectOption("harder");
	await saved(`${goal}/Plan.md`, /Lighter week 2 \| Period \| next: harder/);
	await view.getByText(/optional this week/).waitFor();
	await until(async () => (await view.locator(".sg-day.sg-level-4").count()) === 1, "the lighter day counts in full");
	await shot("4-progress-lighter");
	await tab("Plan");
	assert.doesNotMatch(await view.locator(".sg-prompt").textContent(), /period/i);
	await tab("Progress");
});
await test("shows what is coming but does not let it be ticked", async () => {
	await press("Today").catch(() => undefined);
	await press("Next day");
	await view.getByText(/Day 11 of 31\. You can tick these on the day\./).waitFor();
	await press("Next day");
	assert.equal(await view.locator(".sg-item input").first().isDisabled(), true);
});
await test("moves workouts to another day", async () => {
	await press("Move these workouts to another day");
	await page.locator(".modal input[type=date]").fill(iso(1));
	await page.locator(".modal").getByRole("button", { name: "Move", exact: true }).click();
	await saved(`${goal}/Plan.md`, /Day 11 \| normal \| #3; #2\nDay 12 \| rest/);
});
await test("opens days from the grid, also with the keyboard", async () => {
	await view.locator(".sg-day").nth(1).click();
	await view.getByText(/Day 2 of 31/).waitFor();
	await page.keyboard.press("ArrowRight");
	await page.keyboard.press("Enter");
	await view.getByText(/Day 9 of 31/).waitFor();
	assert.equal(await page.evaluate(() => document.activeElement?.dataset.sgKey), "day 9");
});
await test("adds up the statistics", async () => {
	await press("So far");
	await view.getByText("1 of 7", { exact: true }).first().waitFor();
	const facts = await view.locator(".sg-facts").innerText();
	assert.match(facts, /Time done\s+1 h\s/);
	assert.match(facts, /Longest run of days\s+2/);
});
await shot("5-progress");

console.log("\nAfter");
await test("compares measurements and photos", async () => {
	await tab("After");
	const input = view.getByLabel("Weight after, in kg");
	await input.fill("69,4");
	await input.press("Tab");
	await saved(`${goal}/After.md`, /Weight: 69\.4 kg/);
	await view.getByText("−1.1").waitFor();
	await view.getByLabel("Front photo, after", { exact: true }).setInputFiles({ name: "after.jpg", mimeType: "image/jpeg", buffer: png });
	await until(async () => (await o.list(`${goal}/Photos`)).includes("after-front.jpg"));
});
await test("remembers what was reached", async () => {
	await view.getByLabel("Feel stronger").click();
	await saved(`${goal}/After.md`, /reached:\n  - Feel stronger\n/);
});
await shot("6-after");
let next = "";
await test("starts the next goal with what was kept, and leaves the old one alone", async () => {
	const before = await o.read(`${goal}/Before.md`);
	await press("Create next goal");
	await view.getByRole("heading", { name: "Set your next goal" }).waitFor();
	next = `Stretch Goal/${(await o.list("Stretch Goal")).find((n) => n.endsWith("New goal"))}`;
	const note = await o.read(`${next}/Before.md`);
	assert.match(note, new RegExp(`start: ${iso(22)}`));
	assert.match(note, /Weight: 69\.4 kg/);
	assert.match(note, /photo-front: "?\[\[.*New goal\/Photos\/before-front\.jpg/);
	assert.match(note, /go-easy-on:\n  - Wrist/);
	assert.doesNotMatch(await o.read(`${next}/Plan.md`), /Day 1/);
	assert.equal(await o.read(`${goal}/Before.md`), before);
	await press("Add it to this goal");
	await saved(`${next}/Before.md`, /goals:\n  - Keep a steady routine/);
});
await shot("7-next");

console.log("\nIn the vault");
await test("still works after a goal is moved, and keeps the user's own notes", async () => {
	await page.evaluate(async ([from]) => {
		const { vault, fileManager } = window.app;
		// Otherwise Obsidian asks whether links should be updated.
		vault.setConfig("alwaysUpdateLinks", true);
		await vault.createFolder("Health/Goals");
		await fileManager.renameFile(vault.getAbstractFileByPath(from), "Health/Goals/Spring");
		await vault.process(vault.getAbstractFileByPath("Health/Goals/Spring/Progress.md"), (t) => t.replace("```stretch-goal-done", "Felt great today.\n\n```stretch-goal-done"));
	}, [goal]);
	await page.evaluate(() => window.app.workspace.getLeaf("tab").openFile(window.app.vault.getAbstractFileByPath("Health/Goals/Spring/Progress.md")));
	await view.getByText(/Today, day 10 of 31/).waitFor();
	await view.locator(".sg-item input").first().click();
	await saved("Health/Goals/Spring/Progress.md", /Felt great today\.\n\n```stretch-goal-done\nDay 9 \| minimum 1; #1; #3\n```/);
	await tab("Before");
	await view.getByRole("img", { name: "Face photo, before" }).waitFor();
});
await test("opens the plain note when asked, and stays there", async () => {
	await tab("Plan");
	await page.locator(".workspace-leaf.mod-active .view-action[aria-label='Open as note']").dispatchEvent("click");
	await until(() => page.evaluate(() => window.app.workspace.activeLeaf.view.getViewType() === "markdown" && window.app.workspace.activeLeaf.view.file.path === "Health/Goals/Spring/Plan.md"));
	await page.waitForTimeout(500);
	assert.equal(await page.evaluate(() => window.app.workspace.activeLeaf.view.getViewType()), "markdown");
});
await test("shows a change that was made in the note itself", async () => {
	await page.evaluate(() => window.app.plugins.plugins["stretch-goal"].openPage("before", "Health/Goals/Spring"));
	await page.evaluate(() => window.app.vault.process(window.app.vault.getAbstractFileByPath("Health/Goals/Spring/Before.md"), (t) => t.replace("name: Spring reset", "name: Changed by hand")));
	await until(async () => (await view.getByLabel("Name", { exact: true }).inputValue()) === "Changed by hand");
});
await test("does not lose text while typing when a note changes", async () => {
	const field = view.getByLabel("What do you want to reach?");
	await field.fill("Half a sente");
	await page.evaluate(() => window.app.vault.process(window.app.vault.getAbstractFileByPath("Health/Goals/Spring/Plan.md"), (t) => `${t}\nMore.\n`));
	await page.waitForTimeout(700);
	assert.equal(await field.inputValue(), "Half a sente");
	await field.fill("Feel stronger");
	await field.press("Tab");
	await saved("Health/Goals/Spring/Before.md", /goals:\n  - Feel stronger\n/);
});
await test("explains broken properties instead of showing an empty page", async () => {
	await page.evaluate(async () => {
		const file = window.app.vault.getAbstractFileByPath("Health/Goals/Spring/After.md");
		await window.app.vault.modify(file, (await window.app.vault.read(file)).replace("reached:", "reached: [oops\nbad: : :"));
	});
	await view.getByText(/can't be read/).waitFor();
	await page.evaluate(async () => {
		const file = window.app.vault.getAbstractFileByPath("Health/Goals/Spring/After.md");
		await window.app.vault.modify(file, (await window.app.vault.read(file)).replace("reached: [oops\nbad: : :", "reached:"));
	});
	await view.locator(".sg-tab").first().waitFor();
});
await test("shows the settings and saves a change", async () => {
	const names = ["Folder for new goals", "Colour", "Units for new goals", "Open goal notes as pages"];
	await page.evaluate(() => { window.app.setting.open(); window.app.setting.openTabById("stretch-goal"); });
	// Newer versions of Obsidian open the settings in a window of their own.
	let settings;
	await until(async () => {
		for (const p of page.context().pages()) if (await p.locator(".setting-item-name", { hasText: names[0] }).count()) settings = p;
		return !!settings;
	}, "the settings open");
	const row = (name) => settings.locator(".setting-item").filter({ has: settings.locator(".setting-item-name").getByText(name, { exact: true }) });
	for (const name of names) assert.equal(await row(name).count(), 1, name);
	if (shots) await settings.screenshot({ path: join(shots, "7-settings.png") });
	const colour = row("Colour").locator("select").first();
	await colour.selectOption("sea");
	await saved(".obsidian/plugins/stretch-goal/data.json", /"colour": "sea"/);
	await until(() => page.evaluate(() => !!document.querySelector(".stretch-goal.sg-colour-sea")), "the open page changes colour");
	await colour.selectOption("length");
	await page.evaluate(() => window.app.setting.close());
});
await test("works and fits in the phone version of Obsidian", async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.evaluate(() => window.app.emulateMobile(true));
	await page.waitForTimeout(1500);
	await page.waitForFunction(() => window.app?.isMobile && window.app.workspace?.layoutReady && window.app.plugins.plugins["stretch-goal"], null, { timeout: 20_000 });
	await page.evaluate(() => window.app.plugins.plugins["stretch-goal"].openPage("progress", "Health/Goals/Spring"));
	await page.waitForTimeout(500);
	for (const name of ["Progress", "Before", "Plan", "After"]) {
		await tab(name);
		await page.waitForTimeout(200);
		await shot(`8-phone-${name.toLowerCase()}`);
		const wide = await view.evaluate((el) => el.scrollWidth - el.clientWidth);
		assert.ok(wide <= 1, `${name} is ${wide}px too wide`);
	}
	await tab("Progress");
	await view.locator(".sg-item input").first().click();
	await saved("Health/Goals/Spring/Progress.md", /Day 10 \| minimum 1/);
});
await test("logs no errors", () => assert.deepEqual(o.errors.filter((e) => !/net::ERR|Failed to load resource/.test(e)), []));

console.log(`\n${passed} passed, ${failed} failed\n`);
await o.stop();
process.exit(failed ? 1 : 0);
