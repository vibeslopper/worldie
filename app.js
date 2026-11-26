const $ = function (id) {
    return document.getElementById(id);
};
const CONTINENTS = [
    "Africa",
    "Asia",
    "Europe",
    "North America",
    "South America",
    "Oceania",
    "Other",
];
const CONTINENT_SELECTION_VERSION = 2;
const FLAG_TYPES = ["countries", "territories"];
const GUESS_TYPES = ["place", "capital"];
const PROMPT_TYPES = ["flag", "country", "capital"];
const STORAGE_KEY = "worldie-state-v1";
const ANSWER_MODE_KEY = "worldie-answer-mode-v1";
const CATEGORY_KEY = "worldie-categories-v1";
const GAME_MODE_KEY = "worldie-game-mode-v1";
const TIMER_KEY = "worldie-timer-v1";
const ENDLESS_KEY = "worldie-endless-v1";
let alsoAcceptedNotice = null;
let capitalGroupAliasNotice = null;
let showTimer = true;
let endlessPractice = false;
let elapsedMs = 0;
let playStartedAt = null;
let timerInterval = null;
const state = {
    screen: "start",
    answerMode: "submit",
    guessType: "place",
    promptType: "flag",
    selectedContinents: CONTINENTS.slice(),
    selectedCategories: ["countries"],
    queue: [],
    index: 0,
    acceptedAnswers: [],
    correctFirstTry: 0,
    skipped: [],
    endless: false,
    endlessSkipped: 0,
    legacyCapitalQueue: false,
    firstTry: true,
    revealed: false,
    replaying: false,
    preload: null,
};
const elements = {
    startScreen: $("start-screen"),
    answersScreen: $("answers-screen"),
    playScreen: $("play-screen"),
    endScreen: $("end-screen"),
    gameHint: $("game-hint"),
    guessTypeInputs: Array.from(
        document.querySelectorAll('input[name="guess-type"]')
    ),
    promptTypeInputs: Array.from(
        document.querySelectorAll('input[name="prompt-type"]')
    ),
    countryPromptInput: $("country-prompt-input"),
    capitalPromptInput: $("capital-prompt-input"),
    modeNote: $("mode-note"),
    answerModeInputs: Array.from(
        document.querySelectorAll('input[name="answer-mode"]')
    ),
    showTimerInput: $("show-timer-input"),
    endlessInput: $("endless-input"),
    continentInputs: Array.from(
        document.querySelectorAll("#continent-list input")
    ),
    categoryInputs: Array.from(
        document.querySelectorAll("#category-list input")
    ),
    countryCount: $("country-count"),
    startButton: $("start-button"),
    viewAnswersButton: $("view-answers-button"),
    answersBackButton: $("answers-back-button"),
    answersCount: $("answers-count"),
    answersList: $("answers-list"),
    otherContinentNote: $("other-continent-note"),
    replayIndicator: $("replay-indicator"),
    progress: $("progress"),
    playTimer: $("play-timer"),
    playHeading: $("play-heading"),
    countryPrompt: $("country-prompt"),
    flagImage: $("flag-image"),
    answerLabel: $("answer-label"),
    answerForm: $("answer-form"),
    guessInput: $("guess-input"),
    submitButton: $("submit-button"),
    answerHint: $("answer-hint"),
    alsoAcceptedNotice: $("also-accepted-notice"),
    answerMessage: $("answer-message"),
    skipButton: $("skip-button"),
    continueButton: $("continue-button"),
    endTotalLabel: $("end-total-label"),
    endTimeLabel: $("end-time-label"),
    endTime: $("end-time"),
    endAlsoAcceptedNotice: $("end-also-accepted-notice"),
    endTotal: $("end-total"),
    endCorrect: $("end-correct"),
    endSkipped: $("end-skipped"),
    skippedHeading: $("skipped-heading"),
    skippedList: $("skipped-list"),
    noSkips: $("no-skips"),
    replayButton: $("replay-button"),
};

function normalise(value) {
    return value
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/&/g, "and")
        .replace(/[^\w\s]/g, "")
        .replace(/\s+/g, " ")
        .replace(/^the /, "");
}

function alsoAcceptedNoticeText() {
    return alsoAcceptedNotice
        ? "Accepted: " +
              alsoAcceptedNotice.alias +
              ". Main answer: " +
              alsoAcceptedNotice.mainAnswer
        : "";
}

function clearAlsoAcceptedNotice() {
    alsoAcceptedNotice = null;
    capitalGroupAliasNotice = null;
    elements.alsoAcceptedNotice.textContent = "";
    elements.alsoAcceptedNotice.classList.add("hidden");
    elements.endAlsoAcceptedNotice.textContent = "";
    elements.endAlsoAcceptedNotice.classList.add("hidden");
}

function elapsedMilliseconds() {
    return (
        elapsedMs +
        (playStartedAt === null
            ? 0
            : Math.max(0, Date.now() - playStartedAt))
    );
}

function formatElapsed(milliseconds) {
    const totalSeconds = Math.round(Math.max(0, milliseconds) / 1000);
    const seconds = totalSeconds % 60;
    const totalMinutes = Math.floor(totalSeconds / 60);
    const minutes = totalMinutes % 60;
    const hours = Math.floor(totalMinutes / 60);
    const secondsText = seconds < 10 ? "0" + seconds : seconds;
    if (hours > 0) {
        const minutesText = minutes < 10 ? "0" + minutes : minutes;
        return hours + ":" + minutesText + ":" + secondsText;
    }
    return totalMinutes + ":" + secondsText;
}

function updateTimerDisplay() {
    const visible = showTimer && state.screen === "playing" && !document.hidden;
    elements.playTimer.classList.toggle("hidden", !visible);
    elements.playTimer.textContent = visible
        ? "Time: " + formatElapsed(elapsedMilliseconds())
        : "";
}

function startPlayTimer() {
    if (state.screen !== "playing" || document.hidden) return;
    if (playStartedAt === null) playStartedAt = Date.now();
    if (showTimer && timerInterval === null)
        timerInterval = setInterval(updateTimerDisplay, 1000);
    updateTimerDisplay();
}

function stopPlayTimer() {
    if (playStartedAt !== null) {
        elapsedMs += Math.max(0, Date.now() - playStartedAt);
        playStartedAt = null;
    }
    if (timerInterval !== null) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
    updateTimerDisplay();
}

function syncPlayTimer() {
    if (state.screen === "playing" && !state.revealed && !document.hidden)
        startPlayTimer();
    else stopPlayTimer();
}

function flagPath(code) {
    return "data/flags/4x3/" + code + ".svg";
}

function currentFlag() {
    return countries.find((flag) => flag.code === state.queue[state.index]);
}

function selectedFlags(guessType, promptType) {
    const guess = guessType || state.guessType;
    const prompt = promptType || state.promptType;
    return countries.filter((flag) => {
        const selectedType =
            guess === "place" && prompt === "flag"
                ? state.selectedCategories.indexOf(flag.category) !== -1
                : (guess === "capital" || prompt === "capital") &&
                  flag.category === "countries" &&
                  Boolean(flag.capital);
        return (
            selectedType &&
            state.selectedContinents.indexOf(flag.continent) !== -1
        );
    });
}

function isCountryFromCapital(guessType, promptType) {
    return guessType === "place" && promptType === "capital";
}

function selectedQuestions(guessType, promptType) {
    const guess = guessType || state.guessType;
    const prompt = promptType || state.promptType;
    const flags = selectedFlags(guess, prompt);
    if (!isCountryFromCapital(guess, prompt)) return flags;
    const capitals = new Set();
    return flags.filter((flag) => {
        const capital = normalise(flag.capital);
        if (capitals.has(capital)) return false;
        capitals.add(capital);
        return true;
    });
}

function countriesForQuestion(flag, guessType, promptType) {
    const guess = guessType || state.guessType;
    const prompt = promptType || state.promptType;
    if (!flag) return [];
    if (!isCountryFromCapital(guess, prompt)) return [flag];
    const capital = normalise(flag.capital);
    return selectedFlags(guess, prompt).filter(
        (item) => normalise(item.capital) === capital
    );
}

function shuffle(items) {
    for (let index = items.length - 1; index > 0; index -= 1) {
        const otherIndex = Math.floor(Math.random() * (index + 1));
        const item = items[index];
        items[index] = items[otherIndex];
        items[otherIndex] = item;
    }
    return items;
}

function randomQuestion(questions, previousCode) {
    if (questions.length === 1) return questions[0];
    const previousIndex = questions.findIndex(
        (question) => question.code === previousCode
    );
    const randomIndex = Math.floor(
        Math.random() *
            (previousIndex === -1 ? questions.length : questions.length - 1)
    );
    return questions[
        previousIndex !== -1 && randomIndex >= previousIndex
            ? randomIndex + 1
            : randomIndex
    ];
}

function readSavedState() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        return saved ? JSON.parse(saved) : null;
    } catch (error) {
        return null;
    }
}

function saveState() {
    const game =
        state.screen === "playing"
            ? state.endless
                ? {
                      endless: true,
                      guessType: state.guessType,
                      promptType: state.promptType,
                      code: state.queue[state.index],
                      acceptedAnswers: state.acceptedAnswers,
                      correctFirstTry: state.correctFirstTry,
                      skippedCount: state.endlessSkipped,
                      firstTry: state.firstTry,
                      revealed: state.revealed,
                      elapsedMs: elapsedMilliseconds(),
                }
                : {
                      guessType: state.guessType,
                      promptType: state.promptType,
                      queue: state.queue,
                      index: state.index,
                      acceptedAnswers: state.acceptedAnswers,
                      correctFirstTry: state.correctFirstTry,
                      skipped: state.skipped,
                      legacyCapitalQueue: state.legacyCapitalQueue,
                      firstTry: state.firstTry,
                      revealed: state.revealed,
                      replaying: state.replaying,
                      elapsedMs: elapsedMilliseconds(),
                  }
            : null;
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
                continentSelectionVersion: CONTINENT_SELECTION_VERSION,
                selectedContinents: state.selectedContinents,
                game: game,
            })
        );
    } catch (error) {
        // The quiz still works when browser storage is disabled or full.
    }
}

function validCategories(categories) {
    return (
        Array.isArray(categories) &&
        categories.length > 0 &&
        categories.every((category) => FLAG_TYPES.indexOf(category) !== -1) &&
        new Set(categories).size === categories.length
    );
}

function restoreCategories() {
    try {
        const saved = localStorage.getItem(CATEGORY_KEY);
        const categories = saved ? JSON.parse(saved) : null;
        if (validCategories(categories))
            state.selectedCategories = categories.slice();
    } catch (error) {
        // Countries remain selected when browser storage is unavailable or invalid.
    }
}

function saveCategories() {
    try {
        localStorage.setItem(
            CATEGORY_KEY,
            JSON.stringify(state.selectedCategories)
        );
    } catch (error) {
        // The selected categories still work until the page is closed.
    }
}

function restoreGameMode() {
    try {
        const saved = localStorage.getItem(GAME_MODE_KEY);
        if (!saved) return;
        let mode;
        try {
            mode = JSON.parse(saved);
        } catch (error) {
            mode = legacyGameMode(saved);
        }
        if (typeof mode === "string") mode = legacyGameMode(mode);
        if (mode && validGameMode(mode.guessType, mode.promptType)) {
            state.guessType = mode.guessType;
            state.promptType = mode.promptType;
        }
    } catch (error) {
        // The flag quiz remains the default when storage is unavailable.
    }
}

function validGameMode(guessType, promptType) {
    return (
        GUESS_TYPES.indexOf(guessType) !== -1 &&
        PROMPT_TYPES.indexOf(promptType) !== -1 &&
        (guessType === "place"
            ? promptType === "flag" || promptType === "capital"
            : promptType === "flag" || promptType === "country")
    );
}

function legacyGameMode(mode) {
    if (mode === "flag-country")
        return { guessType: "place", promptType: "flag" };
    if (mode === "flag-capital")
        return { guessType: "capital", promptType: "flag" };
    if (mode === "country-capital")
        return { guessType: "capital", promptType: "country" };
    return null;
}

function savedGameMode(game) {
    if (game.guessType !== undefined || game.promptType !== undefined) {
        return { guessType: game.guessType, promptType: game.promptType };
    }
    return game.mode === undefined
        ? { guessType: "place", promptType: "flag" }
        : legacyGameMode(game.mode);
}

function saveGameMode() {
    try {
        localStorage.setItem(
            GAME_MODE_KEY,
            JSON.stringify({
                guessType: state.guessType,
                promptType: state.promptType,
            })
        );
    } catch (error) {
        // The selected quiz still works until the page is closed.
    }
}

function restoreAnswerMode() {
    try {
        const savedMode = localStorage.getItem(ANSWER_MODE_KEY);
        if (savedMode === "submit" || savedMode === "auto")
            state.answerMode = savedMode;
    } catch (error) {
        // Enter-to-submit remains the default when storage is unavailable.
    }
}

function saveAnswerMode() {
    try {
        localStorage.setItem(ANSWER_MODE_KEY, state.answerMode);
    } catch (error) {
        // The selected mode still works until the page is closed.
    }
}

function restoreTimerSetting() {
    try {
        const saved = localStorage.getItem(TIMER_KEY);
        if (saved === "true") showTimer = true;
        else if (saved === "false") showTimer = false;
    } catch (error) {
        showTimer = true;
    }
    elements.showTimerInput.checked = showTimer;
}

function saveTimerSetting() {
    try {
        localStorage.setItem(TIMER_KEY, showTimer ? "true" : "false");
    } catch (error) {
        // The timer setting still works until the page is closed.
    }
}

function restoreEndlessSetting() {
    try {
        const saved = JSON.parse(localStorage.getItem(ENDLESS_KEY));
        endlessPractice = typeof saved === "boolean" ? saved : false;
    } catch (error) {
        endlessPractice = false;
    }
    elements.endlessInput.checked = endlessPractice;
}

function saveEndlessSetting() {
    try {
        localStorage.setItem(ENDLESS_KEY, JSON.stringify(endlessPractice));
    } catch (error) {
        // The selected setting still works until the page is closed.
    }
}

function validSelection(selection) {
    return (
        Array.isArray(selection) &&
        selection.length > 0 &&
        selection.every((continent) => CONTINENTS.indexOf(continent) !== -1) &&
        new Set(selection).size === selection.length
    );
}

function isLegacyCapitalGame(game) {
    const mode = savedGameMode(game);
    return (
        game.acceptedAnswers === undefined &&
        mode &&
        isCountryFromCapital(mode.guessType, mode.promptType)
    );
}

function validEndlessGame(game) {
    if (
        game.endless !== true ||
        game.queue !== undefined ||
        game.index !== undefined ||
        game.skipped !== undefined ||
        game.replaying !== undefined ||
        game.legacyCapitalQueue !== undefined ||
        typeof game.code !== "string" ||
        !Number.isInteger(game.correctFirstTry) ||
        game.correctFirstTry < 0 ||
        !Number.isInteger(game.skippedCount) ||
        game.skippedCount < 0 ||
        (game.revealed && game.skippedCount === 0) ||
        !Array.isArray(game.acceptedAnswers) ||
        new Set(game.acceptedAnswers).size !== game.acceptedAnswers.length ||
        typeof game.firstTry !== "boolean" ||
        typeof game.revealed !== "boolean"
    )
        return false;

    const gameMode = savedGameMode(game);
    if (!gameMode || !validGameMode(gameMode.guessType, gameMode.promptType))
        return false;
    const question = selectedQuestions(
        gameMode.guessType,
        gameMode.promptType
    ).find((item) => item.code === game.code);
    if (!question) return false;
    if (!isCountryFromCapital(gameMode.guessType, gameMode.promptType))
        return game.acceptedAnswers.length === 0;

    const answerCodes = new Set(
        countriesForQuestion(
            question,
            gameMode.guessType,
            gameMode.promptType
        ).map((item) => item.code)
    );
    return (
        game.acceptedAnswers.length < answerCodes.size &&
        game.acceptedAnswers.every((code) => answerCodes.has(code))
    );
}

function validGame(game) {
    if (
        !game ||
        (game.endless !== undefined && typeof game.endless !== "boolean")
    )
        return false;
    if (game.endless === true) return validEndlessGame(game);
    if (
        !Array.isArray(game.queue) ||
        !Array.isArray(game.skipped) ||
        !Number.isInteger(game.index) ||
        !Number.isInteger(game.correctFirstTry) ||
        game.correctFirstTry < 0 ||
        typeof game.firstTry !== "boolean" ||
        typeof game.revealed !== "boolean" ||
        (game.replaying !== undefined && typeof game.replaying !== "boolean") ||
        (game.legacyCapitalQueue !== undefined &&
            typeof game.legacyCapitalQueue !== "boolean")
    )
        return false;

    const acceptedAnswers =
        game.acceptedAnswers === undefined ? [] : game.acceptedAnswers;
    if (
        !Array.isArray(acceptedAnswers) ||
        new Set(acceptedAnswers).size !== acceptedAnswers.length
    )
        return false;

    const replaying = game.replaying === true;
    const gameMode = savedGameMode(game);
    if (!gameMode || !validGameMode(gameMode.guessType, gameMode.promptType))
        return false;
    if (
        game.legacyCapitalQueue === true &&
        !isCountryFromCapital(gameMode.guessType, gameMode.promptType)
    )
        return false;
    const legacyCapitalGame = isLegacyCapitalGame(game);
    const eligible = new Set(
        (legacyCapitalGame
            ? selectedFlags(gameMode.guessType, gameMode.promptType)
            : selectedQuestions(gameMode.guessType, gameMode.promptType)
        ).map((flag) => flag.code)
    );
    const queue = new Set(game.queue);
    const skipped = new Set(game.skipped);
    if (
        game.queue.length === 0 ||
        game.queue.length > eligible.size ||
        (!replaying && game.queue.length !== eligible.size) ||
        game.index < 0 ||
        game.index >= game.queue.length ||
        queue.size !== game.queue.length ||
        game.queue.some((code) => !eligible.has(code)) ||
        skipped.size !== game.skipped.length
    )
        return false;

    const skippedBefore = game.skipped.filter(
        (code) => game.queue.indexOf(code) < game.index
    ).length;
    if (
        game.skipped.some((code) => {
            const position = game.queue.indexOf(code);
            return (
                position < 0 ||
                (position > game.index && game.legacyCapitalQueue !== true) ||
                (position === game.index && !game.revealed)
            );
        })
    )
        return false;

    if (!legacyCapitalGame) {
        if (!isCountryFromCapital(gameMode.guessType, gameMode.promptType)) {
            if (acceptedAnswers.length) return false;
        } else {
            const flag = countries.find(
                (item) => item.code === game.queue[game.index]
            );
            const answerCodes = new Set(
                countriesForQuestion(
                    flag,
                    gameMode.guessType,
                    gameMode.promptType
                ).map((item) => item.code)
            );
            if (
                acceptedAnswers.length >= answerCodes.size ||
                acceptedAnswers.some((code) => !answerCodes.has(code))
            )
                return false;
        }
    }

    return (
        game.revealed === skipped.has(game.queue[game.index]) &&
        game.correctFirstTry <= game.index - skippedBefore
    );
}

function migrateLegacyCapitalGame(game) {
    const mode = savedGameMode(game);
    const eligible = selectedFlags(mode.guessType, mode.promptType);
    const questions = selectedQuestions(mode.guessType, mode.promptType);
    const flagsByCode = new Map(eligible.map((flag) => [flag.code, flag]));
    const groupsByCapital = new Map();
    const groups = [];
    const positions = new Map();

    game.queue.forEach((code, index) => {
        const flag = flagsByCode.get(code);
        const capital = normalise(flag.capital);
        let group = groupsByCapital.get(capital);
        if (!group) {
            group = {
                flag: questions.find(
                    (question) => normalise(question.capital) === capital
                ),
                codes: [],
                skippedCodes: [],
                completed: false,
            };
            groupsByCapital.set(capital, group);
            groups.push(group);
        }
        group.codes.push(code);
        positions.set(code, index);
    });

    const oldSkipped = new Set(game.skipped);
    const currentCode = game.queue[game.index];
    let currentGroup = null;
    groups.forEach((group) => {
        group.skippedCodes = group.codes.filter((code) =>
            oldSkipped.has(code)
        );
        if (group.codes.indexOf(currentCode) !== -1) currentGroup = group;
        const skippedBefore = group.skippedCodes.some(
            (code) => positions.get(code) < game.index
        );
        const allAnswersQueued = countriesForQuestion(
            group.flag,
            mode.guessType,
            mode.promptType
        ).every((item) => group.codes.indexOf(item.code) !== -1);
        const allProcessed = group.codes.every(
            (code) => positions.get(code) < game.index
        );
        const currentSkipped =
            game.revealed && group.codes.indexOf(currentCode) !== -1;
        group.completed =
            !currentSkipped &&
            (skippedBefore || (allAnswersQueued && allProcessed));
    });

    const completed = groups.filter((group) => group.completed);
    const pending = groups.filter((group) => !group.completed);
    const ordered = completed.concat(pending);
    const queue = ordered.map((group) => group.flag.code);
    const index = completed.length;
    const currentQuestion = ordered[index];
    const acceptedAnswers = currentQuestion.codes.filter(
        (code) => positions.get(code) < game.index && !oldSkipped.has(code)
    );
    const skipped = groups
        .filter((group) => group.skippedCodes.length)
        .map((group) => group.flag.code);
    const skippedBefore = skipped.filter(
        (code) => queue.indexOf(code) < index
    ).length;

    return {
        guessType: mode.guessType,
        promptType: mode.promptType,
        queue: queue,
        index: index,
        acceptedAnswers: acceptedAnswers,
        correctFirstTry: Math.min(
            game.correctFirstTry,
            index - skippedBefore
        ),
        skipped: skipped,
        legacyCapitalQueue: true,
        firstTry:
            currentQuestion === currentGroup &&
            acceptedAnswers.length === 0
                ? game.firstTry
                : false,
        revealed: skipped.indexOf(queue[index]) !== -1,
        replaying: game.replaying === true,
        elapsedMs: game.elapsedMs,
    };
}

function restoreState() {
    const saved = readSavedState();
    if (!saved || !validSelection(saved.selectedContinents)) return;
    state.selectedContinents = saved.selectedContinents.slice();
    if (
        saved.continentSelectionVersion !== CONTINENT_SELECTION_VERSION &&
        state.selectedContinents.indexOf("Other") === -1
    )
        state.selectedContinents.push("Other");
    if (!saved.game) return;
    const legacyCapitalGame = isLegacyCapitalGame(saved.game);
    let game = saved.game;
    if (!validGame(game)) {
        saveState();
        return;
    }
    if (legacyCapitalGame) {
        game = migrateLegacyCapitalGame(game);
        if (!validGame(game)) {
            saveState();
            return;
        }
    }
    if (game.endless === true) {
        const gameMode = savedGameMode(game);
        const questions = selectedQuestions(
            gameMode.guessType,
            gameMode.promptType
        );
        elapsedMs =
            Number.isFinite(game.elapsedMs) && game.elapsedMs >= 0
                ? game.elapsedMs
                : 0;
        state.screen = "playing";
        state.guessType = gameMode.guessType;
        state.promptType = gameMode.promptType;
        saveGameMode();
        state.queue = [
            game.code,
            randomQuestion(questions, game.code).code,
        ];
        state.index = 0;
        state.acceptedAnswers = game.acceptedAnswers.slice();
        state.correctFirstTry = game.correctFirstTry;
        state.skipped = [];
        state.endless = true;
        state.endlessSkipped = game.skippedCount;
        state.legacyCapitalQueue = false;
        state.firstTry = game.firstTry;
        state.revealed = game.revealed;
        state.replaying = false;
        return;
    }
    elapsedMs =
        Number.isFinite(game.elapsedMs) && game.elapsedMs >= 0
            ? game.elapsedMs
            : 0;
    state.screen = "playing";
    const gameMode = savedGameMode(game);
    state.guessType = gameMode.guessType;
    state.promptType = gameMode.promptType;
    saveGameMode();
    state.queue = game.queue.slice();
    state.index = game.index;
    state.acceptedAnswers = game.acceptedAnswers
        ? game.acceptedAnswers.slice()
        : [];
    state.correctFirstTry = game.correctFirstTry;
    state.skipped = game.skipped.slice();
    state.endless = false;
    state.endlessSkipped = 0;
    state.legacyCapitalQueue = game.legacyCapitalQueue === true;
    state.firstTry = game.firstTry;
    state.revealed = game.revealed;
    state.replaying = game.replaying === true;
    if (legacyCapitalGame) saveState();
}

function updateStartScreen() {
    elements.guessTypeInputs.forEach((input) => {
        input.checked = input.value === state.guessType;
    });
    elements.promptTypeInputs.forEach((input) => {
        input.checked = input.value === state.promptType;
    });
    elements.continentInputs.forEach((input) => {
        input.checked = state.selectedContinents.indexOf(input.value) !== -1;
    });
    const placeFromFlag =
        state.guessType === "place" && state.promptType === "flag";
    const countryFromCapital =
        state.guessType === "place" && state.promptType === "capital";
    elements.categoryInputs.forEach((input) => {
        input.disabled = !placeFromFlag;
        input.checked = placeFromFlag
            ? state.selectedCategories.indexOf(input.value) !== -1
            : input.value === "countries";
        input.parentElement.classList.toggle(
            "opacity-50",
            !placeFromFlag && input.value === "territories"
        );
    });
    const selectedPlaceTypes = elements.categoryInputs
        .filter((input) => input.checked)
        .map((input) => input.value);
    const otherCount = countries.filter(
        (flag) =>
            flag.continent === "Other" &&
            selectedPlaceTypes.indexOf(flag.category) !== -1
    ).length;
    const otherContinent = elements.continentInputs.find(
        (input) => input.value === "Other"
    );
    const otherDisabled = otherCount === 0;
    otherContinent.disabled = otherDisabled;
    otherContinent.parentElement.classList.toggle(
        "opacity-50",
        otherDisabled
    );
    elements.otherContinentNote.classList.toggle("hidden", !otherDisabled);
    elements.countryPromptInput.disabled = state.guessType === "place";
    elements.countryPromptInput.parentElement.classList.toggle(
        "opacity-50",
        state.guessType === "place"
    );
    elements.capitalPromptInput.disabled = state.guessType !== "place";
    elements.capitalPromptInput.parentElement.classList.toggle(
        "opacity-50",
        state.guessType !== "place"
    );
    elements.modeNote.textContent = placeFromFlag
        ? "Place quizzes use flags; country-name prompts are for capitals."
        : countryFromCapital
        ? "Capitals with multiple country answers appear once; name every matching country."
        : "Capital quizzes use countries only; territories and dependencies are unavailable.";
    const count = selectedQuestions().length;
    elements.countryCount.textContent =
        count +
        (placeFromFlag
            ? count === 1
                ? " flag selected"
                : " flags selected"
            : countryFromCapital
            ? count === 1
                ? " question selected"
                : " questions selected"
            : count === 1
            ? " country selected"
            : " countries selected");
    const hasSelectedContinent = elements.continentInputs.some(
        (input) => input.checked && !input.disabled
    );
    elements.startButton.disabled =
        !hasSelectedContinent ||
        (placeFromFlag && state.selectedCategories.length === 0) ||
        count === 0;
    elements.viewAnswersButton.disabled = elements.startButton.disabled;
}

function updateAnswerMode() {
    const autoAccept = state.answerMode === "auto";
    const placeQuiz = state.guessType === "place";
    const countryPrompt = state.promptType === "country";
    const countryFromCapital =
        placeQuiz && state.promptType === "capital";
    elements.answerModeInputs.forEach((input) => {
        input.checked = input.value === state.answerMode;
    });
    elements.answerLabel.textContent = placeQuiz
        ? countryFromCapital
            ? "Country"
            : "Country or territory"
        : "Capital city";
    elements.playHeading.textContent = placeQuiz
        ? countryFromCapital
            ? "Identify the country from its capital"
            : "Identify the flag"
        : "Name the capital";
    elements.submitButton.classList.toggle("hidden", autoAccept);
    elements.answerHint.classList.toggle("hidden", !autoAccept);
    elements.answerHint.textContent = autoAccept
        ? countryFromCapital
            ? "Auto-accept: type each country in turn. Esc to skip."
            : "Auto-accept: just type the answer. Esc to skip."
        : "";
    const prompt = countryFromCapital
        ? "Which country has this capital? For shared capitals, name every country."
        : placeQuiz
        ? "Name the country or territory from the flag."
        : countryPrompt
        ? "Name the capital of the country shown."
        : "Name the capital from the flag.";
    elements.gameHint.textContent =
        prompt +
        (autoAccept
            ? countryFromCapital
                ? " Type each country or Esc to skip."
                : " Just type the answer or Esc to skip."
            : countryFromCapital
            ? " Press Enter after each country or Esc to skip."
            : " Press Enter to answer or Esc to skip.");
}

function preloadNextFlag() {
    state.preload = state.index + 1 < state.queue.length ? new Image() : null;
    if (state.preload)
        state.preload.src = flagPath(state.queue[state.index + 1]);
}

function capitalQuestionStatus(flag) {
    const candidates = countriesForQuestion(flag);
    if (candidates.length < 2) return "";
    const accepted = candidates.filter(
        (item) => state.acceptedAnswers.indexOf(item.code) !== -1
    );
    if (!accepted.length)
        return (
            "This capital has " +
            candidates.length +
            " country answers. Name them all."
        );
    const remaining = candidates.length - accepted.length;
    return (
        accepted.map((item) => item.name).join(", ") +
        " accepted (" +
        accepted.length +
        " of " +
        candidates.length +
        "). Name " +
        (remaining === 1
            ? "the other country."
            : "the remaining " + remaining + " countries.")
    );
}

function renderPlaying() {
    const flag = currentFlag();
    if (!flag) {
        if (state.endless) return;
        return finishGame();
    }
    elements.replayIndicator.textContent = state.endless
        ? "Endless practice"
        : "Replaying skipped questions";
    elements.replayIndicator.classList.toggle(
        "hidden",
        !state.replaying && !state.endless
    );
    const acceptedNotice = alsoAcceptedNoticeText();
    elements.alsoAcceptedNotice.textContent = acceptedNotice;
    elements.alsoAcceptedNotice.classList.toggle("hidden", !acceptedNotice);
    elements.progress.textContent = state.endless
        ? "Correct: " +
          state.correctFirstTry +
          " · Skipped: " +
          state.endlessSkipped
        : state.index + 1 + " / " + state.queue.length;
    const textPrompt = state.promptType !== "flag";
    elements.flagImage.classList.toggle("hidden", textPrompt);
    elements.countryPrompt.classList.toggle("hidden", !textPrompt);
    elements.countryPrompt.textContent = textPrompt
        ? state.promptType === "capital"
            ? flag.capital
            : flag.name
        : "";
    if (textPrompt) {
        elements.flagImage.removeAttribute("src");
        state.preload = null;
    } else {
        elements.flagImage.src = flagPath(flag.code);
        preloadNextFlag();
    }
    elements.guessInput.value = "";
    elements.guessInput.disabled = state.revealed;
    elements.submitButton.disabled = state.revealed;
    elements.skipButton.classList.toggle("hidden", state.revealed);
    elements.continueButton.classList.toggle("hidden", !state.revealed);
    elements.answerMessage.classList.remove(
        "text-rose-700",
        "dark:text-rose-300"
    );
    let answerMessage = "";
    if (
        state.revealed &&
        isCountryFromCapital(state.guessType, state.promptType)
    ) {
        const candidates = countriesForQuestion(flag);
        const accepted = candidates.filter(
            (item) => state.acceptedAnswers.indexOf(item.code) !== -1
        );
        const remaining = candidates.filter(
            (item) => state.acceptedAnswers.indexOf(item.code) === -1
        );
        answerMessage =
            candidates.length > 1
                ? accepted.length
                    ? "Skipped. " +
                      accepted.map((item) => item.name).join(", ") +
                      " accepted; also needed: " +
                      remaining.map((item) => item.name).join(", ") +
                      "."
                    : "Skipped. Answers: " +
                      candidates.map((item) => item.name).join(", ") +
                      "."
                : "Skipped. The country was " + flag.name + ".";
    } else if (state.revealed) {
        answerMessage =
            state.guessType === "place"
                ? "Skipped. The answer was " + flag.name + "."
                : "Skipped. The capital was " + flag.capital + ".";
    } else if (isCountryFromCapital(state.guessType, state.promptType)) {
        answerMessage = capitalQuestionStatus(flag);
    }
    elements.answerMessage.textContent = answerMessage;
    elements.answerMessage.classList.toggle("hidden", !answerMessage);
    (state.revealed ? elements.continueButton : elements.guessInput).focus();
}

function renderEndScreen() {
    const placeQuiz = state.guessType === "place";
    const countryFromCapital =
        placeQuiz && state.promptType === "capital";
    const flagQuiz = placeQuiz && state.promptType === "flag";
    elements.endAlsoAcceptedNotice.textContent = alsoAcceptedNoticeText();
    elements.endAlsoAcceptedNotice.classList.toggle(
        "hidden",
        !alsoAcceptedNotice
    );
    elements.endTotalLabel.textContent = flagQuiz ? "Flags:" : "Questions:";
    elements.endTimeLabel.textContent =
        state.skipped.length > 0 ? "Time so far:" : "Completion time:";
    elements.endTime.textContent = formatElapsed(elapsedMs);
    elements.skippedHeading.textContent = placeQuiz
        ? countryFromCapital
            ? "Skipped capitals"
            : "Skipped places"
        : "Skipped capitals";
    elements.endTotal.textContent = state.queue.length;
    elements.endCorrect.textContent = state.correctFirstTry;
    elements.endSkipped.textContent = state.skipped.length;
    elements.replayButton.textContent =
        "Replay skipped (" + state.skipped.length + ")";
    elements.replayButton.classList.toggle(
        "hidden",
        state.skipped.length === 0
    );
    elements.skippedList.textContent = "";
    elements.noSkips.classList.toggle("hidden", state.skipped.length > 0);
    state.skipped.forEach((code) => {
        const flag = countries.find((item) => item.code === code);
        const listItem = document.createElement("li");
        listItem.textContent = placeQuiz
            ? countryFromCapital
                ? flag.capital +
                  " → " +
                  countriesForQuestion(flag)
                      .map((item) => item.name)
                      .join(", ")
                : flag.name
            : flag.name + " — " + flag.capital;
        elements.skippedList.appendChild(listItem);
    });
}

function renderAnswers() {
    const countryFromCapital = isCountryFromCapital(
        state.guessType,
        state.promptType
    );
    const flags = selectedQuestions().sort((a, b) =>
        (state.promptType === "capital" ? a.capital : a.name).localeCompare(
            state.promptType === "capital" ? b.capital : b.name
        )
    );
    const rows = document.createDocumentFragment();
    const images = [];
    elements.answersCount.textContent =
        flags.length +
        (countryFromCapital
            ? flags.length === 1
                ? " question"
                : " questions"
            : flags.length === 1
            ? " answer"
            : " answers");
    elements.answersList.textContent = "";
    flags.forEach((flag) => {
        const row = document.createElement("tr");
        const question = document.createElement("td");
        question.className = "px-4 py-2";
        if (state.promptType === "flag") {
            const image = document.createElement("img");
            image.width = 80;
            image.height = 60;
            image.loading = "lazy";
            image.decoding = "async";
            image.alt = "";
            image.className =
                "block h-auto border border-solid border-slate-400 dark:border-slate-500";
            question.appendChild(image);
            images.push(image);
        }
        if (state.promptType === "capital") {
            const capital = document.createElement("span");
            capital.className = "font-medium";
            capital.textContent = flag.capital;
            question.appendChild(capital);
        }
        if (state.guessType === "capital") {
            const name = document.createElement("span");
            name.className =
                state.promptType === "flag"
                    ? "block text-sm text-slate-600 dark:text-slate-300"
                    : "font-medium";
            name.textContent = flag.name;
            question.appendChild(name);
        }
        const answer = document.createElement("td");
        answer.className = "px-4 py-2 font-semibold";
        answer.textContent =
            countryFromCapital
                ? countriesForQuestion(flag)
                      .map((item) => item.name)
                      .join(", ")
                : state.guessType === "place"
                ? flag.name
                : flag.capital;
        row.appendChild(question);
        row.appendChild(answer);
        rows.appendChild(row);
    });
    elements.answersList.appendChild(rows);
    images.forEach((image, index) => {
        image.src = flagPath(flags[index].code);
    });
}

function render() {
    updateAnswerMode();
    elements.gameHint.classList.toggle("hidden", state.screen === "answers");
    elements.startScreen.classList.toggle("hidden", state.screen !== "start");
    elements.answersScreen.classList.toggle(
        "hidden",
        state.screen !== "answers"
    );
    elements.playScreen.classList.toggle("hidden", state.screen !== "playing");
    elements.endScreen.classList.toggle("hidden", state.screen !== "end");
    if (state.screen === "start") {
        stopPlayTimer();
        updateStartScreen();
    } else if (state.screen === "playing") {
        renderPlaying();
        syncPlayTimer();
    } else if (state.screen === "end") {
        stopPlayTimer();
        renderEndScreen();
    }
}

function openAnswers() {
    state.screen = "answers";
    render();
    renderAnswers();
    elements.answersBackButton.focus();
    window.scrollTo(0, 0);
}

function closeAnswers() {
    elements.answersList.textContent = "";
    state.screen = "start";
    render();
    elements.viewAnswersButton.focus();
}

function startGame(questions) {
    stopPlayTimer();
    if (!questions) elapsedMs = 0;
    clearAlsoAcceptedNotice();
    const gameQuestions = questions || selectedQuestions();
    if (!gameQuestions.length) return;
    state.endless = !questions && endlessPractice;
    if (state.endless) {
        const first = randomQuestion(gameQuestions);
        state.queue = [
            first.code,
            randomQuestion(gameQuestions, first.code).code,
        ];
    } else {
        state.queue = shuffle(
            gameQuestions.map((question) => question.code)
        );
    }
    state.index = 0;
    state.acceptedAnswers = [];
    state.correctFirstTry = 0;
    state.skipped = [];
    state.endlessSkipped = 0;
    state.legacyCapitalQueue = false;
    state.firstTry = true;
    state.revealed = false;
    state.replaying = Boolean(questions) && !state.endless;
    state.screen = "playing";
    saveState();
    render();
}

function replaySkipped() {
    if (state.endless) return;
    startGame(
        state.skipped.map((code) =>
            countries.find((item) => item.code === code)
        )
    );
}

function finishGame() {
    if (state.endless) return;
    stopPlayTimer();
    state.screen = "end";
    saveState();
    render();
}

function moveNext(acceptedAlias) {
    clearAlsoAcceptedNotice();
    if (state.endless) {
        state.queue.shift();
        const nextQuestion = randomQuestion(
            selectedQuestions(),
            state.queue[0]
        );
        state.queue.push(nextQuestion.code);
        state.index = 0;
        state.revealed = false;
    } else {
        state.index += 1;
        state.revealed =
            state.index < state.queue.length &&
            state.skipped.indexOf(state.queue[state.index]) !== -1;
    }
    state.acceptedAnswers = [];
    state.firstTry = true;
    alsoAcceptedNotice = acceptedAlias || null;
    if (state.revealed) clearAlsoAcceptedNotice();
    if (!state.endless && state.index === state.queue.length)
        return finishGame();
    saveState();
    render();
}

function skipCurrent() {
    if (state.screen !== "playing" || state.revealed) return;
    clearAlsoAcceptedNotice();
    if (state.endless) state.endlessSkipped += 1;
    else state.skipped.push(currentFlag().code);
    state.revealed = true;
    saveState();
    render();
}

function matchAnswer(flag, guess) {
    const placeAnswer = state.guessType === "place";
    const capitalCountryQuiz =
        placeAnswer && state.promptType === "capital";
    const candidates = capitalCountryQuiz
        ? countriesForQuestion(flag)
        : [flag];
    const mainAnswer = candidates.find(
        (item) => normalise(placeAnswer ? item.name : item.capital) === guess
    );
    if (mainAnswer)
        return {
            mainAnswer: placeAnswer ? mainAnswer.name : mainAnswer.capital,
            matchedAlias: null,
            code: mainAnswer.code,
        };
    const aliasAnswer = candidates.find((item) => {
        const aliases = placeAnswer ? item.aliases : item.capitalAliases || [];
        return aliases.some((answer) => normalise(answer) === guess);
    });
    if (!aliasAnswer) return null;
    const aliases = placeAnswer
        ? aliasAnswer.aliases
        : aliasAnswer.capitalAliases || [];
    return {
        mainAnswer: placeAnswer ? aliasAnswer.name : aliasAnswer.capital,
        matchedAlias: aliases.find((answer) => normalise(answer) === guess),
        code: aliasAnswer.code,
    };
}

function checkAnswer() {
    const guess = normalise(elements.guessInput.value);
    if (!guess) {
        if (state.answerMode === "submit") elements.guessInput.focus();
        return;
    }
    const flag = currentFlag();
    const countryFromCapital = isCountryFromCapital(
        state.guessType,
        state.promptType
    );
    const match = matchAnswer(flag, guess);
    if (match) {
        if (countryFromCapital) {
            const candidates = countriesForQuestion(flag);
            if (state.acceptedAnswers.indexOf(match.code) !== -1) {
                const remaining = candidates.filter(
                    (item) => state.acceptedAnswers.indexOf(item.code) === -1
                );
                elements.answerMessage.textContent =
                    match.mainAnswer +
                    " already accepted. " +
                    (remaining.length === 1
                        ? "Name the other country."
                        : "Name the remaining countries.");
                elements.answerMessage.classList.remove(
                    "hidden",
                    "text-rose-700",
                    "dark:text-rose-300"
                );
                elements.guessInput.value = "";
                elements.guessInput.focus();
                return;
            }
            state.acceptedAnswers.push(match.code);
            if (match.matchedAlias)
                capitalGroupAliasNotice = {
                    alias: match.matchedAlias,
                    mainAnswer: match.mainAnswer,
                };
            const complete = candidates.every(
                (item) => state.acceptedAnswers.indexOf(item.code) !== -1
            );
            if (!complete) {
                saveState();
                render();
                return;
            }
            if (state.firstTry) state.correctFirstTry += 1;
            return moveNext(capitalGroupAliasNotice);
        }
        if (state.firstTry) state.correctFirstTry += 1;
        return moveNext(
            match.matchedAlias
                ? {
                      alias: match.matchedAlias,
                      mainAnswer: match.mainAnswer,
                  }
                : null
        );
    }
    if (state.answerMode === "auto") return;
    state.firstTry = false;
    elements.answerMessage.textContent =
        "Incorrect, try again." +
        (countryFromCapital ? " " + capitalQuestionStatus(flag) : "");
    elements.answerMessage.classList.remove("hidden");
    elements.answerMessage.classList.add("text-rose-700", "dark:text-rose-300");
    saveState();
    elements.guessInput.focus();
    elements.guessInput.select();
}

function clearGame() {
    stopPlayTimer();
    elapsedMs = 0;
    clearAlsoAcceptedNotice();
    state.screen = "start";
    state.queue = [];
    state.index = 0;
    state.acceptedAnswers = [];
    state.correctFirstTry = 0;
    state.skipped = [];
    state.endless = false;
    state.endlessSkipped = 0;
    state.legacyCapitalQueue = false;
    state.firstTry = true;
    state.revealed = false;
    state.replaying = false;
    saveState();
    render();
}

elements.continentInputs.forEach((input) =>
    input.addEventListener("change", () => {
        state.selectedContinents = elements.continentInputs
            .filter((item) => item.checked)
            .map((item) => item.value);
        saveState();
        updateStartScreen();
    })
);
elements.guessTypeInputs.forEach((input) =>
    input.addEventListener("change", () => {
        if (!input.checked) return;
        state.guessType = input.value === "capital" ? "capital" : "place";
        if (
            (state.guessType === "place" && state.promptType === "country") ||
            (state.guessType === "capital" && state.promptType === "capital")
        )
            state.promptType = "flag";
        saveGameMode();
        updateAnswerMode();
        updateStartScreen();
    })
);
elements.promptTypeInputs.forEach((input) =>
    input.addEventListener("change", () => {
        if (
            !input.checked ||
            (state.guessType === "place" && input.value === "country") ||
            (state.guessType === "capital" && input.value === "capital")
        )
            return;
        state.promptType = input.value;
        saveGameMode();
        updateAnswerMode();
        updateStartScreen();
    })
);
elements.categoryInputs.forEach((input) =>
    input.addEventListener("change", () => {
        state.selectedCategories = elements.categoryInputs
            .filter((item) => item.checked)
            .map((item) => item.value);
        saveCategories();
        updateStartScreen();
    })
);
elements.answerModeInputs.forEach((input) =>
    input.addEventListener("change", () => {
        if (!input.checked) return;
        state.answerMode = input.value === "auto" ? "auto" : "submit";
        saveAnswerMode();
        elements.answerMessage.textContent = "";
        elements.answerMessage.classList.add("hidden");
        elements.answerMessage.classList.remove(
            "text-rose-700",
            "dark:text-rose-300"
        );
        updateAnswerMode();
    })
);
elements.showTimerInput.addEventListener("change", () => {
    showTimer = elements.showTimerInput.checked;
    saveTimerSetting();
    updateTimerDisplay();
});
elements.endlessInput.addEventListener("change", () => {
    endlessPractice = elements.endlessInput.checked;
    saveEndlessSetting();
});
elements.startButton.addEventListener("click", () => startGame());
elements.viewAnswersButton.addEventListener("click", openAnswers);
elements.answersBackButton.addEventListener("click", closeAnswers);
elements.answerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (state.revealed) moveNext();
    else if (state.answerMode === "submit") checkAnswer();
});
elements.guessInput.addEventListener("input", () => {
    if (
        state.screen === "playing" &&
        !state.revealed &&
        state.answerMode === "auto"
    )
        checkAnswer();
});
elements.skipButton.addEventListener("click", skipCurrent);
elements.continueButton.addEventListener("click", () => moveNext());
elements.replayButton.addEventListener("click", replaySkipped);
$("quit-button").addEventListener("click", clearGame);
$("play-again-button").addEventListener("click", () => startGame());
$("change-button").addEventListener("click", clearGame);

document.addEventListener("keydown", (event) => {
    if (state.screen === "answers") {
        if (event.key === "Escape") {
            event.preventDefault();
            closeAnswers();
        }
        return;
    }
    if (state.screen !== "playing") return;
    if (event.key === "Escape") {
        event.preventDefault();
        skipCurrent();
    } else if (event.key === "Enter" && state.revealed) {
        event.preventDefault();
        moveNext();
    }
});

document.addEventListener("visibilitychange", () => {
    if (state.screen === "answers") return;
    syncPlayTimer();
    if (document.hidden && state.screen === "playing") saveState();
});
window.addEventListener("pagehide", () => {
    if (state.screen === "answers") return;
    stopPlayTimer();
    saveState();
});
window.addEventListener("pageshow", () => {
    if (state.screen !== "answers") syncPlayTimer();
});

restoreAnswerMode();
restoreTimerSetting();
restoreEndlessSetting();
restoreCategories();
restoreGameMode();
restoreState();
render();
