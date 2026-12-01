
"use strict";

// ==========================================
// 1. ELEMENTS AND SAVED DATA
// ==========================================

const display = document.getElementById("display");
const previousDisplay = document.getElementById("previousDisplay");
const statusText = document.getElementById("status");
const historyList = document.getElementById("historyList");
const memoryIndicator = document.getElementById("memoryIndicator");

const buttons = document.querySelectorAll(".buttons button");
const themeToggle = document.getElementById("themeToggle");
const soundToggle = document.getElementById("soundToggle");

const STORAGE = {
    history: "elijahCalcHistory",
    theme: "elijahCalcTheme",
    memory: "elijahCalcMemory",
    sound: "elijahCalcSound",
    settings: "elijahCalcSettings"
};

function loadData(key, fallback) {
    try {
        const saved = localStorage.getItem(key);
        return saved === null ? fallback : JSON.parse(saved);
    } catch {
        return fallback;
    }
}

function saveData(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        showStatus("Unable to save browser data.");
    }
}

let expression = "";
let lastAnswer = 0;
let memory = loadData(STORAGE.memory, null);
let history = loadData(STORAGE.history, []);
let isDegree = true;
let soundEnabled = loadData(STORAGE.sound, false);
let justCalculated = false;

let settings = loadData(STORAGE.settings, {
    precision: "6",
    scientific: false,
    animations: true
});

// ==========================================
// 2. DISPLAY AND FORMATTING
// ==========================================

function formatNumber(number) {
    if (!Number.isFinite(number)) return "Error";

    if (settings.scientific &&
        number !== 0 &&
        (Math.abs(number) >= 1e12 || Math.abs(number) < 1e-8)) {
        return number.toExponential(6);
    }

    if (settings.precision === "full") {
        return String(Number(number.toPrecision(14)));
    }

    return String(Number(number.toFixed(Number(settings.precision))));
}

function updateDisplay() {
    display.value = expression || "0";
}

function showStatus(message) {
    statusText.textContent = message;
}

function updateMemoryIndicator() {
    memoryIndicator.textContent =
        memory === null ? "Memory: empty" : "Memory: stored";
}

function cleanExpression() {
    if (expression === "Error") expression = "";
}

function addValue(value) {
    if (justCalculated) {
        if (/^[0-9.(πe]$/.test(value)) {
            expression = "";
        }
        justCalculated = false;
    }

    cleanExpression();

    if (expression === "0" && /^[0-9]$/.test(value)) {
        expression = value;
    } else {
        expression += value;
    }

    updateDisplay();
    showStatus("Ready");
    playSound();
}

// ==========================================
// 3. MATHEMATICAL EXPRESSION PARSER
// ==========================================

function tokenize(input) {
    const tokens = [];
    let i = 0;

    while (i < input.length) {
        const rest = input.slice(i);

        if (/^\s+/.test(rest)) {
            i++;
            continue;
        }

        // Numbers, including scientific notation such as 1e3
        const number = rest.match(
            /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i
        );

        if (number) {
            tokens.push({
                type: "number",
                value: Number(number[0])
            });

            i += number[0].length;
            continue;
        }

        // Mathematical names and constants
        const name = rest.match(/^[a-zA-Z]+/);

        if (name) {
            const word = name[0].toLowerCase();

            if (word === "pi") {
                tokens.push({ type: "number", value: Math.PI });
            } else if (word === "e") {
                tokens.push({ type: "number", value: Math.E });
            } else if (word === "mod") {
                tokens.push({ type: "mod", value: "mod" });
            } else {
                tokens.push({ type: "name", value: word });
            }

            i += name[0].length;
            continue;
        }

        const char = input[i];

        if ("+-*/^%!()".includes(char)) {
            tokens.push({ type: char, value: char });
            i++;
            continue;
        }

        if (char === "π") {
            tokens.push({ type: "number", value: Math.PI });
            i++;
            continue;
        }

        throw new Error("Invalid character: " + char);
    }

    // Automatically insert multiplication:
    // 2(3+4), 2π, 2sin(30), etc.
    const expanded = [];

    function endsValue(token) {
        return token && (
            token.type === "number" ||
            token.type === ")" ||
            token.type === "!"
        );
    }

    function startsValue(token) {
        return token && (
            token.type === "number" ||
            token.type === "(" ||
            token.type === "name"
        );
    }

    for (const token of tokens) {
        const previous = expanded[expanded.length - 1];

        if (endsValue(previous) && startsValue(token)) {
            expanded.push({ type: "*", value: "*" });
        }

        expanded.push(token);
    }

    return expanded;
}

function factorial(number) {
    if (!Number.isInteger(number) || number < 0 || number > 170) {
        throw new Error("Factorial requires an integer from 0 to 170.");
    }

    let answer = 1;

    for (let i = 2; i <= number; i++) {
        answer *= i;
    }

    return answer;
}

function toRadians(number) {
    return isDegree ? number * Math.PI / 180 : number;
}

function fromRadians(number) {
    return isDegree ? number * 180 / Math.PI : number;
}

function applyFunction(name, value) {
    switch (name) {
        case "sin": return Math.sin(toRadians(value));
        case "cos": return Math.cos(toRadians(value));
        case "tan": return Math.tan(toRadians(value));
        case "asin": return fromRadians(Math.asin(value));
        case "acos": return fromRadians(Math.acos(value));
        case "atan": return fromRadians(Math.atan(value));
        case "sqrt": return Math.sqrt(value);
        case "cbrt": return Math.cbrt(value);
        case "log": return Math.log10(value);
        case "ln": return Math.log(value);
        case "abs": return Math.abs(value);
        case "floor": return Math.floor(value);
        case "ceil": return Math.ceil(value);
        default: throw new Error("Unknown function: " + name);
    }
}

function parseExpression(tokens) {
    let position = 0;

    function peek() {
        return tokens[position];
    }

    function take(type) {
        if (peek() && peek().type === type) {
            return tokens[position++];
        }
        return null;
    }

    function primary() {
        if (take("+")) return unary();
        if (take("-")) return -unary();

        if (take("(")) {
            const value = addition();

            if (!take(")")) {
                throw new Error("Missing closing bracket.");
            }

            return value;
        }

        if (peek()?.type === "number") {
            return tokens[position++].value;
        }

        if (peek()?.type === "name") {
            const name = tokens[position++].value;

            if (!take("(")) {
                throw new Error("Function needs brackets.");
            }

            const value = addition();

            if (!take(")")) {
                throw new Error("Missing function bracket.");
            }

            return applyFunction(name, value);
        }

        throw new Error("Incomplete expression.");
    }

    function postfix() {
        let value = primary();

        while (true) {
            if (take("!")) {
                value = factorial(value);
            } else if (take("%")) {
                value /= 100;
            } else {
                break;
            }
        }

        return value;
    }

    function power() {
        let value = postfix();

        if (take("^")) {
            value = Math.pow(value, unary());
        }

        return value;
    }

    function unary() {
        return power();
    }

    function multiplication() {
        let value = unary();

        while (true) {
            if (take("*")) {
                value *= unary();
            } else if (take("/")) {
                value /= unary();
            } else if (take("mod")) {
                value %= unary();
            } else {
                break;
            }
        }

        return value;
    }

    function addition() {
        let value = multiplication();

        while (true) {
            if (take("+")) {
                value += multiplication();
            } else if (take("-")) {
                value -= multiplication();
            } else {
                break;
            }
        }

        return value;
    }

    const result = addition();

    if (position !== tokens.length) {
        throw new Error("Check your expression.");
    }

    if (!Number.isFinite(result)) {
        throw new Error("Math error: result is undefined.");
    }

    return result;
}

function evaluate(input) {
    if (!input.trim()) {
        throw new Error("Enter a calculation first.");
    }

    const tokens = tokenize(input);

    if (!tokens.length) {
        throw new Error("Empty calculation.");
    }

    return parseExpression(tokens);
}

// ==========================================
// 4. CALCULATION HISTORY
// ==========================================

function renderHistory() {
    historyList.innerHTML = "";

    if (!history.length) {
        const item = document.createElement("li");
        item.textContent = "No calculations yet.";
        historyList.appendChild(item);
        return;
    }

    history.forEach(entry => {
        const item = document.createElement("li");
        const details = document.createElement("div");
        const result = document.createElement("strong");
        const date = document.createElement("small");

        details.textContent = entry.expression;
        result.textContent = "= " + entry.result;
        date.textContent = entry.date;

        item.appendChild(details);
        item.appendChild(result);
        item.appendChild(date);

        item.title = "Click to load this answer";

        item.addEventListener("click", () => {
            expression = String(entry.result);
            lastAnswer = Number(entry.result);
            justCalculated = true;
            updateDisplay();
            showStatus("History answer loaded.");
            switchTab("calculator");
        });

        historyList.appendChild(item);
    });
}

function addHistory(original, result) {
    history.unshift({
        expression: original,
        result: formatNumber(result),
        date: new Date().toLocaleString()
    });

    history = history.slice(0, 200);
    saveData(STORAGE.history, history);
    renderHistory();
}

function calculate() {
    try {
        const original = expression;
        const result = evaluate(expression);

        lastAnswer = result;
        previousDisplay.textContent = original + " =";
        expression = formatNumber(result);
        justCalculated = true;

        updateDisplay();
        addHistory(original, result);
        showStatus("Calculation successful.");
        playSound();

    } catch (error) {
        showStatus(error.message);
        display.value = "Error";
        expression = "Error";
        justCalculated = false;
    }
}

// ==========================================
// 5. SCIENTIFIC OPERATIONS
// ==========================================

function applyUnary(action) {
    try {
        const value = evaluate(expression);
        let result;

        switch (action) {
            case "sqrt": result = Math.sqrt(value); break;
            case "cbrt": result = Math.cbrt(value); break;
            case "square": result = value ** 2; break;
            case "cube": result = value ** 3; break;
            case "reciprocal": result = 1 / value; break;
            case "abs": result = Math.abs(value); break;
            case "factorial": result = factorial(value); break;
            case "percent": result = value / 100; break;
            case "sign": result = -value; break;
            case "random": result = Math.random(); break;
            default: throw new Error("Unknown operation.");
        }

        if (!Number.isFinite(result)) {
            throw new Error("Invalid result.");
        }

        previousDisplay.textContent = action + "(" + value + ")";
        expression = formatNumber(result);
        lastAnswer = result;
        justCalculated = true;

        updateDisplay();
        addHistory(previousDisplay.textContent, result);
        showStatus("Operation successful.");
        playSound();

    } catch (error) {
        showStatus(error.message);
        display.value = "Error";
        expression = "Error";
    }
}

function addFunction(name) {
    if (justCalculated) justCalculated = false;
    cleanExpression();

    expression += name + "(";
    updateDisplay();
}

function insertPower() {
    if (!expression || expression === "Error") return;

    expression += "^";
    justCalculated = false;
    updateDisplay();
}

function toggleSign() {
    if (!expression) return;

    expression = "-(" + expression + ")";
    justCalculated = false;
    updateDisplay();
}

function insertScientificNotation() {
    if (!expression || expression === "Error") return;

    expression += "e";
    justCalculated = false;
    updateDisplay();
}

// ==========================================
// 6. MEMORY FUNCTIONS
// ==========================================

function memoryAction(action) {
    try {
        switch (action) {
            case "mc":
                memory = null;
                showStatus("Memory cleared.");
                break;

            case "mr":
                if (memory === null) {
                    showStatus("Memory is empty.");
                    return;
                }

                expression = String(memory);
                justCalculated = false;
                updateDisplay();
                showStatus("Memory recalled.");
                break;

            case "ms":
                memory = evaluate(expression);
                showStatus("Value stored in memory.");
                break;

            case "mplus":
                memory = (memory ?? 0) + evaluate(expression);
                showStatus("Value added to memory.");
                break;

            case "mminus":
                memory = (memory ?? 0) - evaluate(expression);
                showStatus("Value subtracted from memory.");
                break;
        }

        saveData(STORAGE.memory, memory);
        updateMemoryIndicator();
        playSound();

    } catch (error) {
        showStatus(error.message);
    }
}

// ==========================================
// 7. BUTTON ACTIONS
// ==========================================

const functionNames = [
    "sin", "cos", "tan", "asin", "acos", "atan",
    "log", "ln", "sqrt", "cbrt", "abs"
];

buttons.forEach(button => {
    button.addEventListener("click", () => {
        const value = button.dataset.value;
        const action = button.dataset.action;

        if (value !== undefined) {
            addValue(value);
            return;
        }

        if (functionNames.includes(action)) {
            addFunction(action);
            return;
        }

        if (["mc", "mr", "ms", "mplus", "mminus"].includes(action)) {
            memoryAction(action);
            return;
        }

        switch (action) {
            case "clear":
                expression = "";
                previousDisplay.textContent = "";
                justCalculated = false;
                updateDisplay();
                showStatus("Cleared.");
                break;

            case "delete":
                deleteLast();
                break;

            case "calculate":
                calculate();
                break;

            case "power":
                insertPower();
                break;

            case "fraction":
                showFractionFromExpression();
                break;

            case "sci":
                insertScientificNotation();
                break;

            case "ans":
                addValue(String(lastAnswer));
                break;

            case "mod":
                addValue(" mod ");
                break;

            case "random":
            case "square":
            case "cube":
            case "reciprocal":
            case "percent":
            case "factorial":
            case "sign":
                applyUnary(action);
                break;
        }

        playSound();
    });
});

// ==========================================
// 8. ANGLE MODE
// ==========================================

const degreeBtn = document.getElementById("degreeBtn");
const radianBtn = document.getElementById("radianBtn");

degreeBtn.addEventListener("click", () => {
    isDegree = true;
    degreeBtn.classList.add("selected");
    radianBtn.classList.remove("selected");
    showStatus("Degree mode.");
});

radianBtn.addEventListener("click", () => {
    isDegree = false;
    radianBtn.classList.add("selected");
    degreeBtn.classList.remove("selected");
    showStatus("Radian mode.");
});

// ==========================================
// 9. DARK AND LIGHT THEME
// ==========================================

function applyTheme(theme) {
    document.body.classList.toggle("dark", theme === "dark");
    themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
}

applyTheme(loadData(STORAGE.theme, "light"));

themeToggle.addEventListener("click", () => {
    const theme = document.body.classList.contains("dark")
        ? "light"
        : "dark";

    applyTheme(theme);
    saveData(STORAGE.theme, theme);
});

// ==========================================
// 10. SOUND EFFECTS
// ==========================================

function playSound() {
    if (!soundEnabled) return;

    try {
        const AudioContextClass =
            window.AudioContext || window.webkitAudioContext;

        if (!AudioContextClass) return;

        const audio = new AudioContextClass();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();

        oscillator.connect(gain);
        gain.connect(audio.destination);

        oscillator.frequency.value = 550;
        gain.gain.value = 0.035;

        oscillator.start();
        oscillator.stop(audio.currentTime + 0.045);
        oscillator.onended = () => audio.close();

    } catch {
        // Sound is optional.
    }
}

function updateSoundButton() {
    soundToggle.textContent = soundEnabled ? "🔊" : "🔇";
}

soundToggle.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    saveData(STORAGE.sound, soundEnabled);
    updateSoundButton();

    showStatus(soundEnabled ? "Sound enabled." : "Sound disabled.");
});

updateSoundButton();

// ==========================================
// 11. KEYBOARD SUPPORT
// ==========================================

document.addEventListener("keydown", event => {
    if (event.target.matches("input, select") &&
        event.target.id !== "display") {
        return;
    }

    const key = event.key;

    if (/^[0-9.]$/.test(key)) {
        addValue(key);
    } else if (["+", "-", "*", "/", "(", ")", "^"].includes(key)) {
        addValue(key);
    } else if (key === "Enter" || key === "=") {
        event.preventDefault();
        calculate();
    } else if (key === "Backspace") {
        deleteLast();
    } else if (key === "Escape") {
        expression = "";
        updateDisplay();
        showStatus("Cleared.");
    } else if (key === "!") {
        addValue("!");
    } else if (key === "%") {
        addValue("%");
    } else if (key.toLowerCase() === "s" && event.altKey) {
        event.preventDefault();
        addFunction("sin");
    } else if (key.toLowerCase() === "c" && event.altKey) {
        event.preventDefault();
        addFunction("cos");
    } else if (key.toLowerCase() === "t" && event.altKey) {
        event.preventDefault();
        addFunction("tan");
    } else if (key.toLowerCase() === "l" && event.altKey) {
        event.preventDefault();
        addFunction("log");
    } else if (key.toLowerCase() === "n" && event.altKey) {
        event.preventDefault();
        addFunction("ln");
    }
});

function deleteLast() {
    expression = expression.slice(0, -1);
    justCalculated = false;
    updateDisplay();
}

// ==========================================
// 12. TABS
// ==========================================

function switchTab(tabName) {
    document.querySelectorAll(".panel").forEach(panel => {
        panel.classList.toggle("active", panel.id === tabName);
    });

    document.querySelectorAll(".tab").forEach(tab => {
        tab.classList.toggle("active", tab.dataset.tab === tabName);
    });
}

document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
        switchTab(tab.dataset.tab);
    });
});

// ==========================================
// 13. UNIT CONVERTER
// ==========================================

const conversionType = document.getElementById("conversionType");
const fromUnit = document.getElementById("fromUnit");
const toUnit = document.getElementById("toUnit");

const units = {
    length: {
        m: 1,
        km: 1000,
        cm: 0.01,
        mm: 0.001,
        mile: 1609.344,
        foot: 0.3048,
        inch: 0.0254
    },

    mass: {
        kg: 1,
        g: 0.001,
        mg: 0.000001,
        tonne: 1000,
        pound: 0.45359237,
        ounce: 0.028349523125
    },

    temperature: {
        C: 1,
        F: 1,
        K: 1
    }
};

function populateUnits() {
    const options = Object.keys(units[conversionType.value]);

    fromUnit.innerHTML = "";
    toUnit.innerHTML = "";

    options.forEach(unit => {
        fromUnit.add(new Option(unit, unit));
        toUnit.add(new Option(unit, unit));
    });

    if (options.length > 1) {
        toUnit.selectedIndex = 1;
    }
}

conversionType.addEventListener("change", populateUnits);

function convertTemperature(value, from, to) {
    let celsius;

    if (from === "C") celsius = value;
    if (from === "F") celsius = (value - 32) * 5 / 9;
    if (from === "K") celsius = value - 273.15;

    if (to === "C") return celsius;
    if (to === "F") return celsius * 9 / 5 + 32;
    if (to === "K") return celsius + 273.15;
}

document.getElementById("convertButton").addEventListener("click", () => {
    const value = Number(
        document.getElementById("conversionValue").value
    );

    const type = conversionType.value;
    const from = fromUnit.value;
    const to = toUnit.value;

    if (!Number.isFinite(value)) {
        document.getElementById("conversionResult").textContent =
            "Enter a valid number.";
        return;
    }

    const result = type === "temperature"
        ? convertTemperature(value, from, to)
        : value * units[type][from] / units[type][to];

    document.getElementById("conversionResult").textContent =
        `${value} ${from} = ${formatNumber(result)} ${to}`;
});

populateUnits();

// ==========================================
// 14. RANDOM NUMBER GENERATOR
// ==========================================

document.getElementById("generateRandom").addEventListener("click", () => {
    const min = Number(document.getElementById("randomMin").value);
    const max = Number(document.getElementById("randomMax").value);

    if (!Number.isSafeInteger(min) ||
        !Number.isSafeInteger(max) ||
        min > max) {
        document.getElementById("randomResult").textContent =
            "Enter valid whole numbers. Minimum must not exceed maximum.";
        return;
    }

    const result = Math.floor(Math.random() * (max - min + 1)) + min;

    document.getElementById("randomResult").textContent =
        "Generated number: " + result;
});

// ==========================================
// 15. FRACTION CONVERTER
// ==========================================

function decimalToFraction(decimal) {
    if (!Number.isFinite(decimal)) {
        throw new Error("Invalid number.");
    }

    const sign = decimal < 0 ? -1 : 1;
    decimal = Math.abs(decimal);

    let bestNumerator = 0;
    let bestDenominator = 1;
    let bestError = Infinity;

    for (let denominator = 1; denominator <= 100000; denominator++) {
        const numerator = Math.round(decimal * denominator);
        const error = Math.abs(decimal - numerator / denominator);

        if (error < bestError) {
            bestError = error;
            bestNumerator = numerator;
            bestDenominator = denominator;
        }

        if (error < 1e-10) break;
    }

    function gcd(a, b) {
        return b ? gcd(b, a % b) : a;
    }

    const divisor = gcd(bestNumerator, bestDenominator);

    return {
        numerator: sign * bestNumerator / divisor,
        denominator: bestDenominator / divisor
    };
}

document.getElementById("fractionConvert").addEventListener("click", () => {
    const value = Number(
        document.getElementById("fractionInput").value
    );

    if (!Number.isFinite(value)) {
        document.getElementById("fractionResult").textContent =
            "Enter a valid decimal.";
        return;
    }

    const fraction = decimalToFraction(value);

    document.getElementById("fractionResult").textContent =
        `${fraction.numerator}/${fraction.denominator}`;
});

function showFractionFromExpression() {
    try {
        const value = evaluate(expression);
        const fraction = decimalToFraction(value);

        const answer =
            `${fraction.numerator}/${fraction.denominator}`;

        previousDisplay.textContent = "Fraction form:";
        expression = answer;

        updateDisplay();
        showStatus("Fraction conversion complete.");

    } catch (error) {
        showStatus(error.message);
    }
}

// ==========================================
// 16. SETTINGS AND ROUNDING
// ==========================================

const precision = document.getElementById("precision");
const scientificNotation = document.getElementById("scientificNotation");
const animations = document.getElementById("animations");

function loadSettings() {
    precision.value = settings.precision;
    scientificNotation.checked = settings.scientific;
    animations.checked = settings.animations;

    document.body.classList.toggle(
        "no-animations",
        !settings.animations
    );
}

document.getElementById("saveSettings").addEventListener("click", () => {
    settings = {
        precision: precision.value,
        scientific: scientificNotation.checked,
        animations: animations.checked
    };

    saveData(STORAGE.settings, settings);
    loadSettings();

    document.getElementById("settingsMessage").textContent =
        "Settings saved successfully.";
});

loadSettings();

// ==========================================
// 17. CLEAR SAVED DATA
// ==========================================

document.getElementById("clearHistory").addEventListener("click", () => {
    history = [];
    saveData(STORAGE.history, history);
    renderHistory();
    showStatus("History cleared.");
});

document.getElementById("clearData").addEventListener("click", () => {
    const confirmed = confirm(
        "This will clear saved history, memory, theme, sound and settings. Continue?"
    );

    if (!confirmed) return;

    Object.values(STORAGE).forEach(key => {
        localStorage.removeItem(key);
    });

    history = [];
    memory = null;
    soundEnabled = false;

    settings = {
        precision: "6",
        scientific: false,
        animations: true
    };

    applyTheme("light");
    updateSoundButton();
    updateMemoryIndicator();
    renderHistory();
    loadSettings();

    document.getElementById("settingsMessage").textContent =
        "All saved calculator data has been cleared.";
});

// ==========================================
// 18. INITIALIZE
// ==========================================

renderHistory();
updateMemoryIndicator();
updateDisplay();
showStatus("Ready to calculate.");
