# Worldie project guide

Read this before working on the project. It describes the current code and its constraints.

## 1. Overview

Worldie is a static, single-page quiz. Current quizzes identify a country or territory from its flag, identify a country from its capital, or name a country's capital from a flag or country-name prompt; an optional Endless practice setting supports ongoing sessions in every quiz mode. Additional question types may be added later. The README's deployment instructions target GitHub Pages, serving the repository root from the `main` branch.

## 2. Design goals

- Keep play quick-fire and keyboard-first: Enter submits or continues, and Escape skips.
- Keep implementation simple and readable to a beginner-to-intermediate web developer.
- Stay light on older devices and slow connections: no runtime framework, web fonts, or icon library; during flag-prompt play load only the current flag and the preloaded next flag, load no flags for text prompts, and lazy-load answer-list flags near the viewport.

## 3. Hard constraints

- Keep the site static: plain HTML, vanilla JavaScript and Tailwind CSS. Runtime scripts are classic scripts, use ES2015-level syntax, and do not use modules, TypeScript, optional chaining, a framework, or a bundler.
- Tailwind is compiled with the standalone CLI into `output.css`; that production file is committed. Do not use the Play CDN. Any class toggled from JavaScript must appear literally in `index.html` or `app.js` so Tailwind can compile it.
- Do not add runtime `fetch()` or remote/CDN assets. Use relative paths. During play, load only the current flag and at most the next SVG; the answers view lazy-loads local flags near the viewport.
- Do not add animations or transitions, modals, overlays, floating popups, toasts, autocomplete, or suggestions. The transient inline “also accepted” notice is the sole exception; it has no overlay or animation.
- Keep localStorage reads and writes in `try/catch`; validate stored values before restoring them so missing, corrupt, or outdated data cannot break play.

## 4. Project structure

| Path | Purpose |
| --- | --- |
| `AGENTS.md` | Repository working rules; directs agents to this guide. |
| `PROJECT.md` | Living description of current behaviour, constraints, and decisions. |
| `README.md` | CSS build, data check, local run, and GitHub Pages instructions. |
| `index.html` | Quiz screens, controls, local stylesheet and classic-script includes. |
| `app.js` | Selection, question queue, rendering, answers, scoring, replay, and persistence. |
| `data.js` | Hand-written runtime data exposed as the global `countries` array. |
| `data/country_flags.json` | Separate 271-entry metadata catalogue, including names, capitals, and 1x1/4x3 asset paths; the page does not load it. |
| `data/flags/4x3/*.svg` | Local flag SVGs used by the quiz. |
| `data/flags/1x1/*.svg` | Local square flag SVGs; not used by the current page. |
| `src/input.css` | Tailwind CSS input and config reference. |
| `tailwind.config.js` | Tailwind content paths (`index.html`, `app.js`) and media-based dark mode. |
| `output.css` | Generated production stylesheet linked by `index.html`. |
| `tailwindcss` | Local standalone Tailwind CLI executable; ignored by `.gitignore` and not a runtime dependency. |
| `check-data.js` | Node.js validation for `data.js` categories, continents, capital aliases, duplicate main capitals, and 4x3 SVGs. |
| `.gitignore` | Excludes the local `tailwindcss` executable. |
| `.nojekyll` | Empty marker that prevents GitHub Pages from running Jekyll. |
| `.opencode/opencode.json` | Registers the Ponytail plugin and loads `PROJECT.md` as OpenCode instructions. |

The 1x1 and 4x3 asset folders currently contain 271 SVGs each. The app only references 4x3 assets whose codes appear in `data.js`.

## 5. Build, run, and deploy

Build the production CSS with the local Tailwind v4 standalone CLI:

```sh
./tailwindcss -i ./src/input.css -o ./output.css --minify
```

Validate the quiz data and required local 4x3 assets with Node.js:

```sh
node check-data.js
```

To run locally, open `index.html` directly in a browser or use any static web server; there is no JavaScript build step or project-specific server command. For deployment, follow `README.md`: publish from GitHub Pages branch `main`, folder `/` (repository root).

## 6. How it works

### Selection and question data

- `data.js` defines `var countries = [...]`. Each entry has `code`, `name`, `continent`, `aliases`, and `category`; country entries also have `capital`, and may have `capitalAliases`. `continent` must be one of the six real continents or `Other`. The code is the key used for the local flag path `data/flags/4x3/<code>.svg`.
- Example: `{ code: "af", name: "Afghanistan", continent: "Asia", aliases: [], category: "countries", capital: "Kabul" }`.
- Current categories are `countries` (197 entries) and `territories` (41); `check-data.js` enforces 197 country entries and valid continents. The default category is `countries`. The only current `Other` entry is a territory; territory entries have no capital in `data.js`.
- Defaults are `place` from `flag`, `submit` answer mode, Endless practice off, `countries`, all six real continents, and `Other` checked; Countries-only still selects 197 flags.
- `guessType` is `place` or `capital`; `promptType` is `flag`, `country`, or `capital`. Place-from-flag quizzes use the selected place categories; place-from-capital quizzes ask for the country and use only countries with a capital. Countries with the same normalised main capital share one question, which requires every matching country name before advancing. Capital-answer quizzes use the same country-with-capital eligibility and prompt from either a flag or country name. Place-type controls are disabled for all but place-from-flag quizzes; country-name prompts are disabled for place quizzes, and capital prompts are disabled for capital-answer quizzes.
- The six real continent filters and pseudo-continent `Other` select entries by exact `continent` value; every `data.js` entry has exactly one valid value. `Other` is disabled when the currently selected place types contain no `Other` entries, but its checked state is retained. A disabled `Other` checkbox neither adds flags nor satisfies the requirement to select a continent. The hint explains why it is disabled.
- The start button is disabled when there is no selected enabled continent, no selected place type for a place-from-flag quiz, or no eligible questions; Endless practice does not change this rule.
- The “View answers” screen uses the same eligible questions as Start and builds a two-column question-and-answer table only while open. It clears the table on return and does not start or persist a game; the Endless practice setting does not affect it. Place-from-flag rows show the flag and answer; capital-answer rows show the country/flag prompt beside the capital (no flag for country-name prompts); place-from-capital rows show each capital once beside all matching country names, with no flags, sorted by capital using `localeCompare`. All rows show main answers only.
- Starting a normal round maps selected questions to codes and shuffles them with the existing Fisher–Yates shuffle. In place-from-capital quizzes, each code represents one normalised main capital; progress and totals count those grouped questions. Endless practice instead draws uniformly from the full eligible question set, excluding only the question just shown; it has no cycle or seen-question tracking, shows a session tally instead of progress, and has no end screen. A one-question selection repeats that question. For flag prompts during play, only the current flag and one next flag are loaded; text prompts load no flags. The answers view additionally lazy-loads flags near the viewport. Flag images have a 1px border directly on the `<img>`.

### Answers, skips, scoring, and replay

- `normalise()` trims and lowercases text, decomposes and removes diacritics, converts `&` to `and`, removes punctuation, collapses whitespace, and removes a leading `the `. Place answers match the normalised `name` or any `aliases`; capital answers match `capital` or any `capitalAliases`. Alias-only correct answers show a transient inline notice with the accepted alias and main answer. It remains while the following question is active and clears when that question is answered correctly or skipped, or when the player quits or starts a new game. If an alias answer ends the round, the notice remains on the end screen until an end-screen action; it is not persisted or scored separately.
- `submit` is the default answer mode: the form/Enter submits, a wrong answer shows “Incorrect, try again”, and clears the current first-try flag. `auto` checks on input; for shared-capital questions it accepts each country in turn and advances only when all are named. Non-matches are silent and do not clear the first-try flag, so there is no “incorrect” feedback while typing.
- Run time uses timestamps while the player is guessing; it pauses after a skip reveal, on menus, and in hidden tabs, and accumulates across replay-skipped rounds. “Play again”, a new game, and quitting reset the run. Endless practice keeps timing until quit and has no end screen. Normal end screens show “Time so far” when skips remain or “Completion time” when the run is complete. “Show timer” only controls the in-game display.
- Skip button or Escape records the current question code in `skipped` in normal rounds, or increments the Endless practice skip tally, then reveals the answer. Normal skipped questions are not re-queued; in Endless practice they remain eligible to appear again randomly. A skipped shared-capital question reveals all matching countries, including any already named. Continue button or Enter advances after a reveal. Wrong answers are not counted as skips.
- `correctFirstTry`, `skipped`, and the total are per normal round; a shared-capital question earns one first-try point only if every matching country is named without a wrong answer. Endless practice shows a session tally of first-try correct answers and skips. The normal end screen lists that round's skipped entries. “Replay skipped” starts a freshly shuffled queue made only from that round's skipped question codes, using the same game-start path; its score and skip list reset. Further rounds can replay their own skips. “Play again” starts from the unchanged selection, not the replay subset. Endless practice has no replay-skipped action.
- An active replay stores `replaying: true` so its indicator can return after refresh. Missing `replaying` in an older saved game means false. The end screen itself is not persisted; refreshing after a round returns to the start screen.

### localStorage

All storage access and JSON parsing is guarded by `try/catch`. Invalid values are ignored or the saved game is discarded. The keys are:

| Key | Stored value and validation |
| --- | --- |
| `worldie-state-v1` | JSON `{ continentSelectionVersion, selectedContinents, game }`. Continents must be a non-empty, unique list of known values. Version `2` marks the current selection format; an older saved selection without it gains checked `Other`, while a current unchecked `Other` stays unchecked. `game` is `null` outside play. An active game without an `endless` marker is a normal game and stores `guessType`, `promptType`, `queue`, `index`, `acceptedAnswers`, `correctFirstTry`, `skipped`, optional `legacyCapitalQueue`, `firstTry`, `revealed`, `replaying`, and optional `elapsedMs`. In place-from-capital games, `queue` contains one representative code per normalised main capital and `acceptedAnswers` contains the unique country codes already named for the current question. Old saved games without `acceptedAnswers` are validated and migrated from per-country queues; their old first-try score cannot be mapped exactly, so it is capped at the number of completed grouped questions. `legacyCapitalQueue` marks migrated games and allows their older skipped questions to remain queued until reached. An endless game stores `endless: true`, its `guessType` and `promptType`, the current eligible question `code`, `acceptedAnswers`, `correctFirstTry`, non-negative integer `skippedCount`, `firstTry`, `revealed`, and optional `elapsedMs`; it stores no queue, index, skipped-question list, or replay marker. On resume it keeps the current question and draws a fresh next question that differs from it. The validator checks the current code against the stored mode and selection, counters, and partial shared-capital answers. Old games missing mode fields still default to place-from-flag. Missing, non-finite, or negative `elapsedMs` restores as `0`; time while the page is closed is not counted. Normal-game validation checks mode, queue eligibility and uniqueness, partial answers, index, score, skip positions, and booleans. Replay queues may be a non-empty eligible subset; ordinary queues must contain the full eligible set. |
| `worldie-categories-v1` | JSON list of unique known categories; must be non-empty. |
| `worldie-game-mode-v1` | JSON `{ guessType, promptType }`, validated against `place` with `flag` or `capital`, and `capital` with `flag` or `country`. Legacy strings `flag-country`, `flag-capital`, and `country-capital` are also accepted; unsupported combinations are ignored. |
| `worldie-answer-mode-v1` | String `submit` or `auto`; other values are ignored. |
| `worldie-timer-v1` | String `true` or `false`; missing or invalid values default to `true`. Controls only the in-game timer display. |
| `worldie-endless-v1` | JSON boolean; missing, invalid, or non-boolean values default to `false`. Applies to newly started games only; an active saved game always resumes in its stored mode. |

The category, game-mode, answer-mode, timer-display, and Endless practice settings have separate keys; selected continents and active run time are stored alongside the active-game record. Storage failures do not prevent the quiz from running.

## 7. Design decisions and rationale

- Compile Tailwind instead of using its CDN: reduce page weight on slow connections.
- Keep quiz data in hand-written `data.js` instead of fetching JSON: support `file://` use without an extra request.
- Put a 1px border on the flag `<img>` instead of using a background colour: keep white flags visible in both light and dark mode.
- Lazy-load flag images in the answers list to keep revision browsing light on slow connections.
- Assign one continent per country: keep filtering simple.
- Enable `Other` by counting matching data entries in the selected place types rather than hard-coding a category name: keep the rule correct if place types change.
- Keep the default country set at 197 sovereign states.
- Put South Georgia and the South Sandwich Islands in `Other`: Antarctica is not one of the six selectable real continents, and this territory has no real-continent assignment in the current model.
- Version saved continent selections so older selections gain checked `Other` once while a current unchecked choice remains unchecked.
- In auto-accept mode, do not show “incorrect”: by design, to keep play fast.
- Keep the inline alias notice until the following question is answered or skipped; show it on the end screen for a final alias answer without pausing play or persisting it.
- Use `guessType: "place"` with `promptType: "capital"` for country-from-capital quizzes so they reuse existing country-name and alias matching.
- Group countries with the same normalised main capital into one place-from-capital question and require each country once; save partial answers in the existing game record so refreshes can resume without a new storage key.
- Migrate active pre-grouping capital games by grouping their queue and capping the old first-try score at the completed grouped-question total.
- Draw each Endless practice question uniformly at random from the eligible set, excluding only the previous question, so there are no cycles.
- Reserve a compact, fixed-height feedback area above the game actions so accepted, incorrect, and skipped-answer messages do not move the controls; keep Skip/Continue on the left and Quit game on the right.
- Measure time spent guessing with timestamps, pause through skip reveals, carry it across replay-skipped rounds, and store no past-run history.
- Persist the replay marker with an active game: the replay indicator must survive a refresh.

## 8. Known limitations and ideas

- Capital names can reveal their country (for example, Mexico City, Guatemala City, Panama City, Kuwait City, Luxembourg, Singapore, Monaco, and Djibouti); this mode does not special-case them.
- The app supports place-from-flag, place-from-capital, and capital-from-flag/country-name question combinations; adding another type will require updating selection, rendering, answer matching, and saved-game validation.
- `data/country_flags.json` and each SVG folder contain 271 entries, while the live `data.js` quiz list contains 238. The JSON is not loaded or checked against `data.js` (it labels South Georgia as Antarctica while the app uses `Other`); its intended relationship to the hand-written list is undocumented (rationale unknown).
- Questions are distinct by `code`; the app does not detect or deduplicate identical flag artwork.
- `check-data.js` is the available data validator. There is no project package manifest, automated browser test suite, or CI configuration in the repository root.
