# Stretch Goal

**Set a fitness goal, get a plan that fits your life, and follow it through. All inside [Obsidian](https://obsidian.md), and completely free.**

Stretch Goal takes you from "I should exercise more" to a day-by-day plan, a grid that fills with colour, and a before and after you can be proud of. Use your own videos, a plan from your trainer, or nothing but a goal.

- **Free, with nothing to unlock.** No subscription, no account, no ads, no paid version.
- **Any AI chatbot, or none.** Copy a prompt, paste the answer. A free chatbot is enough, and there is no key to set up.
- **Your data stays yours.** Everything is saved as normal notes in your vault. The plugin never goes online by itself.
- **Made for real life.** Bad days, busy weeks, periods and rest days all have their place.

![The Progress page: today's workouts, statistics and a grid with one square per day](docs/images/progress.png)

## Contents

- [What you get](#what-you-get)
- [Install](#install)
- [Step by step](#step-by-step)
- [Lighter weeks](#lighter-weeks)
- [What the colours mean](#what-the-colours-mean)
- [Your data and privacy](#your-data-and-privacy)
- [Limitations](#limitations)
- [Questions](#questions)
- [How it was built](#how-it-was-built)
- [Contributing](#contributing)
- [Licence](#licence)

## What you get

- **Goals of 1, 3, 6, 9 or 12 months**, each with four pages: Before, Plan, Progress and After.
- **A plan from anywhere:** your own workouts, only a goal such as "run a 5 km race", a mix of both, or a plan you already have.
- **Your own workouts:** videos, PDFs, sound files and notes in your vault, YouTube links and web pages.
- **A week that suits you:** choose a rest, minimum, normal or long day for every weekday, and how many minutes each one takes.
- **Safe progression:** every week says what gets harder, with a way to do it without weights, and the prompt asks for easier weeks in between.
- **A daily minimum:** one small habit that keeps you going on the days when nothing else happens.
- **Statistics** for the week and for everything so far: time, workout days, focus areas and your longest run.
- **Before and after:** front, side, back and face photos, and measurements in kg and cm or lb and in.
- **A next goal in one click**, with whatever you want to bring along.
- **Light and dark mode, computer and phone.**

## Install

You need Obsidian 1.7.2 or newer.

### From Obsidian

Stretch Goal is not in the community directory yet. Once it is, you will find it under **Settings → Community plugins → Browse**.

### By hand

1. Get `main.js`, `manifest.json` and `styles.css`, from the latest release or by [building them yourself](#build-it-yourself).
2. In Obsidian, open **Settings → Community plugins** and turn on community plugins if they are off.
3. Next to **Installed plugins**, press the **folder icon**. Your plugins folder opens, so there is no need to look for hidden folders.
4. Make a new folder there called `stretch-goal` and put the three files in it.
5. Back in Obsidian, press the **refresh icon** and turn on **Stretch Goal**.
6. Press the **dumbbell** in the left bar to begin.

## Step by step

### 1. Before: where are you now?

Press the dumbbell and create a goal. Choose how long it lasts, write down what you want to reach, and pick your **daily minimum**, such as a 10-minute stretch.

Tell it how active you are, what hurts and what you have at home, so your plan can take it into account. Measurements and photos are optional, but you may be glad to have them later.

![The Before page: goal, length, daily minimum, activity level, sore spots, equipment and measurements](docs/images/before.png)

> **Tip:** the daily minimum can take turns. Write `Yoga, 5 min / Stretch, 5 min` and you get yoga one day and stretching the next.

### 2. Plan: make it yours

**Choose where your plan comes from.**

| Choose | When |
| --- | --- |
| **My own workouts** | You have videos, PDFs or links that you like |
| **Only my goal** | You have no files, only something you want to reach |
| **Both** | You have some workouts and want ideas for the rest |
| **A plan I already have** | You have a plan from a trainer, a book or an app |

Then set up your week. You decide how many days you exercise and rest.

![Choosing where the plan comes from, and what kind of day each weekday is](docs/images/plan.png)

**Copy the prompt, paste the answer.** Stretch Goal writes the prompt for you. Paste it into any chatbot and paste the whole answer back, chatter included. The plugin keeps the plan, shows you what it left out, and asks about anything that does not fit, such as a missing day or a link the chatbot added.

![The prompt, a pasted answer, and one thing to check](docs/images/plan-chatbot.png)

**Look over every week.** See what is planned, what gets harder, and what to do without weights. Change any day, or every Tuesday from here on. Your old plan stays until you save the new one.

![The whole plan, week by week, with one week opened](docs/images/plan-weeks.png)

Would you rather not use a chatbot? Press **Fill in the days myself**.

<details>
<summary>What a plan looks like, if you want to write one yourself</summary>

One line per day, and one line per week for what changes:

```
Day 1 | normal | 3, 2
Day 2 | long | Run and walk, 45 min; Stretching, 15 min
Day 3 | minimum
Day 4 | rest
Week 6 | Add 1 to 2 kg | No weights: lower slowly, for 3 counts
```

Numbers are workouts from your list. Anything else is a workout in words, with `;` between workouts. Paste the lines in step 4 of the Plan page.

</details>

### 3. Progress: one day at a time

This page opens on today. Press **Open** to start a workout and tick it off when you are done. That's all you need to do each day.

- Use the arrows to go back and forth. You can still tick a day you forgot.
- Press any square in the grid to open that day.
- Life got in the way? **Move these workouts to another day** swaps the two days, so nothing gets lost.

### 4. After: see how far you came

Compare your photos and measurements, look back at the whole grid, and tick what you reached. Then press **Create next goal**. It opens a fresh start in its own folder, with the measurements, photos and settings you chose to keep.

![The After page: before and after photos, measurements, the finished grid and the next goal](docs/images/after.png)

## Lighter weeks

A plan only works if it bends. Press **Make this week lighter** on any week, ahead of time or in the middle of it. You then do one set fewer, and the last workout of each day is optional.

![A lighter week, with period as the reason](docs/images/lighter.png)

You can add a reason if you like:

- **Period** or **luteal phase:** many people feel different across their cycle, and many plans act as if nobody does. Here you can plan around it, or decide on the day.
- **Tired**, **unwell** or **busy week**, because those happen to everyone.
- **No reason** at all.

You also choose what comes next: carry on as planned, do this week's step then, or go a bit harder because you feel great.

**You never lose progress.** A lighter day counts as a full day in your grid. Nobody is asked for their gender, nothing changes automatically, and the reason stays in your notes. It is never added to the chatbot prompt.

## What the colours mean

**Each goal length has its own colour**, so you can tell your goals apart at a glance. Prefer one colour for everything? Pick it in the settings.

![The five colours in light and dark mode](docs/images/colours.png)

**Each square is one day.** In light mode a stronger day is darker, and in dark mode it is brighter.

| Square | What it means |
| --- | --- |
| Grey | Missed |
| Outline with a dot | Rest day. It never counts against you |
| Faintest colour | You did your daily minimum |
| Faint colour | You did part of the workout |
| Medium colour | Normal day done |
| Strongest colour | Long day done |
| Empty outline | Still to come |

Even the smallest effort gets a colour, and rest days don't break your run.

## Your data and privacy

- **Saved as normal notes.** Each goal is a folder with four notes and your photos. You can read them without the plugin, add your own text, and move the folder anywhere in your vault.
- **No network, no tracking.** The plugin sends nothing and collects nothing. Links only open when you press them.
- **You see what you share.** The prompt holds your goal, activity level, sore spots, equipment, week and list of workouts. Your photos, measurements and reasons for a lighter week are never in it.
- **You choose where your vault lives.** Obsidian works fully on your own device, and nothing leaves it unless you set that up. If you do use Obsidian Sync, iCloud, GitHub or another service, your goals, photos and measurements travel with the rest of your vault. You know your own setup best, and you can always keep a vault on one device only.

## Limitations

- **It is not medical advice.** Chatbots make mistakes too. Read a plan before you follow it, and see a doctor or physio about pain that is new, strong or getting worse.
- **A chatbot can't watch your videos.** It only sees the title, focus and minutes, so good titles make better plans.
- **It plans and tracks workouts, not every repeat.** You can't log the weight and repeats of each set, count calories or connect a watch.
- **Plans over 3 months repeat four weeks**, with a new step for every week. Chatbots tend to cut longer answers short.
- **Files outside your vault** only open on the computer they are on.
- **HEIC photos** from an iPhone need to be converted to JPG or PNG first.
- **There are no reminders**, and the plugin is in English only.
- **Phones:** tested in Obsidian's phone mode, but not yet on many real devices. Please report what you find.

## Questions

**Is it really free?** Yes. The plugin is free and open source. You don't need a paid chatbot, or any chatbot at all.

**Which chatbot should I use?** Any that you like. If an answer is not complete, the plugin writes a correction that you can send back.

**Can I change my plan halfway?** Yes. Edit any day, or make a new plan. Days with ticked workouts stay as they are.

**What if I miss a day?** Carry on with the next one, or move the workouts. One grey square doesn't undo the others.

**Can I have more than one goal?** Yes. Switch between them at the top right.

**Can I see the plain notes?** Yes. Press the page icon at the top right, or turn off **Open goal notes as pages** in the settings.

**What happens if I remove the plugin?** Your notes and photos stay in your vault, still readable.

<details>
<summary>More pictures: dark mode and phone</summary>

![The Progress page in dark mode](docs/images/dark.png)

![Three pages on a phone](docs/images/phone.png)

</details>

## How it was built

Stretch Goal began with a simple wish: one place to follow workouts and goals, that is easy to repeat for the next month or the next year. Every page was designed and revised before any code was written.

- **TypeScript** and the official Obsidian API, bundled with esbuild. No other libraries end up in the plugin.
- **Plain text first.** The logic in `src/core` knows nothing about Obsidian, `src/store.ts` reads and writes the notes, and `src/pages` draws the pages.
- **Tested in the real app.** 38 tests check the logic, and 31 more click through every page in a real copy of Obsidian and check what is saved.

### Build it yourself

You need Node.js 22 or newer.

```bash
npm install
npm run build      # check types and build main.js
npm run dev        # build again on every change
npm test           # test the logic
npm run test:app   # click through every page in Obsidian, in a temporary vault
npm run lint       # Obsidian's rules for plugins
```

`test:app` looks for Obsidian in the usual place. Set `OBSIDIAN_PATH` if yours is somewhere else, and close Obsidian first.

## Contributing

Ideas, bug reports and translations are welcome. For a bug, please open an issue with what you did, what happened, and your version of Obsidian. Leave out personal photos and measurements.

If Stretch Goal helps you, a star helps others find it.

## Licence

[MIT](LICENSE). Free to use, change and share.
