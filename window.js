/* The windows of the app: the list of the shortcuts, the editor of one, and the settings. The list is shared by
   the quick search and by magic search, and a shortcut made here runs with its hotkey in this page. */

const ACTIONS = {
  app: { icon: "window", color: "sky", title: "a1" }, site: { icon: "link", color: "leaf", title: "a2" },
  file: { icon: "folder", color: "sun", title: "a3" }, group: { icon: "grid", color: "pink", title: "a8" },
  browser: { icon: "globe", color: "sky", title: "a4" }, search: { icon: "search", color: "pink", title: "a7" },
  convert: { icon: "convert", color: "coral", title: "a5" }, music: { icon: "music", color: "leaf", title: "a9" },
  terminal: { icon: "terminal", color: "leaf", title: "a6" },
};
/** The actions that need something to open. The others have a name of their own. */
const NEEDS_TARGET = ["app", "site", "file", "group"];
const WEBSITES = ["swift.org/documentation", "wikipedia.org", "openstreetmap.org"];
/** What a phone, which has no ⌃ and ⌥, can choose with a tap. */
const READY_KEYS = ["⌥ ⌃ K", "⌥ ⌃ J", "⌥ ⌃ P", "⌥ ⌃ 1"];

let shortcuts = [];
let isRecording = false;
const settings = { look: "dark", isAnimated: true, size: 1 };
const appWindows = [];

const isStill = () => calm.matches || !settings.isAnimated;
const wordsFor = (key) => TEXTS[document.documentElement.lang][key];
const labelled = (name, detail) => element("span", { className: "words" }, element("b", { textContent: name }), ...(detail ? [element("small", { textContent: detail })] : []));

function startingShortcuts() {
  const kinds = ["app", "site", "file", "search", "convert", "terminal"];
  return demo.rows.map((name, index) => ({ id: newId(), kind: kinds[index], name, target: ["", WEBSITES[0], ""][index] || name, keys: KEYS[index] }));
}

function showShortcuts() {
  showQuick();
  refresh();
  appWindows.forEach((appWindow) => appWindow.show());
}

/* ⌘Z takes back a deleted shortcut, or a new order */

/** The lists of before, from the oldest. */
const steps = [];
/** The name of the shortcut deleted a moment ago, which the window offers to put back. */
let deleted = "";
let deletedTimer;

function changeShortcuts(next, name = "") {
  steps.push(shortcuts);
  shortcuts = next;
  deleted = name;
  clearTimeout(deletedTimer);
  if (name) deletedTimer = setTimeout(() => { deleted = ""; showShortcuts(); }, 10000);
  showShortcuts();
}

function undoStep() {
  if (!steps.length) return;
  shortcuts = steps.pop();
  deleted = "";
  clearTimeout(deletedTimer);
  showShortcuts();
}

function forgetSteps() {
  steps.length = 0;
  deleted = "";
  clearTimeout(deletedTimer);
}

document.addEventListener("keydown", (event) => {
  const place = document.activeElement;
  // A text has steps of its own.
  if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.key.toLowerCase() !== "z" || !steps.length || isRecording || place.isContentEditable || place.value) return;
  event.preventDefault();
  undoStep();
});

/** What it opens, as written below its name. */
function summary({ kind, target, items }) {
  if (kind === "group") return fill(demo.ui.sumGroup, items.join(", "));
  return NEEDS_TARGET.includes(kind) ? fill({ app: demo.ui.sumApp, site: demo.ui.sumSite, file: demo.ui.sumFile }[kind], target) : "";
}

function runShortcut(shortcut) {
  const goTo = (section, input) => {
    $(section).scrollIntoView();
    if (input && !isTouch) input.focus({ preventScroll: true });
  };
  switch (shortcut.kind) {
    case "search": return goTo("search", finder.input);
    case "music": finder.back(); finder.write(demo.ui.musicWord); return goTo("search", finder.input);
    case "convert": return goTo("convert");
    case "terminal": return goTo("terminal", $("shell-input"));
    case "browser": return say(fill(demo.opens, demo.ui.browser));
    case "group": return say(fill(demo.opens, shortcut.items.join(", ")));
    default: return say(fill(demo.opens, shortcut.target));
  }
}

/** "⌃ ⌥ K", in the order of the app. The text is empty until there are a modifier and a key. */
function keysOf(event) {
  const held = [[event.metaKey, "⌘"], [event.altKey, "⌥"], [event.ctrlKey, "⌃"], [event.shiftKey, "⇧"]].filter(([isDown]) => isDown).map(([, sign]) => sign);
  const { code = "", key = "" } = event;
  const names = { Space: wordsFor("space"), ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Enter: "↩", Tab: "⇥", Backspace: "⌫" };
  const isFunction = /^F\d+$/.test(code);
  // ⌥ writes other signs, so the letter comes from the key itself.
  const name = /^Key[A-Z]$/.test(code) ? (!event.altKey && /^[a-z]$/i.test(key) ? key.toUpperCase() : code[3]) : /^Digit\d$/.test(code) ? code[5] : isFunction ? code : names[code];
  const isEnough = held.length > 0 && (isFunction || held.join() !== "⇧");
  return { held: held.join(" "), text: isEnough && name ? [...held, name].join(" ") : "" };
}

document.addEventListener("keydown", (event) => {
  if (isRecording || event.repeat) return;
  const { text } = keysOf(event), shortcut = text && shortcuts.find((other) => other.isOwn && other.keys === text);
  if (!shortcut) return;
  event.preventDefault();
  for (const row of document.querySelectorAll(`[data-shortcut="${shortcut.id}"]`)) {
    row.classList.remove("hit");
    void row.offsetWidth;
    row.classList.add("hit");
  }
  runShortcut(shortcut);
});

function roundButton(name, words, act, className = "quiet") {
  const button = element("button", { type: "button", className: `round ${className}`, title: words }, icon(name));
  button.setAttribute("aria-label", words);
  button.addEventListener("click", act);
  return button;
}

function titlebar(title) {
  return element("div", { className: "titlebar" }, element("i"), element("i"), element("i"), element("b", { textContent: title }));
}

/* The list */

function shortcutsWindow(root) {
  let query = "", isByName = false, deleting = null, sheet = null;
  root.classList.add("mac", "window");
  root.dataset.color = "sky";

  const list = element("ul", { className: "window-list" });
  const input = element("input", { type: "text", autocomplete: "off", spellcheck: false });
  input.addEventListener("input", () => { query = plain(input.value.trim()); showList(); });

  function show() {
    if (sheet) return sheet.show();
    input.placeholder = demo.ui.searchShortcuts;
    input.setAttribute("aria-label", demo.ui.searchShortcuts);
    const bar = element("div", { className: "window-row bar" }, badge("search", "pink"), input,
      roundButton("sort", demo.ui.sort, () => { isByName = !isByName; showList(); }),
      roundButton("gear", demo.ui.settings, () => $("looks").scrollIntoView()),
      roundButton("plus", demo.ui.newShortcut, () => edit(), "main"));
    const hadFocus = document.activeElement === input;
    root.replaceChildren(titlebar(demo.ui.shortcutsTitle), bar, list, ...(deleted ? [undoBar()] : []));
    root.dataset.color = "sky";
    if (hadFocus) input.focus({ preventScroll: true });
    showList();
  }

  function undoBar() {
    const button = element("button", { type: "button", className: "soft", textContent: demo.ui.undo, title: "⌘Z" });
    button.addEventListener("click", undoStep);
    const node = element("div", { className: "window-row undo-bar" }, badge("trash", "coral"), labelled(fill(demo.ui.deleted, deleted)), button);
    node.setAttribute("role", "status");
    return node;
  }

  /** The row follows the pointer, and the others leave it room. A finger scrolls the page instead. */
  function drag(event, row, found) {
    if (event.pointerType === "touch" || event.button || query || deleting || event.target.closest(".round")) return;
    const all = [...list.children], from = all.indexOf(row), step = all.length > 1 ? all[1].offsetTop - all[0].offsetTop : 0;
    let to = from, distance = 0, isHeld = false;
    const move = (next) => {
      distance = Math.max(-from * step, Math.min((all.length - 1 - from) * step, next.clientY - event.clientY));
      if (!isHeld && Math.abs(distance) < 5) return;
      isHeld = true;
      list.classList.add("dragging");
      row.classList.add("held");
      to = from + Math.round(distance / step);
      all.forEach((other, index) => {
        const shift = index === from ? distance : index > from && index <= to ? -step : index < from && index >= to ? step : 0;
        other.style.transform = shift ? `translateY(${shift}px)` : "";
      });
    };
    const end = (last) => {
      for (const [type, act] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) document.removeEventListener(type, act);
      if (!isHeld) return;
      // Letting go is not a click on the shortcut.
      const stop = (click) => { click.preventDefault(); click.stopPropagation(); };
      list.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => list.removeEventListener("click", stop, { capture: true }));
      list.classList.remove("dragging");
      if (last.type === "pointercancel" || to === from) return showList();
      const next = [...found], rest = distance - (to - from) * step;
      next.splice(to, 0, ...next.splice(from, 1));
      isByName = false;
      changeShortcuts(next);
      if (!isStill()) list.children[to].animate([{ transform: `translateY(${rest}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" });
    };
    for (const [type, act] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) document.addEventListener(type, act);
  }

  function showList() {
    const found = shortcuts.filter((shortcut) => plain(`${shortcut.name} ${summary(shortcut)}`).includes(query));
    if (isByName) found.sort((a, b) => a.name.localeCompare(b.name));
    list.replaceChildren(...found.map((shortcut) => {
      const { icon: name, color } = ACTIONS[shortcut.kind];
      const run = element("button", { type: "button", className: "run" }, badge(name, color), labelled(shortcut.name, summary(shortcut)));
      run.addEventListener("click", () => runShortcut(shortcut));
      const soft = (text, act, className = "") => {
        const button = element("button", { type: "button", className: `soft ${className}`, textContent: text });
        button.addEventListener("click", act);
        return button;
      };
      const tools = deleting === shortcut
        ? [soft(demo.ui.cancel, () => { deleting = null; showList(); }), soft(demo.ui.delete, () => { deleting = null; changeShortcuts(shortcuts.filter((other) => other !== shortcut), shortcut.name); }, "main")]
        : [element("kbd", { textContent: shortcut.keys }), roundButton("pencil", `${demo.ui.edit}: ${shortcut.name}`, () => edit(shortcut.kind, shortcut)), roundButton("trash", `${demo.ui.delete}: ${shortcut.name}`, () => { deleting = shortcut; showList(); })];
      const row = element("li", { className: "window-row" }, run, ...tools);
      row.dataset.shortcut = shortcut.id;
      row.addEventListener("pointerdown", (event) => drag(event, row, found));
      return row;
    }));
    if (!found.length) list.append(element("li", { className: "nothing", textContent: demo.none }));
  }

  function edit(kind = "app", existing) {
    sheet = editorSheet(kind, existing, (saved) => {
      sheet = null;
      markActions(null);
      show();
      if (!saved) return;
      forgetSteps();
      showShortcuts();
      list.querySelector(`[data-shortcut="${saved.id}"]`)?.classList.add("hit");
      if (!isTouch) say(fill(demo.ui.ready, saved.keys));
    });
    root.replaceChildren(sheet.node);
    root.dataset.color = "sun";
    sheet.show();
    // The editor is taller than the list: its last buttons must be in sight.
    root.scrollIntoView({ block: "nearest" });
  }

  const own = {
    show,
    edit(kind) { if (sheet) sheet.choose(kind); else edit(kind); },
    reset() { sheet = null; deleting = null; query = input.value = ""; markActions(null); show(); },
  };
  appWindows.push(own);
  return own;
}

/** The big list beside the window shows which action is being edited. */
function markActions(kind) {
  for (const button of document.querySelectorAll("[data-kind]")) button.setAttribute("aria-pressed", String(button.dataset.kind === kind));
}

/* The editor */

function editorSheet(kind, existing, close) {
  const model = { kind, name: existing?.name ?? "", target: existing?.target ?? "", items: [...(existing?.items ?? [])], keys: existing?.keys ?? READY_KEYS.find((keys) => !shortcuts.some((other) => other.keys === keys)) ?? "⌥ ⌃ L" };
  const node = element("form", { className: "editor" });
  const isFixed = () => !NEEDS_TARGET.includes(model.kind);
  const hasTarget = () => (model.kind === "group" ? model.items.length > 0 : model.kind === "site" ? /^(https?:\/\/)?[^\s/]+\.[^\s/]+/.test(model.target.trim()) : Boolean(model.target));
  const isTaken = () => shortcuts.some((other) => other !== existing && other.keys === model.keys);
  const canSave = () => !isTaken() && (isFixed() || (model.name.trim() && hasTarget()));

  const title = element("h3"), nameLabel = element("span"), name = element("input", { type: "text", autocomplete: "off", spellcheck: false, maxLength: 60 });
  const nameRow = element("label", { className: "window-row field" }, nameLabel, name);
  const actionLabel = element("h4"), choices = element("div", { className: "choices" }), target = element("div", { className: "target" });
  const keysLabel = element("span"), keys = element("button", { type: "button", className: "soft keys-button" }), keysRow = element("div", { className: "window-row field" }, keysLabel, keys);
  const hint = element("p", { className: "hint" });
  const cancel = element("button", { type: "button", className: "soft" }), save = element("button", { type: "submit", className: "soft main" });
  node.append(title, nameRow, actionLabel, choices, target, keysRow, hint, element("div", { className: "editor-end" }, cancel, save));

  name.addEventListener("input", () => { model.name = name.value; update(); });
  cancel.addEventListener("click", () => end());
  node.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!canSave()) return;
    const saved = { id: existing?.id ?? newId(), kind: model.kind, name: isFixed() ? wordsFor(ACTIONS[model.kind].title) : model.name.trim(), target: model.target.trim(), items: model.items, keys: model.keys, isOwn: existing?.isOwn || existing?.keys !== model.keys };
    shortcuts = existing ? shortcuts.map((other) => (other === existing ? saved : other)) : [saved, ...shortcuts];
    end(saved);
  });
  node.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !isRecording) { event.stopPropagation(); end(); }
  });

  function end(saved) {
    stopRecording();
    close(saved);
  }

  /* The hotkey: every key goes to it until there is a combination */

  function record(event) {
    event.preventDefault();
    event.stopPropagation();
    if (event.type === "keydown" && event.key === "Escape") return stopRecording();
    const { held, text } = keysOf(event);
    if (event.type === "keydown" && text) {
      model.keys = text;
      return stopRecording();
    }
    keys.textContent = held || demo.ui.pressKeys;
  }
  function stopRecording() {
    if (!isRecording) return;
    isRecording = false;
    for (const type of ["keydown", "keyup"]) document.removeEventListener(type, record, true);
    keys.classList.remove("recording");
    update();
  }
  keys.addEventListener("click", () => {
    if (isTouch) {
      model.keys = READY_KEYS[(READY_KEYS.indexOf(model.keys) + 1) % READY_KEYS.length];
      return update();
    }
    if (isRecording) return stopRecording();
    isRecording = true;
    for (const type of ["keydown", "keyup"]) document.addEventListener(type, record, true);
    keys.classList.add("recording");
    keys.textContent = demo.ui.pressKeys;
  });
  keys.addEventListener("blur", stopRecording);

  /* What to open */

  function picker(label, options) {
    const select = element("select", {}, ...options.map((value) => element("option", { value, textContent: value })));
    if (!options.includes(model.target)) model.target = options[0];
    select.value = model.target;
    select.addEventListener("change", () => { suggestName(select.value); model.target = select.value; update(); });
    suggestName(model.target);
    return element("label", { className: "window-row field" }, element("span", { textContent: label }), select);
  }
  /** The name follows what is chosen until the visitor writes another one. */
  function suggestName(value) {
    if (model.name && model.name !== model.suggested) return;
    model.suggested = model.name = name.value = value.replace(/\.\w+$/, "");
  }

  function showTarget() {
    if (isFixed()) return target.replaceChildren(element("p", { className: "hint", textContent: demo.ui.hints[model.kind] ?? "" }));
    if (model.kind === "app") return target.replaceChildren(picker(demo.ui.appField, demo.apps));
    if (model.kind === "file") return target.replaceChildren(picker(demo.ui.fileField, documents.map((file) => file.name)));
    if (model.kind === "site") {
      const input = element("input", { type: "text", inputMode: "url", autocomplete: "off", spellcheck: false, placeholder: "example.com", value: model.target });
      input.autocapitalize = "off";
      input.addEventListener("input", () => { model.target = input.value; update(); });
      return target.replaceChildren(element("label", { className: "window-row field" }, element("span", { textContent: demo.ui.webField }), input));
    }
    const add = (label, options) => {
      const button = element("button", { type: "button", className: "soft", textContent: label });
      button.addEventListener("click", () => {
        const next = options.find((option) => !model.items.includes(option));
        if (next) model.items.push(next);
        showTarget();
        update();
      });
      return button;
    };
    const items = model.items.map((item) => {
      const from = WEBSITES.includes(item) ? "site" : demo.apps.includes(item) ? "app" : "file";
      return element("li", {}, badge(ACTIONS[from].icon, ACTIONS[from].color), labelled(item), roundButton("close", fill(demo.ui.remove, item), () => { model.items = model.items.filter((other) => other !== item); showTarget(); update(); }));
    });
    target.replaceChildren(...(items.length ? [element("ul", { className: "things" }, ...items)] : []), element("div", { className: "window-row field" }, element("span", { textContent: demo.ui.add }),
      add(demo.ui.kindApp, ["Mail", ...demo.apps]), add(demo.ui.kindSite, WEBSITES), add(demo.ui.kindFile, documents.map((file) => file.name))));
  }

  function choose(kind) {
    model.kind = kind;
    model.target = "";
    if (model.name === model.suggested) model.name = "";
    show();
  }

  function update() {
    name.value = isFixed() ? wordsFor(ACTIONS[model.kind].title) : model.name;
    name.disabled = isFixed();
    if (!isRecording) keys.textContent = model.keys;
    hint.textContent = isTaken() ? demo.ui.taken : demo.ui.keysWork;
    hint.classList.toggle("warning", isTaken());
    save.disabled = !canSave();
  }

  function show() {
    title.textContent = existing ? demo.ui.editShortcut : demo.ui.newShortcut;
    nameLabel.textContent = demo.ui.name;
    actionLabel.textContent = demo.ui.action;
    keysLabel.textContent = demo.ui.hotkey;
    cancel.textContent = demo.ui.cancel;
    save.textContent = existing ? demo.ui.save : demo.ui.create;
    choices.replaceChildren(...Object.entries(ACTIONS).map(([kind, action]) => {
      const button = element("button", { type: "button", className: "window-row" }, badge(action.icon, action.color), labelled(wordsFor(action.title)));
      button.setAttribute("aria-pressed", String(kind === model.kind));
      button.addEventListener("click", () => { choose(kind); choices.querySelector("[aria-pressed=true]").focus({ preventScroll: true }); });
      return button;
    }));
    markActions(model.kind);
    showTarget();
    update();
  }
  return { node, show, choose };
}

/* The settings */

const LOOKS = ["dark", "icons", "windows"];

function applySettings() {
  const page = document.documentElement;
  page.dataset.look = settings.look;
  page.toggleAttribute("data-still", !settings.isAnimated);
  page.style.setProperty("--size", settings.size);
}

let previewTimer;
/** While the slider moves, a capsule shows the size, as in the app. */
function previewSize() {
  const capsule = $("size-preview");
  capsule.replaceChildren(element("div", { className: "m-field" }, badge("search", "pink"), element("span", { className: "words" }, element("b", { textContent: demo.quickHint }))),
    element("ul", { className: "m-rows" }, ...shortcuts.slice(0, 2).map((shortcut, index) => {
      const row = element("li", {}, badge(ACTIONS[shortcut.kind].icon, ACTIONS[shortcut.kind].color), labelled(shortcut.name), element("kbd", { textContent: shortcut.keys }));
      row.setAttribute("aria-selected", String(!index));
      return row;
    })));
  // Away from the slider, which it would cover.
  capsule.classList.toggle("above", $("size-slider").getBoundingClientRect().top > innerHeight / 2);
  capsule.classList.add("shown");
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => capsule.classList.remove("shown"), 1600);
}

function settingsWindow(root) {
  root.classList.add("mac", "window", "settings");
  root.dataset.color = "pink";
  const row = (name, color, title, detail, ...controls) => element("div", { className: "window-row setting" }, badge(name, color), labelled(title, detail), ...controls);
  appWindows.push({
    reset() { this.show(); },
    show() {
      const look = element("select", { id: "look-select" }, ...LOOKS.map((value, index) => element("option", { value, textContent: demo.looks[index] })));
      look.value = settings.look;
      look.setAttribute("aria-label", demo.ui.colors);
      look.addEventListener("change", () => { settings.look = look.value; applySettings(); });
      const motion = element("button", { type: "button", className: "switch", id: "motion-switch" }, element("i"));
      motion.setAttribute("role", "switch");
      motion.setAttribute("aria-label", demo.ui.motion);
      motion.setAttribute("aria-checked", String(settings.isAnimated));
      motion.addEventListener("click", () => { settings.isAnimated = !settings.isAnimated; motion.setAttribute("aria-checked", String(settings.isAnimated)); applySettings(); });
      const percent = () => `${Math.round(settings.size * 100)}%`;
      const slider = element("input", { type: "range", id: "size-slider", min: "0.8", max: "2", step: "0.1", value: settings.size }), amount = element("output", { textContent: percent() });
      slider.setAttribute("aria-label", demo.ui.size);
      slider.addEventListener("input", () => { settings.size = Number(slider.value); amount.textContent = percent(); applySettings(); previewSize(); });
      root.replaceChildren(titlebar(demo.ui.appearance),
        row("palette", "pink", demo.ui.colors, demo.ui.colorsText, look),
        row("sparkles", "sun", demo.ui.motion, demo.ui.motionText, motion),
        row("resize", "sky", demo.ui.size, demo.ui.sizeText, element("div", { className: "slider" }, slider, amount)));
    },
  });
}

/* The page starts when everything is here */

const finder = magicCapsule($("finder-stage"), { id: "finder", label: "finder", start: "?" });
const noteCapsule = magicCapsule($("note-stage"), { id: "note", label: "notes", start: '"', opensNote: true });
const mainWindow = shortcutsWindow($("window"));
shortcutsWindow($("window-looks"));
settingsWindow($("settings"));
applySettings();

for (const button of document.querySelectorAll("[data-kind]")) {
  button.addEventListener("click", () => {
    mainWindow.edit(button.dataset.kind);
    $("window").scrollIntoView({ block: "nearest" });
  });
}
start();
