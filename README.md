# Grant report builder

**A free, open-source tool that takes a nonprofit from the funder's grant letter to a finished report or pitch deck, with a source for every number.**

![The opening guide, showing the workflow in three phases](docs/screenshot.png)

## Who it's for

Small nonprofit teams that write grant reports by hand from Salesforce exports and spreadsheets. You don't need to code, and most of it works without AI.

## Why I built it

I work in nonprofit operations. Each funder asks different questions about the same work, so staff often rebuild every report from scratch. AI can help with the writing, but a made-up number in a grant report can cost an organization its funder's trust. This tool uses AI for the words and keeps it away from the math.

## What you bring and what you get

| You bring | You leave with |
|---|---|
| The grant letter or reporting instructions | A Word report that answers each question |
| A Salesforce or other CRM export, as a CSV file | A PowerPoint pitch deck, if you want one |
| Your budget and spending | A score showing how fully you covered what the funder asked for |
| What happened, in your own words | Calendar reminders for the deadline and the next cycle |

## Try it

1. Select **Code**, then **Download ZIP**, and unzip the file.
2. Open `index.html` in your browser. There is nothing to install.
3. Select **Walk through the example** to see it with a fictional job training nonprofit.

When you're ready, select **Start my report** to use your own grant.

To use the Claude features, enter an [Anthropic API key](https://platform.claude.com) when the app asks. Anthropic charges for API use. Without a key, you can still analyze a letter, write a plain draft, make charts and download everything. Only the search for other grants needs Claude.

You need an internet connection to upload PDF or Word files and to download Word or PowerPoint files.

## How it works

![A step in the app, with a checklist and a preview of the next screen on the right](docs/step.png)

1. **The grant.** Paste the letter, or upload a PDF, Word or text file.
2. **Deadline.** See the days left and a schedule that leaves time for approvals.
3. **What they need.** Get a list of the goals, questions, dates and documents the funder asks for, with the words each one came from.
4. **Your data.** Load your export, match it to each goal, and explain anything that fell short.
5. **Graphics.** Choose none, low, medium or high.
6. **Format.** Choose a report, a pitch deck or both.
7. **Your report.** Read the draft, and click any number to see how it was calculated.
8. **What's next.** Set reminders, see what data is missing, and look for other grants.

## How it keeps the report honest

**The app does the math, not Claude.** Claude is told to write a code such as `{{G1}}` wherever a number belongs, and the app fills in the real value. If Claude types a number anyway, the app flags it unless the same number is in your notes or the funder's questions.

**Missed goals stay in.** The app flags any goal the draft leaves out. It asks you why a goal was missed instead of letting Claude guess.

**The letter is quoted.** When Claude finds a goal, date or question in the grant letter, the app checks that the quote is really there.

**A person has the last word.** Files are marked as a draft until every problem is fixed and you've checked every part.

**The score is arithmetic, not an AI opinion.** Reporting a missed goal costs no points. Leaving it out does. The score doesn't predict what a funder will decide.

## Privacy

- Your export is read in your browser. The rows about participants are never sent to Claude.
- Claude receives the text of the grant letter, your totals, goals and budget, and any notes you type. Leave out names and personal details.
- The search for other grants sends only what you do, where you work, the grant size and the names of your goals.
- Your setup and drafts are saved in your browser on that computer. The export isn't saved, so you load it again when you come back.
- The app warns you when a goal counts fewer than 11 people, because a small number can point to a person.

Check your organization's rules on AI and data before you use real records.

## Known limits

This is an early version. The Claude features have been tested mostly with simulated replies.

- It reads one CSV file at a time and doesn't connect to Salesforce directly.
- It can show where a number came from. It can't tell whether the sentence around it is fair, so read every answer.
- A number from your notes is accepted even if the draft uses it in the wrong place.
- Dates such as 3/4/2026 are read as month first unless the file shows otherwise.
- Scanned PDFs have no text to read. Paste the text instead.
- The grant search can miss grants or show old dates. Check the funder's own page before you apply.

## For developers

The app is plain HTML and JavaScript with no build step. To host it, turn on GitHub Pages for the main branch. To run the tests, use Node 22 or later:

```
npm test
```

The 29 tests include a set of bad drafts the checker has to catch, such as invented numbers and hidden goals.

| File | What it does |
|---|---|
| `src/core.js` | Reads the export, calculates facts, writes the drafting instructions and checks drafts |
| `src/plan.js` | Reads the grant letter, scores the match, and builds slides, advice and reminders |
| `src/charts.js` | Draws the charts |
| `src/files.js` | Reads PDF and Word letters, and writes Word and PowerPoint files |
| `src/claude.js` | Sends requests to Claude |
| `src/app.js` | Draws the screens |
| `tests/core.test.js` | Tests |
| `scripts/make-sample-data.js` | Creates the example data |

## Feedback

If you work at a nonprofit and try this, please open an issue and say where you got stuck. Don't include real participant or donor information.

## License

[MIT](LICENSE). You can use, change and share it for free.

Yvonne Guo 2026. Built with Claude. The nonprofit, funder and people in the example are fictional.
