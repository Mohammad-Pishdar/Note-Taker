"use strict";

const editor = document.querySelector("#editor");
const title = document.querySelector("#title");
const text = document.querySelector("#text");
const save = document.querySelector("#save");
const remove = document.querySelector("#delete");
const search = document.querySelector("#search");
const list = document.querySelector("#list");
const message = document.querySelector("#status");
const theme = document.querySelector("#theme");
const newNote = document.querySelector("#new");
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

async function request(path = "", method = "GET", body) {
  const response = await fetch(`/api/notes${path}`, {
    method,
    headers: body && { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not access the notebook.");
  return data;
}

const server = {
  list: () => request(),
  save: (id, note) => id ? request(`/${id}`, "PUT", note) : request("", "POST", note),
  remove: (id) => request(`/${id}`, "DELETE"),
};

// Static hosting has no API. Store each note separately so saving one never rewrites the others.
const prefix = "note-taker:note:";
const browser = {
  list() {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => JSON.parse(localStorage.getItem(key)))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  },
  save(id, note) {
    const saved = { ...note, id: id ?? crypto.randomUUID(), updatedAt: Date.now() };
    localStorage.setItem(prefix + saved.id, JSON.stringify(saved));
    return saved;
  },
  remove(id) {
    localStorage.removeItem(prefix + id);
  },
};

const storage = document.documentElement.dataset.storage === "server" ? server : browser;
if (storage === server) document.querySelector("#location").textContent = "Stored in local SQLite";

let notes = [];
let current = null;
let busy = false;

function dirty() {
  return title.value !== (current?.title ?? "") || text.value !== (current?.text ?? "") ||
    editor.elements.color.value !== (current?.color ?? "sage");
}

function updateEditor() {
  const count = text.value.match(/\S+/g)?.length ?? 0;
  document.querySelector("#words").textContent = `${count} ${count === 1 ? "word" : "words"}`;
  const changed = dirty();
  save.disabled = busy || !changed || !title.value.trim() || !text.value.trim();
  remove.hidden = !current;
  message.classList.remove("error");
  message.textContent = changed ? "Unsaved changes" :
    current ? `Saved ${date.format(current.updatedAt)}` : "Add a title and text to save";
}

function showNotes() {
  const query = search.value.trim().toLowerCase();
  const matches = notes.filter((note) =>
    !query || note.title.toLowerCase().includes(query) || note.text.toLowerCase().includes(query));
  document.querySelector("#count").textContent = matches.length;
  list.replaceChildren();
  if (!matches.length) {
    const hint = document.createElement("p");
    hint.textContent = query ? "No matching notes." : "Your saved notes will appear here.";
    list.append(hint);
  }
  for (const note of matches) {
    const button = document.createElement("button");
    button.dataset.color = note.color;
    button.setAttribute("aria-current", String(note.id === current?.id));
    const heading = document.createElement("strong");
    heading.textContent = note.title;
    const preview = document.createElement("span");
    preview.textContent = note.text.slice(0, 150);
    const time = document.createElement("time");
    time.dateTime = new Date(note.updatedAt).toISOString();
    time.textContent = date.format(note.updatedAt);
    button.append(heading, preview, time);
    button.addEventListener("click", () => switchNote(note));
    list.append(button);
  }
}

function openNote(note) {
  current = note;
  title.value = note?.title ?? "";
  text.value = note?.text ?? "";
  editor.elements.color.value = note?.color ?? "sage";
  updateEditor();
  showNotes();
}

function switchNote(note) {
  if (busy || (dirty() && !confirm("Discard unsaved changes?"))) return;
  openNote(note);
  if (matchMedia("(max-width: 800px)").matches) window.scrollTo(0, 0);
  title.focus({ preventScroll: true });
}

function setBusy(value) {
  busy = value;
  newNote.disabled = value;
  for (const control of editor.elements) control.disabled = value;
  if (!value) updateEditor();
}

async function run(label, operation) {
  setBusy(true);
  message.classList.remove("error");
  message.textContent = label;
  try {
    await operation();
    setBusy(false);
  } catch (error) {
    setBusy(false);
    message.classList.add("error");
    message.textContent = `${label.replace("…", "")} failed: ${error.message}`;
  }
}

editor.addEventListener("input", updateEditor);
search.addEventListener("input", showNotes);
newNote.addEventListener("click", () => switchNote(null));
editor.addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy || save.disabled) return;
  const draft = { title: title.value.trim(), text: text.value, color: editor.elements.color.value };
  run("Saving…", async () => {
    const saved = await storage.save(current?.id, draft);
    notes = [saved, ...notes.filter((note) => note.id !== saved.id)];
    search.value = "";
    openNote(saved);
    list.scrollTop = 0;
  });
});

remove.addEventListener("click", () => {
  if (!current || busy || !confirm("Permanently delete this note and any unsaved edits?")) return;
  run("Deleting…", async () => {
    await storage.remove(current.id);
    notes = notes.filter((note) => note.id !== current.id);
    search.value = "";
    openNote(notes[0] ?? null);
  });
});

window.addEventListener("beforeunload", (event) => {
  if (dirty()) event.preventDefault();
});
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    if (!save.disabled) editor.requestSubmit();
  }
  if (event.key === "/" && !event.target.matches("input, textarea")) {
    event.preventDefault();
    search.focus();
  }
});

function setTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  theme.setAttribute("aria-pressed", String(dark));
}
setTheme(matchMedia("(prefers-color-scheme: dark)").matches);
theme.addEventListener("click", () => setTheme(!document.documentElement.classList.contains("dark")));

async function load() {
  setBusy(true);
  try {
    notes = await storage.list();
    openNote(notes[0] ?? null);
  } catch (error) {
    message.classList.add("error");
    message.textContent = `Could not load notes. Reload to retry. ${error.message}`;
    return;
  }
  setBusy(false);
}

load();
