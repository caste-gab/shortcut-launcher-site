/* Languages, the shortcut that opens the quick search, and the demo capsules.
   Nothing is sent anywhere: the only thing kept is the chosen language, in this browser. */
const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const ENGINES = ["Google", "DuckDuckGo", "Bing", "Ecosia", "Brave Search", "Qwant"];
const KEYS = ["⌘ ⌥ M", "⌘ ⇧ D", "⌘ ⌥ ⌃ P", "⌘ ⌥ F", "⌘ F5", "⌘ ⌥ ⌃ T"];
const ICONS = ["window", "link", "folder", "search", "convert", "terminal"];
const FORMATS = [["BMP", "GIF", "HEIC", "JPEG", "TIFF"], ["HTML", "TXT"], ["PDF"]];
/** The sizes offered for the sample image, by their longest side in pixels. */
const SIZES = [1280, 640, 320];
const SITES = { yt: "YouTube", wiki: "Wikipedia", maps: "Google Maps" };

let demo = TEXTS.en.demo;
let engine = ENGINES[0];

function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

const fill = (text, ...values) =>
  values.reduce((result, value, index) => result.replace(result.includes(`%${index + 1}`) ? `%${index + 1}` : "%@", () => value), text);

/** Lowercase without accents, so "musica" finds "Música". */
const plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

let toastTimer;
function say(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 4200);
}

/* A field with a list below it: type to filter, ↑ and ↓ to move, Return to open. */

function searchList(input, list, items, open) {
  let current = [];
  let selected = 0;

  function select(index) {
    selected = index;
    [...list.children].forEach((row, i) => row.setAttribute("aria-selected", String(i === index)));
    if (current.length) input.setAttribute("aria-activedescendant", `${list.id}-${index}`);
    else input.removeAttribute("aria-activedescendant");
  }

  function show() {
    current = items(input.value.trim());
    list.replaceChildren(...current.map((item, index) => {
      const row = element("li", { id: `${list.id}-${index}` }, item.mark, element("span", { textContent: item.name }), item.end);
      row.setAttribute("role", "option");
      row.addEventListener("pointermove", () => { if (selected !== index) select(index); });
      row.addEventListener("click", (event) => open(item, event.metaKey));
      return row;
    }));
    const nothing = list.id === "quick-list" ? demo.none : readNote(input.value.trim()) === "" ? demo.writeNote : input.value.trim().length > 1 && demo.noFiles;
    if (!current.length && nothing) list.append(element("li", { className: "none", textContent: nothing }));
    select(0);
  }

  input.addEventListener("input", show);
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || !current.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      select((selected + (event.key === "ArrowDown" ? 1 : -1) + current.length) % current.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      open(current[selected], event.metaKey);
    }
  });
  return show;
}

/* Quick search */

const quick = $("quick");
const quickInput = $("quick-input");
const keys = [...$("keys").children];
let pointer = null;
let introduction = [];

const chip = (name) => element("span", { className: "chip" }, icon(name));

const showQuick = searchList(quickInput, $("quick-list"), (query) =>
  demo.rows
    .map((name, index) => ({ name, index, mark: chip(ICONS[index]), end: element("kbd", { textContent: KEYS[index] }) }))
    .filter(({ name }) => plain(name).includes(plain(query))),
(item) => {
  const section = { 3: "search", 4: "convert", 5: "terminal" }[item.index];
  if (section || quick.classList.contains("at-pointer")) closeQuick();
  if (!section) return say(fill(demo.opens, item.name));
  $(section).scrollIntoView();
  if (section !== "convert") $(section === "search" ? "finder-input" : "shell-input").focus({ preventScroll: true });
});

function press(count) {
  keys.forEach((key, index) => key.classList.toggle("down", index < count));
}

function openQuick(place, takesFocus = true) {
  introduction.forEach(clearTimeout);
  introduction = [];
  quickInput.value = "";
  showQuick();
  const isFloating = Boolean(place);
  if (isFloating !== quick.classList.contains("at-pointer")) {
    // The capsule must start from its new place, not travel to it.
    quick.style.transition = "none";
    quick.classList.add("closed");
    quick.classList.toggle("at-pointer", isFloating);
  }
  if (place) {
    const limit = (value, size, room) => Math.max(16, Math.min(value, room - size - 16));
    quick.style.left = `${limit(place.x - quick.offsetWidth / 2, quick.offsetWidth, innerWidth)}px`;
    quick.style.top = `${limit(place.y + 14, quick.offsetHeight, innerHeight)}px`;
  } else {
    quick.style.left = quick.style.top = "";
  }
  void quick.offsetWidth;
  quick.style.transition = "";
  quick.classList.remove("closed");
  if (takesFocus) quickInput.focus({ preventScroll: true });
}

function closeQuick() {
  const hadFocus = quick.contains(document.activeElement);
  quick.classList.add("closed");
  if (hadFocus) $("keys").focus({ preventScroll: true });
}

$("keys").addEventListener("click", (event) => {
  // A tap would also bring up the phone's keyboard, over the capsule.
  openQuick(null, event.pointerType !== "touch");
});

document.addEventListener("pointermove", (event) => {
  if (event.pointerType === "mouse") pointer = { x: event.clientX, y: event.clientY };
}, { passive: true });

document.addEventListener("pointerdown", (event) => {
  if (quick.classList.contains("at-pointer") && !quick.contains(event.target)) closeQuick();
});

document.addEventListener("keydown", (event) => {
  const command = event.metaKey || event.ctrlKey;
  if (command) {
    keys[0].classList.add("down");
    keys[1].classList.toggle("down", event.shiftKey);
  }
  if (command && event.shiftKey && event.code === "Space") {
    event.preventDefault();
    press(3);
    openQuick(pointer);
  } else if (event.key === "Escape" && !quick.classList.contains("closed") && (quick.contains(document.activeElement) || quick.classList.contains("at-pointer"))) {
    closeQuick();
  }
});
document.addEventListener("keyup", (event) => {
  const command = event.metaKey || event.ctrlKey;
  keys[2].classList.remove("down");
  keys[1].classList.toggle("down", command && event.shiftKey);
  keys[0].classList.toggle("down", command);
});
addEventListener("blur", () => press(0));

/* Conversion ring */

let sample = 0;
let choosesSize = false;

function fileIcon(format) {
  const holder = document.createElement("div");
  holder.innerHTML = `<svg viewBox="0 0 60 74" aria-hidden="true"><path fill="#f4f4f5" d="M6 0h34l20 20v48a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6Z"/><path fill="#cfd0d4" d="M40 0v14a6 6 0 0 0 6 6h14Z"/><text x="30" y="52" text-anchor="middle" fill="#55565c" font-size="15" font-weight="700" font-family="-apple-system, system-ui, sans-serif">${format}</text></svg>`;
  return holder.firstChild;
}

/** A dark tile with a symbol, for the choices that are not a format. */
function toolIcon(lines, size = 1) {
  const holder = document.createElement("div");
  holder.innerHTML = `<svg viewBox="0 0 60 74" aria-hidden="true"><rect y="7" width="60" height="60" rx="15" fill="#2c2c2f"/><g transform="translate(30 37) scale(${size})" fill="none" stroke="#fff" stroke-width="${3 / size}">${lines}</g></svg>`;
  return holder.firstChild;
}
const PICTURE = '<rect x="-17" y="-13" width="34" height="26" rx="5"/><path d="m-16 8 9-9 7 7 6-5 10 8"/>';

/** What the ring offers for the sample: its formats and, for the image, the same tools as the app. */
function choices() {
  const saved = (suffix, type) => demo.files[sample].replace(/\.\w+$/, `${suffix}.${type}`);
  if (choosesSize) {
    return [
      ...SIZES.map((side, index) => ({ name: `${side} px`, icon: toolIcon(PICTURE, 1.1 - index * 0.25), saves: saved(`-${side}px`, "png") })),
      { name: demo.back, icon: toolIcon('<path d="M5-11-6 0 5 11"/>'), opens: false },
    ];
  }
  const formats = FORMATS[sample].map((name) => ({ name, icon: fileIcon(name), saves: saved("-converted", name.toLowerCase()) }));
  return sample ? formats : [
    ...formats,
    { name: demo.resize, icon: toolIcon('<path d="M-15-15-4-4M-4-13v9h-9M15 15 4 4M4 13V4h9"/>'), opens: true },
    { name: "PDF", icon: fileIcon("PDF"), saves: saved("-converted", "pdf") },
  ];
}

function showDisc() {
  const items = choices();
  $("disc-file").textContent = demo.files[sample];
  $("disc-status").textContent = choosesSize ? demo.chooseSize : demo.choose;
  $("disc").querySelectorAll(".format").forEach((node) => node.remove());
  items.forEach((item, index) => {
    const button = element("button", { type: "button", className: "format" }, item.icon, element("span", { textContent: item.name }));
    button.style.setProperty("--turn", `${(index * 360) / items.length}deg`);
    button.setAttribute("aria-label", item.name);
    if (item.saves) button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      if (!item.saves) {
        choosesSize = item.opens;
        showDisc();
        $("disc").querySelector(".format").focus({ preventScroll: true });
        return;
      }
      $("disc").querySelectorAll("[aria-pressed]").forEach((node) => node.setAttribute("aria-pressed", String(node === button)));
      $("disc-status").textContent = fill(demo.saved, item.saves);
    });
    $("disc").append(button);
  });
  $("samples").replaceChildren(...demo.files.map((name, index) => {
    const button = element("button", { type: "button", textContent: name });
    button.setAttribute("aria-pressed", String(index === sample));
    button.addEventListener("click", () => {
      sample = index;
      choosesSize = false;
      showDisc();
      $("samples").children[index].focus({ preventScroll: true });
    });
    return button;
  }));
}

/* Terminal: a few commands over made-up files */

let folder = [];
let recent = [];
let recentIndex = 0;

const entryAt = (path) => path.reduce((place, name) => (place && typeof place === "object" ? place[name] : undefined), demo.home);

function resolve(path = "~") {
  const steps = path.startsWith("~") ? [] : [...folder];
  for (const step of path.replace(/^~\/?/, "").split("/")) {
    if (step === "..") steps.pop();
    else if (step && step !== ".") {
      const names = Object.keys(entryAt(steps) ?? {});
      steps.push(names.find((name) => plain(name) === plain(step)) ?? step);
    }
  }
  return steps;
}

function run(line) {
  const [name, ...rest] = line.match(/"[^"]*"|\S+/g).map((word) => word.replace(/^"|"$/g, ""));
  const argument = rest.find((word) => !word.startsWith("-"));
  const target = resolve(name === "cd" ? argument : argument ?? ".");
  const found = entryAt(target);
  const missing = `${name}: ${argument}: No such file or directory`;
  switch (name) {
    case "ls":
      if (found === undefined) return [missing, 1];
      return [typeof found === "string" ? argument : Object.keys(found).join("\n"), 0];
    case "cd":
      if (found === undefined) return [`cd: no such file or directory: ${argument}`, 1];
      if (typeof found === "string") return [`cd: not a directory: ${argument}`, 1];
      folder = target;
      return ["", 0];
    case "cat":
      if (!argument) return ["", 0];
      if (found === undefined) return [missing, 1];
      return typeof found === "string" ? [found, 0] : [`cat: ${argument}: Is a directory`, 1];
    case "pwd": return [["~", ...folder].join("/"), 0];
    case "echo": return [rest.join(" "), 0];
    case "date": return [new Date().toString(), 0];
    default: return [`zsh: command not found: ${name}`, 127];
  }
}

function enter(line) {
  const place = folder.at(-1);
  const prompt = element("p", {});
  if (place) prompt.append(element("i", { textContent: `${place} ` }));
  prompt.append(element("b", { textContent: "› " }), line);
  const [text, code] = run(line);
  $("output").append(prompt);
  if (text) $("output").append(element("pre", { textContent: text }));
  if (code) $("output").append(element("pre", { className: "dim", textContent: fill(demo.ended, String(code)) }));
  else if (!text) $("output").append(element("pre", { className: "dim", textContent: demo.noOutput }));
  $("output").scrollTop = $("output").scrollHeight;
}

function showPlace() {
  $("shell-input").placeholder = folder.length ? fill(demo.commandIn, folder.at(-1)) : demo.command;
}

function startShell() {
  folder = [];
  $("output").replaceChildren();
  demo.session.forEach(enter);
  showPlace();
}

$("shell").addEventListener("submit", (event) => {
  event.preventDefault();
  const line = $("shell-input").value.trim();
  $("shell-input").value = "";
  if (!line) return;
  recent.push(line);
  recentIndex = recent.length;
  if (line === "clear") $("output").replaceChildren();
  else enter(line);
  showPlace();
});
$("shell-input").addEventListener("keydown", (event) => {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  event.preventDefault();
  recentIndex = Math.max(0, Math.min(recent.length, recentIndex + (event.key === "ArrowUp" ? -1 : 1)));
  event.target.value = recent[recentIndex] ?? "";
});

/* Magic search */

/** A small version of the calculator of the app. Undefined when the text is not a calculation. */
function calculate(text) {
  const tokens = plain(text).replace(/(\d),(\d)/g, "$1.$2").replace(/\bradice( quadrata)?( di)?\b|\braiz( cuadrada)?( de)?\b|\bsqrt\b/g, "√")
    .replace(/%\s*(of|di|de)\b/g, "%*").match(/\d+(\.\d+)?|sin|cos|tan|pi|π|[-+*/^()√%×÷:!]|\S/g) ?? [];
  let index = 0, operations = 0;
  const take = (...marks) => (marks.includes(tokens[index]) ? tokens[index++] : undefined);
  const fail = () => { throw new Error("not a calculation"); };
  const sum = () => {
    let total = product();
    for (let sign; (sign = take("+", "-")); operations++) {
      const start = index, next = product();
      const amount = index - start === 2 && tokens[index - 1] === "%" ? total * next : next;
      total += sign === "+" ? amount : -amount;
    }
    return total;
  };
  const product = () => {
    let value = signed();
    for (;;) {
      if (take("*", "×")) value *= signed();
      else if (take("/", "÷", ":")) value /= signed();
      else if (["(", "√", "sin", "cos", "tan", "pi", "π"].includes(tokens[index])) value *= power();
      else return value;
      operations++;
    }
  };
  const signed = () => (take("-") ? -signed() : power());
  const power = () => {
    const base = completed();
    if (!take("^")) return base;
    operations++;
    return base ** signed();
  };
  const completed = () => {
    let value = single();
    for (let mark; (mark = take("%", "!")); operations++) {
      if (mark === "%") value /= 100;
      else if (Number.isInteger(value) && value >= 0 && value <= 170) value = Array.from({ length: value }, (_, i) => i + 1).reduce((a, b) => a * b, 1);
      else fail();
    }
    return value;
  };
  const single = () => {
    if (take("(")) {
      const value = sum();
      return take(")") ? value : fail();
    }
    if (take("pi", "π")) return Math.PI;
    const name = take("√", "sin", "cos", "tan");
    if (name) {
      operations++;
      const start = index, value = signed();
      if (name === "√") return Math.sqrt(value);
      const isInRadians = tokens.slice(start, index).some((token) => token === "pi" || token === "π");
      return Number(Math[name](isInRadians ? value : (value * Math.PI) / 180).toFixed(12));
    }
    return /^\d/.test(tokens[index] ?? "") ? Number(tokens[index++]) : fail();
  };
  try {
    const value = sum();
    return index === tokens.length && operations && Number.isFinite(value) ? value : undefined;
  } catch { return undefined; }
}

const written = (value) => value.toLocaleString(document.documentElement.lang, { maximumSignificantDigits: 12 });

/** Some of the units of the app, with their value in the base unit of each kind. */
const UNITS = [
  { cm: [0.01, "cm", "centimetri", "centimetros", "centimeters"], m: [1, "m", "metri", "metros", "meters"], km: [1000, "km", "chilometri", "kilometros", "kilometers"],
    in: [0.0254, "in", "pollici", "pulgadas", "inches"], ft: [0.3048, "ft", "piedi", "pies", "feet"], mi: [1609.344, "mi", "miglia", "millas", "miles"] },
  { g: [0.001, "g", "grammi", "gramos", "grams"], kg: [1, "kg", "chili", "kilos"], oz: [0.028349523125, "oz", "once", "onzas", "ounces"], lb: [0.45359237, "lb", "lbs", "libbre", "libras", "pounds"] },
  { ml: [0.001, "ml"], l: [1, "l", "litri", "litros", "liters", "litres"], cup: [0.2365882365, "cup", "cups", "tazze", "tazas"], gal: [3.785411784, "gal", "galloni", "galones", "gallons"] },
  { "km/h": [1 / 3.6, "km/h", "kmh"], mph: [0.44704, "mph"], "m/s": [1, "m/s"] },
  { "°C": [1, "c", "°c", "celsius"], "°F": [5 / 9, "f", "°f", "fahrenheit"] },
];

/** "10 km to miles" becomes "6.2137 mi". Undefined when the text is not a conversion. */
function convertUnits(text) {
  const [, amount, from, to] = plain(text).match(/^(-?\d+(?:[.,]\d+)?)\s*(\S+)\s+(?:in|a|to|en|as)\s+(\S+)$/) ?? [];
  if (!amount) return undefined;
  for (const kind of UNITS) {
    const find = (name) => Object.entries(kind).find(([, [, ...names]]) => names.includes(name));
    const source = find(from), target = find(to);
    if (!source || !target) continue;
    const zero = (symbol) => (symbol === "°F" ? 32 : 0);
    const value = ((Number(amount.replace(",", ".")) - zero(source[0])) * source[1][0]) / target[1][0] + zero(target[0]);
    return `${value.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 4 })} ${target[0]}`;
  }
  return undefined;
}

/** Timers that really count, as in the app, until the page closes. */
let timers = [];
const secondsLeft = (timer) => Math.max(0, Math.ceil((timer.end - Date.now()) / 1000));
const two = (value) => String(value).padStart(2, "0");
const clock = (seconds) => (seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}` : Math.floor(seconds / 60)) + `:${two(seconds % 60)}`;
const lasting = (seconds) => [[Math.floor(seconds / 3600), "h"], [Math.floor(seconds / 60) % 60, "min"], [seconds % 60, "s"]]
  .filter(([amount]) => amount).map((part) => part.join(" ")).join(" ");

/** "timer 10 min pasta" becomes 600 seconds and a name. Undefined when the text is not about timers. */
function readTimer(text) {
  const [, rest] = text.match(/^(?:timer|temporizador)(?:\s+(.*))?$/i) ?? [undefined, null];
  if (rest === null) return undefined;
  let name = rest ?? "", seconds = 0;
  const take = (pattern, value) => {
    const found = name.match(pattern);
    if (found) { seconds += value(found); name = name.replace(pattern, " "); }
    return Boolean(found);
  };
  const number = (digits) => Number(digits.replace(",", "."));
  if (!take(/(?<!\S)(\d{1,3}):([0-5]\d)(?!\S)/, ([, minutes, rest]) => minutes * 60 + Number(rest))) {
    const joined = take(/(?<!\S)(\d+)h(\d{1,2})(?!\S)/i, ([, hours, minutes]) => hours * 3600 + minutes * 60);
    const hours = take(/(?<!\S)(\d+(?:[.,]\d+)?)\s*(?:h|or[ae]|horas?|hours?)(?![a-z])/i, ([, hours]) => number(hours) * 3600);
    const minutes = take(/(?<!\S)(\d+(?:[.,]\d+)?)\s*(?:m|mins?|minut[oie]s?|minutos)(?![a-z])/i, ([, minutes]) => number(minutes) * 60);
    const rest = take(/(?<!\S)(\d+)\s*(?:s|secs?|second[ois]|seconds|segundos?)(?![a-z])/i, ([, seconds]) => Number(seconds));
    if (!joined && !hours && !minutes && !rest) take(/(?<!\S)(\d+(?:[.,]\d+)?)(?!\S)/, ([, minutes]) => number(minutes) * 60);
  }
  seconds = Math.round(seconds);
  return { seconds: seconds <= 360000 ? seconds : 0, name: name.trim().replace(/\s+/g, " ") };
}

/** The ✕ of a row, which leaves the cursor where the visitor is writing. */
function removeButton(label, act) {
  const remove = element("button", { type: "button", className: "remove" }, icon("close"));
  remove.setAttribute("aria-label", label);
  remove.addEventListener("click", (event) => {
    event.stopPropagation();
    act();
    showFinder();
    $("finder-input").focus({ preventScroll: true });
  });
  return remove;
}

function timerRows({ seconds, name }) {
  const start = (length) => ({
    name: [lasting(length), name].filter(Boolean).join(" · "), starts: { seconds: length, name },
    mark: chip("timer"), end: element("em", { textContent: demo.startTimer }),
  });
  const running = timers.map((timer) => {
    const title = timer.name || demo.timer;
    const remove = removeButton(fill(demo.removeTimer, title), () => { timers = timers.filter((other) => other !== timer); });
    const left = element("b", { textContent: clock(secondsLeft(timer)) });
    timer.node = left;
    return { name: title, timer, mark: chip("timer"), end: element("span", { className: "left" }, left, remove) };
  });
  return seconds ? [start(seconds), ...running] : [...running, ...[300, 600, 1500].map(start)];
}

/** Notes that last until the page closes. The app keeps them in a text file. */
let notes = [];

/** What follows an open quotation mark. Undefined when the marks are closed: that is a search for the exact words. */
function readNote(text) {
  return /^["“”„«»]/.test(text) && text.match(/["“”„«»]/g).length % 2 ? text.slice(1).trim() : undefined;
}

/** The hour written in a note, as the next time the clock says it. The app also understands days and dates. */
function readHour(text) {
  const wait = text.match(/(?:^|\s)(?:tra|fra|in|en|dentro de)\s+(\d{1,3})\s*(?:min|mins|minut[oie]s?|minutos)(?=\s|$)/i);
  if (wait) {
    const date = new Date(Date.now() + wait[1] * 60000);
    return { title: text.replace(wait[0], " ").trim(), hour: `${date.getHours()}:${two(date.getMinutes())}` };
  }
  const time = text.match(/(?:^|\s)(?:alle|at|a las)\s+(\d{1,2})(?::([0-5]\d))?(?:\s*([ap])m)?(?=\s|$)/i);
  if (!time || time[1] > 23) return undefined;
  const now = new Date().getHours() * 60 + new Date().getMinutes(), minute = Number(time[2] ?? 0);
  let hour = Number(time[1]);
  if (time[3]) hour = (hour % 12) + (time[3].toLowerCase() === "p" ? 12 : 0);
  else if (hour < 12 && !time[1].startsWith("0") && (hour * 60 + minute <= now || hour < 6)) hour += hour * 60 + minute + 720 > now || hour < 6 ? 12 : 0;
  return { title: text.replace(time[0], " ").replace(/\s+/g, " ").trim(), hour: `${hour}:${two(minute)}` };
}

function noteRows(text) {
  const words = plain(text).split(" ").filter(Boolean);
  const saved = notes.filter((note) => words.every((word) => plain(note.text).includes(word))).map((note) => ({
    name: note.text, saved: note.text, mark: chip(note.hour ? "bell" : "note"),
    end: element("span", { className: "left" }, removeButton(fill(demo.removeNote, note.text), () => { notes = notes.filter((other) => other !== note); })),
  }));
  const when = text && readHour(text);
  const reminder = when ? [{ name: when.title || text, note: text, hour: when.hour, mark: chip("bell"), end: element("em", { textContent: `${when.hour} · ${demo.remind}` }) }] : [];
  return text ? [...reminder, { name: text, note: text, mark: chip("pencil"), end: element("em", { textContent: demo.addNote }) }, ...saved] : saved;
}

setInterval(() => {
  const ended = timers.filter((timer) => timer.end <= Date.now());
  for (const timer of timers) if (timer.node) timer.node.textContent = clock(secondsLeft(timer));
  if (!ended.length) return;
  timers = timers.filter((timer) => !ended.includes(timer));
  say(ended.map((timer) => fill(demo.timeUp, timer.name || demo.timer)).join(" · "));
  if (readTimer($("finder-input").value.trim())) showFinder();
}, 250);

/** Whether the song of the demo is playing. */
let isPlaying = true;

const showFinder = searchList($("finder-input"), $("finder-list"), (query) => {
  if (!query) return [];
  // The guide of the app: each row writes its example in the field.
  if (query === "?") {
    return demo.guide.map(([sign, example, detail]) => ({
      name: example, writes: example, end: element("em", { className: "what", textContent: detail }),
      mark: sign === "=" ? element("span", { className: "chip", textContent: "=" }) : chip(sign),
    }));
  }
  const note = readNote(query);
  if (note !== undefined) return noteRows(note);
  if (query.startsWith("!")) {
    const words = plain(query.slice(1)).split(" ").filter(Boolean);
    return !words.length ? [] : demo.documents.filter(([name]) => words.every((word) => plain(name).includes(word)))
      .map(([name, folder]) => ({ name, isApp: true, isFile: name.includes("."), mark: chip(name.includes(".") ? "file" : "folder"), end: element("em", { textContent: folder }) }));
  }
  const web = { name: query, mark: chip("globe"), end: element("em", { textContent: fill(demo.engine, engine) }) };
  const [word, ...rest] = query.split(/\s+/);
  const site = SITES[plain(word)];
  if (Object.hasOwn(SITES, plain(word)) && rest.length) {
    const wanted = rest.join(" ");
    return [{ name: wanted, says: fill(demo.searches, site, wanted), mark: chip("search"), end: element("em", { textContent: fill(demo.engine, site) }) }, web];
  }
  const timer = readTimer(query);
  if (timer) return [...timerRows(timer), web];
  const wanted = plain(query);
  // As in the app, Return pauses what is playing, or plays it again.
  const music = !["music", "musica"].includes(wanted) ? [] : [{
    name: demo.song, isMusic: true, mark: chip("music"), end: element("em", { textContent: isPlaying ? demo.pause : demo.play }),
  }];
  const matches = (name) => plain(name).startsWith(wanted) || plain(name).split(" ").some((word) => word.startsWith(wanted));
  const sum = calculate(query);
  const result = sum === undefined ? convertUnits(query) : written(sum);
  const results = result === undefined ? []
    // The app copies the number alone, ready for a spreadsheet.
    : [{ name: result, says: fill(demo.copies, result.split(" ")[0]), mark: element("span", { className: "chip", textContent: "=" }), end: element("em", { textContent: demo.copy }) }];
  // Magic search does not offer itself, nor a shortcut that only opens an app of the list.
  const shortcuts = demo.rows
    .map((name, index) => ({ name, index, mark: chip(ICONS[index]), end: element("kbd", { textContent: KEYS[index] }) }))
    .filter(({ name, index }) => index !== 0 && index !== 3 && matches(name));
  const apps = demo.apps
    .filter(matches)
    .map((name) => ({ name, isApp: true, mark: element("span", { className: "chip tile", textContent: name[0] }), end: element("em", { textContent: demo.app }) }));
  return [...music, ...results, ...[...shortcuts, ...apps].slice(0, 5), web];
}, (item, showsInFinder) => {
  if (item.starts) {
    timers = [...timers, { name: item.starts.name, end: Date.now() + item.starts.seconds * 1000 }].sort((a, b) => a.end - b.end);
    $("finder-input").value = "timer";
    showFinder();
  } else if (item.note) {
    notes = [{ text: item.note, hour: item.hour }, ...notes];
    if (item.hour) say(fill(demo.rings, item.hour));
    $("finder-input").value = '"';
    showFinder();
  } else if (item.writes) {
    $("finder-input").value = item.writes;
    showFinder();
    $("finder-input").focus({ preventScroll: true });
  } else if (item.isMusic) {
    isPlaying = !isPlaying;
    showFinder();
  } else if (item.saved) say(fill(showsInFinder ? demo.copies : demo.opens, item.saved));
  else if (item.timer) return;
  else if (item.says) say(item.says);
  else if (item.isApp || item.index) say(fill(showsInFinder && item.isApp ? demo.shows : item.isFile ? demo.previews : demo.opens, item.name));
  else say(fill(demo.searches, engine, item.name));
});

function showTries() {
  $("tries").replaceChildren(...demo.tries.map((text) => {
    const button = element("button", { type: "button", textContent: text });
    button.addEventListener("click", () => {
      $("finder-input").value = text;
      showFinder();
    });
    return button;
  }));
}

function showEngines() {
  $("engines").replaceChildren(...ENGINES.map((name) => {
    const button = element("button", { type: "button", textContent: name });
    button.setAttribute("aria-pressed", String(name === engine));
    button.addEventListener("click", () => {
      engine = name;
      showEngines();
      $("engines").children[ENGINES.indexOf(name)].focus({ preventScroll: true });
      showFinder();
    });
    return button;
  }));
  $("finder-input").placeholder = fill(demo.finderHint, engine);
}

/* Looks: the same window with the colors of the app's settings */

const LOOKS = ["dark", "icons", "windows"];
let look = LOOKS[0];

function showLooks() {
  $("look-choices").replaceChildren(...LOOKS.map((name, index) => {
    const button = element("button", { type: "button", textContent: demo.looks[index] });
    button.setAttribute("aria-pressed", String(name === look));
    button.addEventListener("click", () => {
      look = name;
      showLooks();
      $("look-choices").children[index].focus({ preventScroll: true });
    });
    return button;
  }));
  const language = document.documentElement.lang;
  $("look").src = `images/looks-${look}-${language}.webp`;
  $("look").alt = fill(TEXTS[language].labels.look, demo.looks[LOOKS.indexOf(look)]);
}

/* Languages: the page starts in the visitor's, like the app */

const description = document.querySelector('meta[name="description"]');
for (const node of document.querySelectorAll("[data-t]")) TEXTS.en[node.dataset.t] = node.textContent;
TEXTS.en.pageTitle = document.title;
TEXTS.en.pageDescription = description.content;

function speak(language) {
  const texts = TEXTS[language];
  demo = texts.demo;
  document.documentElement.lang = language;
  document.title = texts.pageTitle;
  description.content = texts.pageDescription;
  for (const node of document.querySelectorAll("[data-t]")) node.textContent = texts[node.dataset.t];
  for (const node of document.querySelectorAll("[data-label]")) {
    node.setAttribute("aria-label", texts.labels[node.dataset.label] ?? demo[node.dataset.label]);
  }
  for (const node of document.querySelectorAll("[data-lang]")) {
    node.setAttribute("aria-pressed", String(node.dataset.lang === language));
  }
  $("editor").src = `images/editor-${language}.webp`;
  $("editor").alt = texts.labels.editor;
  $("note").src = `images/note-${language}.webp`;
  $("note").alt = texts.labels.note;
  quickInput.placeholder = demo.quickHint;
  quickInput.setAttribute("aria-label", demo.quickHint.replace("…", ""));
  $("finder-input").value = demo.typed;
  notes = demo.notes.map((text) => ({ text }));
  recent = [];
  recentIndex = 0;
  choosesSize = false;
  showQuick();
  showDisc();
  startShell();
  showTries();
  showEngines();
  showFinder();
  showLooks();
}

function remembered() {
  try { return localStorage.getItem("language"); } catch { return null; }
}

for (const button of document.querySelectorAll("[data-lang]")) {
  button.addEventListener("click", () => {
    try { localStorage.setItem("language", button.dataset.lang); } catch { /* The choice lasts until the page closes. */ }
    speak(button.dataset.lang);
  });
}

speak([new URLSearchParams(location.search).get("lang"), remembered(), ...navigator.languages.map((tag) => tag.slice(0, 2)), "en"]
  .find((language) => Object.hasOwn(TEXTS, language ?? "")));

/* The page opens by pressing its own shortcut once */

if (!calm.matches) {
  quick.classList.add("closed");
  introduction = [
    setTimeout(() => press(1), 700),
    setTimeout(() => press(2), 900),
    setTimeout(() => press(3), 1120),
    setTimeout(() => openQuick(null, false), 1240),
  ];
  setTimeout(() => press(0), 1560);
}
