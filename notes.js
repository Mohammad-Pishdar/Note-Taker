import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export function openNotes(directory) {
  const db = new DatabaseSync(join(directory, "notes.sqlite"));
  try {
    // Only import once, even if the user later deletes every note.
    if (db.prepare("PRAGMA user_version").get().user_version === 0) {
      db.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          text TEXT NOT NULL,
          color TEXT NOT NULL DEFAULT 'sage',
          updatedAt INTEGER NOT NULL
        ) STRICT;
      `);
      const file = join(directory, "db.json");
      const legacy = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
      if (!Array.isArray(legacy)) throw new Error("Expected an array of notes in db.json");
      const insert = db.prepare("INSERT INTO notes (title, text, updatedAt) VALUES (?, ?, ?)");
      for (const note of legacy) {
        if (typeof note?.title !== "string" || typeof note.text !== "string") {
          throw new Error("Invalid title or text in db.json");
        }
        insert.run(note.title, note.text, Date.now());
      }
      db.exec("PRAGMA user_version = 1; COMMIT");
    }
  } catch (error) {
    db.close(); // Closing rolls back any incomplete import.
    throw error;
  }

  const list = db.prepare("SELECT * FROM notes ORDER BY updatedAt DESC, id DESC");
  const create = db.prepare(`
    INSERT INTO notes (title, text, color, updatedAt) VALUES (?, ?, ?, ?) RETURNING *
  `);
  const update = db.prepare(`
    UPDATE notes SET title = ?, text = ?, color = ?, updatedAt = ? WHERE id = ? RETURNING *
  `);
  const remove = db.prepare("DELETE FROM notes WHERE id = ?");
  return {
    list: () => list.all(),
    create: (title, text, color) => create.get(title, text, color, Date.now()),
    update: (id, title, text, color) => update.get(title, text, color, Date.now(), id),
    remove: (id) => remove.run(id).changes,
    close: () => db.close(),
  };
}
