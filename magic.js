/* Magic search, drawn with the measures of the app: a capsule of 340 points, rows of 40, icons of 28.
   It opens notes and files inside itself, as the app does. What it shows is made up, and stays in this page. */

/* Shared by every capsule of the page */

/** Notes and timers last until the page closes. The app keeps its notes in Markdown files. */
let notes = [];
let removedNotes = [];
let timers = [];
/** What rings now: timers and reminders. */
let ringing = [];
let documents = [];
/** The apps that are open, with the one in front first. */
let openApps = [];
/** How many times each app and shortcut was opened from here: the app counts them on the Mac. */
let uses = {};
let isMacDark = false;
const music = { index: 0, isPlaying: true, position: 83, time: Date.now() };
const capsules = [];

const refresh = () => capsules.forEach((capsule) => capsule.show());
const two = (value) => String(value).padStart(2, "0");
const clock = (seconds) => (seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}` : Math.floor(seconds / 60)) + `:${two(Math.floor(seconds) % 60)}`;
const secondsLeft = (timer) => Math.max(0, Math.ceil((timer.end - Date.now()) / 1000));
const lasting = (seconds) => [[Math.floor(seconds / 3600), "h"], [Math.floor(seconds / 60) % 60, "min"], [seconds % 60, "s"]]
  .filter(([amount]) => amount).map((part) => part.join(" ")).join(" ");

/** "Today at 18:00" */
function dayAndHour(date) {
  const isToday = date.toDateString() === new Date().toDateString();
  return fill(isToday ? demo.ui.today : demo.ui.tomorrow, `${date.getHours()}:${two(date.getMinutes())}`);
}

/* Markdown, for the notes and for the pages of a PDF */

function lineParts(line) {
  const find = (pattern) => line.match(pattern);
  let found;
  if ((found = find(/^(#{1,3}) /))) return { kind: `h${found[1].length}`, mark: found[0] };
  if ((found = find(/^(\s*)- \[([ xX])\] /))) return { kind: "task", mark: found[0], level: found[1].length >> 1, isDone: found[2] !== " " };
  if ((found = find(/^(\s*)[-*] /))) return { kind: "bullet", mark: found[0], level: found[1].length >> 1 };
  if ((found = find(/^(\s*)(\d+)\. /))) return { kind: "number", mark: found[0], level: found[1].length >> 1, number: found[2] };
  if ((found = find(/^> /))) return { kind: "quote", mark: found[0] };
  return { kind: "text", mark: "" };
}

/** The words of a line without the marks of Markdown. */
const wordsOf = (line) => line.slice(lineParts(line).mark.length).replace(/\*\*|__|~~|`|(?<!\w)[*_]|[*_](?!\w)/g, "").trim();
const linesOf = (text) => text.split("\n").map(wordsOf).filter(Boolean);

function drawLine(line, onCheck) {
  const { kind, mark, level = 0, isDone, number } = lineParts(line);
  const row = element("div", { className: `md-line ${kind}` });
  const hidden = (text) => element("span", { className: "mark", textContent: text });
  row.style.setProperty("--level", level);
  if (kind === "number") row.dataset.number = `${number}.`;
  if (kind === "task") {
    row.classList.toggle("done", isDone);
    const box = element("span", { className: "box", contentEditable: "false" }, ...(isDone ? [icon("check")] : []));
    if (onCheck) box.addEventListener("pointerdown", (event) => { event.preventDefault(); onCheck(row); });
    row.append(box);
  }
  if (mark) row.append(hidden(mark));
  let rest = line.slice(mark.length);
  for (let found; (found = rest.match(/(\*\*|~~|`|\*|_)(?=\S)(.+?)\1/)); ) {
    const [whole, sign, words] = found;
    const tag = { "**": "strong", "~~": "s", "`": "code", "*": "em", _: "em" }[sign];
    row.append(rest.slice(0, found.index), element(tag, {}, hidden(sign), words, hidden(sign)));
    rest = rest.slice(found.index + whole.length);
  }
  row.append(rest);
  if (line.length === mark.length) row.append(element("br"));
  return row;
}

/** A text that looks like the page it will be. The marks of a line come back while the cursor is there. */
function markdownArea(note, changed) {
  const area = element("div", { className: "md", contentEditable: "true", spellcheck: false, tabIndex: 0 });
  area.setAttribute("role", "textbox");
  area.setAttribute("aria-multiline", "true");
  area.setAttribute("aria-label", demo.ui.noteText);
  const past = [];

  const lineOf = (node) => { while (node && node.parentNode !== area) node = node.parentNode; return node; };
  /** Where a place of the page is in the text. */
  function offset(node, index) {
    if (node === area) return [...area.children].slice(0, index).reduce((sum, line) => sum + line.textContent.length + 1, 0);
    const line = lineOf(node), range = document.createRange();
    range.setStart(line, 0);
    range.setEnd(node, index);
    let before = 0;
    for (let other = line.previousSibling; other; other = other.previousSibling) before += other.textContent.length + 1;
    return before + range.toString().length;
  }
  function place(position) {
    let left = position, line = area.firstChild;
    while (line.nextSibling && left > line.textContent.length) { left -= line.textContent.length + 1; line = line.nextSibling; }
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let node, last = null;
    while ((node = walker.nextNode())) {
      // After a hidden mark, not inside it.
      const isMark = node.parentNode.className === "mark" && node.parentNode === line.querySelector(":scope > .mark");
      if (left < node.length || (left === node.length && !isMark)) break;
      left -= node.length;
      last = node;
    }
    if (node) getSelection().collapse(node, left);
    else getSelection().collapse(line, last ? [...line.childNodes].indexOf(last.parentNode === line ? last : last.parentNode) + 1 : 0);
    showMarks();
  }
  function showMarks() {
    const current = document.activeElement === area ? lineOf(getSelection().focusNode) : null;
    for (const line of area.children) line.classList.toggle("on", line === current);
  }
  function draw() {
    area.replaceChildren(...note.text.split("\n").map((line) => drawLine(line, (row) => {
      const lines = note.text.split("\n"), index = [...area.children].indexOf(row);
      lines[index] = lines[index].replace(/\[([ xX])\]/, (_, mark) => (mark === " " ? "[x]" : "[ ]"));
      write(lines.join("\n"));
    })));
  }
  function write(text, position) {
    const selection = getSelection();
    // A box ticked with the pointer leaves the cursor where it was.
    if (position === undefined && document.activeElement === area && area.contains(selection.focusNode)) position = offset(selection.focusNode, selection.focusOffset);
    past.push(note.text);
    note.text = text;
    draw();
    if (position !== undefined) place(position);
    changed();
  }
  const replace = (from, to, words) => write(note.text.slice(0, from) + words + note.text.slice(to), from + words.length);
  const lineAt = (position) => {
    const start = note.text.lastIndexOf("\n", position - 1) + 1, end = note.text.indexOf("\n", position);
    return { start, text: note.text.slice(start, end < 0 ? undefined : end) };
  };

  area.addEventListener("beforeinput", (event) => {
    if (event.isComposing || event.inputType === "insertCompositionText") return;
    event.preventDefault();
    const selection = getSelection().getRangeAt(0), range = event.getTargetRanges()[0] ?? selection;
    const from = offset(range.startContainer, range.startOffset), to = offset(range.endContainer, range.endOffset);
    const line = lineAt(to), mark = lineParts(line.text).mark;
    if (event.inputType === "historyUndo") {
      if (!past.length) return;
      const text = past.pop();
      write(text, text.length);
      past.pop();
    } else if (event.inputType === "insertParagraph" || event.inputType === "insertLineBreak") {
      const isList = /^\s*(-|\d+\.)/.test(mark);
      // Return goes on with a list, and ends it on an empty line.
      if (isList && line.text === mark) return replace(line.start, line.start + mark.length, "");
      const next = !isList ? "" : mark.replace(/\[[xX]\]/, "[ ]").replace(/\d+/, (number) => Number(number) + 1);
      replace(from, to, `\n${next}`);
    } else if (event.inputType.startsWith("delete")) {
      const cursor = offset(selection.startContainer, selection.startOffset);
      if (selection.collapsed && mark && event.inputType === "deleteContentBackward" && cursor === line.start + mark.length) replace(line.start, cursor, "");
      else replace(from, to, "");
    } else {
      const words = event.data ?? event.dataTransfer?.getData("text/plain") ?? "";
      replace(from, to, words.replace(/\r\n?/g, "\n"));
    }
  });
  area.addEventListener("compositionend", () => {
    const position = offset(getSelection().focusNode, getSelection().focusOffset);
    write([...area.children].map((line) => line.textContent).join("\n"), position);
  });
  area.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !area.contains(getSelection().focusNode)) return;
    const position = offset(getSelection().focusNode, getSelection().focusOffset), line = lineAt(position);
    if (!/^\s*(-|\d+\.) /.test(line.text)) return;
    // Tab moves an item of a list inside the one above, and out of it with Shift.
    event.preventDefault();
    if (!event.shiftKey) write(`${note.text.slice(0, line.start)}  ${note.text.slice(line.start)}`, position + 2);
    else if (line.text.startsWith("  ")) write(note.text.slice(0, line.start) + note.text.slice(line.start + 2), position - 2);
  });
  for (const type of ["focus", "blur"]) area.addEventListener(type, () => setTimeout(showMarks));
  document.addEventListener("selectionchange", () => { if (area.isConnected) showMarks(); });
  draw();
  return area;
}

/* The files of the demo */

function drawFile(file) {
  const page = element("div", { className: "sheet", tabIndex: 0 });
  page.setAttribute("aria-label", file.name);
  const paper = (text) => element("div", { className: "paper md" }, ...text.split("\n").map((line) => drawLine(line)));
  if (file.text) page.append(paper(file.text));
  else if (file.kind === "budget") {
    const total = demo.budget.reduce((sum, [, amount]) => sum + amount, 0), row = ([name, amount]) => element("tr", {}, element("td", { textContent: name }), element("td", { textContent: amount.toLocaleString(document.documentElement.lang) }));
    page.append(element("div", { className: "paper" }, element("table", {}, ...demo.budget.map(row), Object.assign(row([demo.total, total]), { className: "total" }))));
  } else if (file.kind === "calendar") {
    const format = (date, options) => date.toLocaleDateString(document.documentElement.lang, options);
    const months = Array.from({ length: 12 }, (_, month) => {
      const first = new Date(2027, month, 1), days = new Date(2027, month + 1, 0).getDate(), blanks = (first.getDay() + 6) % 7;
      const week = Array.from({ length: 7 }, (_, day) => element("i", { textContent: format(new Date(2027, 1, day + 1), { weekday: "narrow" }) }));
      return element("section", {}, element("b", { textContent: format(first, { month: "long" }) }), element("div", {}, ...week, ...Array.from({ length: blanks }, () => element("span")), ...Array.from({ length: days }, (_, day) => element("span", { textContent: day + 1 }))));
    });
    page.append(element("div", { className: "paper months" }, ...months));
  } else page.append(element("div", { className: "photo", innerHTML: '<svg viewBox="0 0 600 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="600" height="420" fill="#73c8f9"/><circle cx="452" cy="104" r="46" fill="#fece33"/><path fill="#2f8fd0" d="M0 206h600v110H0z"/><path fill="#fff" opacity=".75" d="M0 300c60-22 110 14 170-4s110-20 170 0 120 14 260-10v26H0z"/><path fill="#f6d9a4" d="M0 312c80-18 130 10 200-4s150-14 220 2 110 4 180-8v118H0z"/><path fill="#ff8870" d="M118 352c10-58 104-58 114 0Z"/><path stroke="#0b0b0d" stroke-width="5" d="m175 308 14 92"/></svg>' }));
  return page;
}

/* The capsule */

/** An icon in a circle, as at the start of every row of the app. */
const badge = (name, color) => { const node = chip(name); node.dataset.color = color; return node; };
const kindOf = (text) => element("em", { textContent: text });
/** What Return does, and what it does while ⌘ is held. */
const kinds = (plainText, commandText, isQuiet = false) => element("em", { className: isQuiet ? "quiet" : "" },
  element("span", { className: "without", textContent: plainText }), element("span", { className: "with", textContent: commandText }));

function magicCapsule(stage, { id, label, start = "", opensNote = false }) {
  const input = element("input", { id: `${id}-input`, type: "text", autocomplete: "off", spellcheck: false });
  input.autocapitalize = "off";
  const list = element("ul", { id: `${id}-list`, className: "m-rows" });
  let mark = element("span");
  const message = element("p", { className: "m-message" });
  const search = element("div", { className: "m-search" }, element("div", { className: "m-field" }, mark, input), message, list);
  const page = element("div", { className: "m-page" });
  const capsule = element("div", { className: "mac magic", tabIndex: -1 }, search, page);
  for (const [name, value] of [["role", "combobox"], ["aria-expanded", "true"], ["aria-controls", list.id], ["aria-autocomplete", "list"]]) input.setAttribute(name, value);
  list.setAttribute("role", "listbox");
  stage.append(capsule);

  let rows = [], selected = 0, opened = null, saving;
  /** When the Trash asked whether to go on. Zero while it does not ask. */
  let askedAt = 0;
  const query = () => input.value.trim();
  const focus = () => { if (!isTouch) input.focus({ preventScroll: true }); };
  const write = (text) => { input.value = text; selected = 0; askedAt = 0; rows = []; show(); focus(); };

  function size(width, height) {
    capsule.style.setProperty("--w", width);
    capsule.style.setProperty("--h", height);
  }

  function select(index) {
    selected = index;
    [...list.children].forEach((row, i) => row.setAttribute("aria-selected", String(i === index)));
    if (rows.length) input.setAttribute("aria-activedescendant", `${list.id}-${index}`);
    else input.removeAttribute("aria-activedescendant");
    // Only the list moves, never the page around it.
    const row = list.children[index]?.getBoundingClientRect(), room = list.getBoundingClientRect();
    if (row) list.scrollTop += Math.min(0, row.top - room.top) + Math.max(0, row.bottom - room.bottom);
  }

  function show() {
    if (opened) return;
    const text = query(), kept = rows[selected]?.key;
    rows = results(text);
    const index = rows.findIndex((row) => row.key === kept);
    selected = index < 0 ? 0 : index;
    const says = rows.length ? (isMusic(text) && !rows[0].isTall ? demo.ui.nothing : "") : text === "!" ? demo.ui.writeName : text.startsWith("!") ? demo.noFiles : readNote(text) === "" ? demo.writeNote : "";
const sign = isMusic(text) ? badge("music", "leaf") : readNote(text) !== undefined ? badge("pencil", "sun") : text.startsWith("!") ? badge("folder", "sun") : badge("search", "pink");
    // The icon of the field changes with what is written.
    mark.replaceWith(sign);
    mark = sign;
    input.placeholder = demo.finderHint;
    input.setAttribute("aria-label", wordsFor("labels")[label]);
    list.setAttribute("aria-label", wordsFor("labels").results);
    message.textContent = says;
    message.hidden = !says;
    list.replaceChildren(...rows.map((row, i) => {
      const node = element("li", { id: `${list.id}-${i}`, className: row.isTall ? "tall" : "" });
      node.setAttribute("role", "option");
      if (row.isTall) node.append(...row.content());
      else {
        const words = element("span", { className: "words" }, element("b", { textContent: row.name }));
        if (row.detail) words.append(element("small", { textContent: row.detail }));
        node.append(row.mark, words, ...[row.end].flat().filter(Boolean));
        if (row.remove) {
          const remove = element("button", { type: "button", className: "remove" }, icon("close"));
          remove.setAttribute("aria-label", fill(demo.ui.remove, row.name));
          remove.addEventListener("click", (event) => { event.stopPropagation(); selected = i; row.remove(); refresh(); focus(); });
          node.append(remove);
        }
        node.addEventListener("click", (event) => { selected = i; row.open(event.metaKey || event.ctrlKey); });
      }
      return node;
    }));
    select(selected);
    // Ten rows are in sight, as in the app. The others are reached by scrolling.
    const height = rows.reduce((sum, row) => sum + (row.isTall ? 80 : 40), says ? 40 : 0);
    size(340, 44 + Math.min(height, 400) + (rows.length ? 6 : 0));
  }
  /* What it finds */

  const tile = (name) => element("span", { className: "tile", textContent: name[0] });
  const matches = (name, wanted) => plain(name).startsWith(wanted) || plain(name).split(" ").some((part) => part.startsWith(wanted));
  const count = (key) => { uses[key] = (uses[key] ?? 0) + 1; };

  const appRow = (name) => ({
    key: `app-${name}`, name, mark: tile(name), end: kinds(demo.app, demo.ui.inFinder),
    open: (isCommand) => {
      say(fill(isCommand ? demo.shows : demo.opens, name));
      if (isCommand) return;
      count(`app-${name}`);
      openApps = [name, ...openApps.filter((other) => other !== name)];
    },
  });

  /** The open apps to quit, or what the Mac says and does. */
  function macRows({ kind, name: wanted }) {
    if (kind === "quit") {
      return openApps.filter((name) => !wanted || matches(name, wanted)).map((name) => ({
        key: `quit-${name}`, name, mark: tile(name), end: kindOf(demo.ui.quitApp),
        open: () => { openApps = openApps.filter((other) => other !== name); say(fill(demo.ui.quits, name)); refresh(); },
      }));
    }
    const status = (key, sign, detail, end, message) => ({ key, name: demo.ui.mac[key], detail, mark: badge(sign, "sky"), end: kindOf(end), open: () => say(message) });
    const command = (key, sign, act = () => {}) => ({ key, name: demo.ui.mac[key], mark: badge(sign, "sky"), open: () => { act(); say(demo.ui.did[key]); refresh(); } });
    const theme = (isDark) => command(isDark ? "dark" : "light", "theme", () => { isMacDark = isDark; });
    // What cannot be undone asks first, and a double click is not an answer.
    const trash = !askedAt ? { ...command("trash", "trash"), open: () => { askedAt = Date.now(); show(); } } : {
      key: "trash", name: demo.ui.mac.ask, mark: warning(), end: kindOf(demo.ui.confirms),
      open: () => { if (Date.now() - askedAt > 600) { askedAt = 0; say(demo.ui.did.trash); show(); } },
    };
    const all = {
      battery: status("battery", "battery", demo.ui.mac.left, demo.ui.settings, demo.ui.did.battery),
      disk: status("disk", "disk", demo.ui.mac.total, demo.ui.settings, demo.ui.did.disk),
      ip: status("ip", "globe", demo.ui.mac.network, demo.ui.copy, fill(demo.copies, demo.ui.mac.ip)),
      lock: command("lock", "lock"), sleep: command("sleep", "moon"), dark: theme(true), light: theme(false), trash,
    };
    if (kind !== "mac") return [all[kind]];
    delete all[isMacDark ? "dark" : "light"];
    return Object.values(all);
  }

  function results(text) {
    if (!text) return [];
    // The guide of the app: each row writes its example in the field.
    if (text === "?") {
      return demo.guide.map(([sign, color, example, detail]) => ({
        key: example, name: example, detail, mark: sign === "=" ? equals() : badge(sign, color), open: () => write(example),
      }));
    }
    const note = readNote(text);
    if (note !== undefined) return noteRows(note);
    if (text.startsWith("!")) {
      const words = plain(text.slice(1)).split(/\s+/).filter(Boolean);
      return !words.length ? [] : documents.filter(({ name }) => words.every((word) => plain(name).includes(word))).map((file) => ({
        key: `file-${file.name}`, name: file.name, detail: file.folder, file, mark: badge(file.kind === "folder" ? "folder" : file.kind === "photo" ? "photo" : "file", "sun"), end: kinds("", demo.ui.inFinder),
        // A folder has nothing to look at: it opens in the Finder.
        open: (isCommand) => (isCommand ? say(fill(demo.shows, file.name)) : file.kind === "folder" ? say(fill(demo.opens, file.name)) : openFile(file)),
      }));
    }
    const web = { key: "web", name: text, mark: badge("globe", "sky"), end: kindOf(fill(demo.engine, engine)), open: () => say(fill(demo.searches, engine, text)) };
    const [word, ...rest] = text.split(/\s+/);
    if (Object.hasOwn(SITES, plain(word)) && rest.length) {
      const site = SITES[plain(word)], wanted = rest.join(" ");
      return [{ key: "site", name: wanted, mark: badge("search", "pink"), end: kindOf(fill(demo.engine, site)), open: () => say(fill(demo.searches, site, wanted)) }, web];
    }
    const timer = readTimer(text) ?? readAwake(text);
    if (timer) return [...timerRows(timer), web];
    const wanted = plain(text);
    const sum = calculate(text), answer = sum === undefined ? convertUnits(text) : written(sum);
    const answers = answer === undefined ? [] : [{
      // The app copies the number alone, ready for a spreadsheet.
      key: "answer", name: answer, mark: equals(), end: kindOf(demo.copy), open: () => say(fill(demo.copies, answer.split(" ")[0])),
    }];
    // Magic search does not offer itself, nor a shortcut that only opens an app of the list.
    const found = shortcuts.filter(({ name, kind, target }) => kind !== "search" && !(kind === "app" && demo.apps.includes(target)) && matches(name, wanted)).map((shortcut) => ({
      key: `shortcut-${shortcut.id}`, name: shortcut.name, mark: badge(ACTIONS[shortcut.kind].icon, ACTIONS[shortcut.kind].color), end: element("kbd", { textContent: shortcut.keys }), open: () => { count(`shortcut-${shortcut.id}`); runShortcut(shortcut); },
    }));
    // The whole name first, then what is opened more.
    const order = (row) => (plain(row.name) === wanted ? Infinity : uses[row.key] ?? 0);
    const launchable = [...found, ...demo.apps.filter((name) => matches(name, wanted)).map(appRow)].sort((a, b) => order(b) - order(a) || 0).slice(0, 5);
    const asked = readMac(text);
    if (asked) return asked.kind === "mac" ? [...launchable, ...macRows(asked), web] : [...macRows(asked), ...launchable, web];
    const address = !isAddress(text) ? [] : [{ key: "address", name: text, mark: badge("link", "sky"), end: kindOf(demo.ui.openSite), open: () => say(fill(demo.opens, text)) }];
    return [...(isMusic(text) ? [musicRow()] : []), ...answers, ...launchable, ...address, web];
  }

  const sign = (text, color) => { const node = element("span", { className: "chip", textContent: text }); node.dataset.color = color; return node; };
  const equals = () => sign("=", "sun"), warning = () => sign("!", "coral");

  function timerRows({ seconds, name, isAwake }) {
    const begin = (length) => ({
      key: `start-${length}`, name: [lasting(length), name].filter(Boolean).join(" · "), mark: isAwake ? badge("cup", "sun") : badge("timer", "coral"), end: kindOf(isAwake ? demo.ui.keepAwake : demo.startTimer),
      open: () => { startTimer(length, name, isAwake); write(isAwake ? demo.ui.awakeWord : "timer"); },
    });
    const running = timers.filter((timer) => timer.isAwake || !isAwake).map((timer) => {
      const ring = element("span", { className: "ring", innerHTML: '<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11"/></svg>' }, icon(timer.isAwake ? "cup" : "hourglass"));
      ring.dataset.timer = timer.id;
      ring.dataset.color = timer.isAwake ? "sun" : "coral";
      const left = element("strong", { textContent: clock(secondsLeft(timer)) });
      left.dataset.left = timer.id;
      return { key: `timer-${timer.id}`, name: timer.isAwake ? demo.ui.awake : timer.name || demo.timer, mark: ring, end: [element("em", { className: "quiet", textContent: "⌘⌫" }), left], remove: () => { timers = timers.filter((other) => other !== timer); }, open: () => {} };
    });
    return seconds ? [begin(seconds), ...running] : [...running, ...(isAwake ? [1800, 3600, 7200] : [300, 600, 1500]).map(begin)];
  }

  function noteRows(text) {
    const words = plain(text).split(" ").filter(Boolean);
    const saved = notes.filter((note) => words.every((word) => plain(note.text).includes(word))).slice(0, 6).map((note) => {
      const [title = demo.ui.empty, detail] = linesOf(note.text);
      return {
        key: `note-${note.id}`, name: title, detail: note.date ? dayAndHour(note.date) : detail, mark: badge(note.date ? "bell" : "note", note.date ? "coral" : "sun"), end: kinds(demo.ui.open, demo.ui.copy, true),
        remove: () => { notes = notes.filter((other) => other !== note); removedNotes.push(note); },
        open: (isCommand) => (isCommand ? say(fill(demo.copies, title)) : openNote(note)),
      };
    });
    const when = text && readHour(text), add = (date) => () => { notes = [{ id: newId(), text, date }, ...notes]; write('"'); refresh(); };
    if (text) {
      return [
        ...(when ? [{ key: "remind", name: when.title || text, detail: dayAndHour(when.date), mark: badge("bell", "coral"), end: kindOf(demo.remind), open: add(when.date) }] : []),
        { key: "add", name: text, mark: badge("pencil", "sun"), end: kindOf(demo.addNote), open: add() }, ...saved,
      ];
    }
    const last = removedNotes.at(-1);
    return [
      ...saved,
      ...(last ? [{ key: "restore", name: linesOf(last.text)[0], mark: badge("undo", "sun"), end: kindOf(demo.ui.removed), open: () => { notes = [removedNotes.pop(), ...notes]; refresh(); } }] : []),
      ...(saved.length ? [{ key: "all", name: demo.ui.allNotes, mark: badge("folder", "sun"), end: kindOf(demo.ui.inFinder), open: () => say(fill(demo.shows, demo.ui.allNotes)) }] : []),
    ];
  }

  function musicRow() {
    const [title, artist] = demo.songs[music.index], duration = SONGS[music.index];
    const button = (name, words, act, isMain) => {
      const node = element("button", { type: "button", className: isMain ? "main" : "", title: words }, icon(name));
      node.setAttribute("aria-label", words);
      node.addEventListener("click", (event) => { event.stopPropagation(); act(); });
      return node;
    };
    return {
      key: "music", isTall: true, isMusic: true, name: title,
      open: (isCommand) => (isCommand ? say(fill(demo.opens, demo.ui.musicApp)) : playMusic()),
      content: () => {
        const bar = element("span", { className: "bar" }, element("i")), time = element("small", { textContent: clock(songPosition()) });
        bar.firstChild.style.width = `${(songPosition() / duration) * 100}%`;
        time.dataset.song = bar.dataset.song = "";
        const words = element("span", { className: "words" }, element("b", { textContent: title }), element("small", {}, kinds(artist, fill(demo.ui.openApp, demo.ui.musicApp))));
        const buttons = element("span", { className: "player" }, button("previous", `${demo.ui.previous} ←`, () => changeSong(-1)), button(music.isPlaying ? "pause" : "play", `${music.isPlaying ? demo.pause : demo.play} ↩`, playMusic, true), button("next", `${demo.ui.next} →`, () => changeSong(1)));
        return [element("span", { className: "song" }, element("span", { className: "tile music" }, icon("music")), words, buttons), element("span", { className: "progress" }, time, bar, element("small", { textContent: clock(duration) }))];
      },
    };
  }

  /* What it opens inside itself */

  const button = (text, words, act) => {
    const node = element("button", { type: "button", className: "soft", title: words }, text);
    node.setAttribute("aria-label", words);
    node.addEventListener("click", act);
    return node;
  };

  function openPage(header, body, isKept) {
    page.replaceChildren(element("header", {}, ...header), body);
    capsule.classList.add("wide");
    if (!isKept) size(620, 500);
  }

  function back() {
    if (!opened) return;
    clearTimeout(saving);
    if (opened.note && !opened.note.text.trim()) notes = notes.filter((note) => note !== opened.note);
    const hadFocus = capsule.contains(document.activeElement);
    opened = null;
    capsule.classList.remove("wide");
    page.replaceChildren();
    refresh();
    if (hadFocus) focus();
  }

  function openNote(note, takesFocus = true) {
    opened = { note };
    const title = element("b"), status = element("small", { className: "status" }), bell = element("span");
    const name = () => linesOf(note.text)[0] ?? demo.ui.empty;
    const showDate = () => bell.replaceChildren(...(note.date ? [button(element("span", { className: "when" }, icon("bell"), dayAndHour(note.date), icon("close")), fill(demo.ui.remove, demo.ui.reminder), () => { note.date = undefined; showDate(); refresh(); })] : []));
    const area = markdownArea(note, () => {
      title.textContent = name();
      status.textContent = "";
      clearTimeout(saving);
      saving = setTimeout(() => { status.textContent = demo.ui.saved; refresh(); }, 700);
    });
    title.textContent = name();
    showDate();
    const pdf = button(icon("pdf"), demo.ui.pdf, () => {
      const file = { name: `${name()}.pdf`, folder: demo.ui.documentsFolder, kind: "pdf", text: note.text };
      documents = [file, ...documents.filter((other) => other.name !== file.name)];
      say(fill(demo.ui.pdfSaved, file.name, plain(name()).split(/\s+/)[0]));
    });
    pdf.classList.add("round");
    openPage([backButton(demo.ui.backNotes), element("span", { className: "words" }, title), status, bell, pdf, button("Esc", demo.ui.backNotes, back)], element("div", { className: "m-note" }, area));
    if (takesFocus && !isTouch) {
      area.focus({ preventScroll: true });
      getSelection().selectAllChildren(area);
      getSelection().collapseToEnd();
    }
  }

  function openFile(file, isKept) {
    opened = { file };
    const outside = () => { back(); say(fill(demo.opens, file.name)); };
    opened.outside = outside;
    openPage([backButton(demo.ui.backResults), element("span", { className: "words" }, element("b", { textContent: file.name }), element("small", { textContent: file.folder })), button(demo.ui.open, `${demo.ui.open} ⌘L`, outside), button("Esc", demo.ui.backResults, back)], drawFile(file), isKept);
    capsule.focus({ preventScroll: true });
  }

  function backButton(words) {
    const node = element("button", { type: "button", className: "back" }, badge("back", "sun"));
    node.setAttribute("aria-label", words);
    node.addEventListener("click", back);
    return node;
  }

  /* Keys */

  capsule.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const isCommand = event.metaKey || event.ctrlKey, row = rows[selected], act = (work) => { event.preventDefault(); event.stopPropagation(); work(); };
    if (opened) {
      if (event.key === "Escape") return act(back);
      if (!opened.file) return;
      const files = rows.filter((other) => other.file && other.file.kind !== "folder"), sheet = page.querySelector(".sheet");
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        // The other files can be looked at without going back.
        act(() => {
          const index = files.findIndex((other) => other.file === opened.file), next = files[(index + (event.key === "ArrowDown" ? 1 : -1) + files.length) % files.length];
          if (!next) return;
          selected = rows.indexOf(next);
          openFile(next.file, true);
        });
      } else if (event.key === " " || event.key === "PageDown" || event.key === "PageUp") {
        const isUp = event.key === "PageUp" || event.shiftKey;
        act(() => sheet.scrollBy({ top: sheet.clientHeight * (isUp ? -0.9 : 0.9), behavior: isStill() ? "auto" : "smooth" }));
      } else if (isCommand && event.key.toLowerCase() === "l") act(opened.outside);
      return;
    }
    if (event.target !== input || !rows.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      act(() => {
        if (askedAt) { askedAt = 0; show(); }
        select((selected + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
      });
    } else if (event.key === "Enter") act(() => { if (!event.repeat || !askedAt) row.open(isCommand); });
    else if (event.key === "Backspace" && isCommand && row.remove) act(() => { row.remove(); refresh(); });
    else if (row.isMusic && (event.key === "ArrowLeft" || event.key === "ArrowRight") && !event.shiftKey && !event.altKey) {
      const step = event.key === "ArrowRight" ? 1 : -1;
      act(() => (isCommand ? moveSong(step * 10) : changeSong(step)));
    }
  });
  input.addEventListener("input", () => { selected = 0; askedAt = 0; rows = []; show(); });

  const own = {
    input, write, show, back,
    /** As when the page opens, in the language of the visitor. */
    reset() {
      if (opened) { opened = null; capsule.classList.remove("wide"); page.replaceChildren(); }
      input.value = start;
      askedAt = 0;
      rows = [];
      show();
      if (opensNote) openNote(notes[0], false);
    },
  };
  capsules.push(own);
  return own;
}

/* Music: three old pieces that belong to everybody. Nothing sounds, but the time goes on. */

const SONGS = [314, 211, 197];
const isMusic = (text) => ["music", "musica"].includes(plain(text));
const songPosition = () => Math.min(SONGS[music.index], music.position + (music.isPlaying ? (Date.now() - music.time) / 1000 : 0));
function moveSong(seconds) {
  music.position = Math.max(0, Math.min(SONGS[music.index], songPosition() + seconds));
  music.time = Date.now();
  refresh();
}
function playMusic() {
  music.position = songPosition();
  music.time = Date.now();
  music.isPlaying = !music.isPlaying;
  refresh();
}
function changeSong(step) {
  Object.assign(music, { index: (music.index + step + SONGS.length) % SONGS.length, position: 0, time: Date.now() });
  refresh();
}

/* Timers and reminders ring in a capsule at the top of the page, as on the Mac */

let lastId = 0;
const newId = () => ++lastId;

/** One that keeps the Mac awake takes the place of the one before. */
function startTimer(seconds, name, isAwake = false) {
  timers = [...timers.filter((timer) => !isAwake || !timer.isAwake), { id: newId(), name, seconds, isAwake, end: Date.now() + seconds * 1000 }].sort((a, b) => a.end - b.end);
}

function showRinging() {
  $("alert").hidden = !ringing.length;
  $("alert").replaceChildren(...ringing.map((item) => {
    const isNote = Boolean(item.note), end = () => { ringing = ringing.filter((other) => other !== item); showRinging(); refresh(); };
    const again = element("button", { type: "button", className: "soft", textContent: isNote ? demo.ui.later : demo.ui.again });
    const stop = element("button", { type: "button", className: "soft main", textContent: demo.ui.stop });
    again.addEventListener("click", () => {
      if (isNote) item.note.date = new Date(Date.now() + 600000);
      else startTimer(item.seconds, item.name);
      end();
    });
    stop.addEventListener("click", end);
    return element("div", {}, badge(isNote ? "bell" : "timer", "coral"), element("span", { className: "words" }, element("b", { textContent: item.name || demo.timer }), element("small", { textContent: isNote ? `${demo.ui.reminder} · ${item.when}` : `${demo.ui.timeUp} · ${lasting(item.seconds)}` })), again, stop);
  }));
}

setInterval(() => {
  const now = Date.now(), ended = timers.filter((timer) => timer.end <= now), due = notes.filter((note) => note.date && note.date <= now);
  for (const node of document.querySelectorAll("[data-left]")) {
    const timer = timers.find((other) => other.id === Number(node.dataset.left));
    if (timer) node.textContent = clock(secondsLeft(timer));
  }
  for (const node of document.querySelectorAll("[data-timer]")) {
    const timer = timers.find((other) => other.id === Number(node.dataset.timer));
    if (timer) node.style.setProperty("--left", Math.max(0, (timer.end - now) / (timer.seconds * 1000)));
  }
  if (music.isPlaying) {
    if (songPosition() >= SONGS[music.index]) changeSong(1);
    for (const node of document.querySelectorAll("[data-song]")) {
      if (node.className === "bar") node.firstChild.style.width = `${(songPosition() / SONGS[music.index]) * 100}%`;
      else node.textContent = clock(songPosition());
    }
  }
  if (!ended.length && !due.length) return;
  timers = timers.filter((timer) => !ended.includes(timer));
  // What keeps the Mac awake ends without ringing.
  ringing = [...ringing, ...ended.filter((timer) => !timer.isAwake), ...due.map((note) => ({ note, name: readHour(linesOf(note.text)[0] ?? "")?.title || linesOf(note.text)[0], when: dayAndHour(note.date) }))];
  for (const note of due) note.date = undefined;
  showRinging();
  refresh();
}, 250);
