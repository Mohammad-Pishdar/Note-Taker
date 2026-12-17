import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openNotes } from "../notes.js";
import { createApp } from "../server.js";

function notebook(t) {
  const directory = mkdtempSync(join(tmpdir(), "note-taker-"));
  let server;
  let notes;

  async function stop() {
    if (!server) return;
    server.close();
    await once(server, "close");
    notes.close();
    server = undefined;
  }
  t.after(async () => {
    await stop();
    rmSync(directory, { recursive: true });
  });

  return {
    legacy: (data) => writeFileSync(join(directory, "db.json"), JSON.stringify(data)),
    async start() {
      await stop();
      notes = openNotes(directory);
      server = createApp(notes).listen(0, "127.0.0.1");
      await once(server, "listening");
      const base = `http://127.0.0.1:${server.address().port}/api/notes`;
      return (method = "GET", path = "", body) => fetch(base + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    },
  };
}

test("create, restart, edit and delete one of two notes with the same title", async (t) => {
  const app = notebook(t);
  let api = await app.start();
  const draft = { title: "Packing / list", text: "Hat", color: "blue" };
  const response = await api("POST", "", draft);
  assert.equal(response.status, 201);
  const first = await response.json();
  const second = await (await api("POST", "", { ...draft, text: "Coat" })).json();
  assert.notEqual(first.id, second.id);

  api = await app.start();
  assert.deepEqual(await (await api()).json(), [second, first]);
  const updated = await (await api("PUT", `/${first.id}`, { ...draft, text: "Boots" })).json();
  assert.equal(updated.id, first.id);
  assert.equal(updated.text, "Boots");
  assert.equal((await api("DELETE", `/${second.id}`)).status, 204);
  assert.equal((await api("DELETE", `/${second.id}`)).status, 404);
  api = await app.start();
  assert.deepEqual(await (await api()).json(), [updated]);
});

test("a failed import can be retried and deleted legacy notes stay deleted", async (t) => {
  const app = notebook(t);
  const note = { id: "Old", title: "Old", text: "From JSON" };
  app.legacy([note, { title: "Incomplete" }]);
  await assert.rejects(app.start(), /Invalid title or text/);
  app.legacy([note]);
  let api = await app.start();
  const imported = await (await api()).json();
  assert.equal(imported.length, 1);
  assert.equal(imported[0].text, note.text);
  await api("DELETE", `/${imported[0].id}`);
  api = await app.start();
  assert.deepEqual(await (await api()).json(), []);
});

test("invalid edits and oversized requests leave saved content intact", async (t) => {
  const api = await notebook(t).start();
  const saved = await (await api("POST", "", { title: "Keep", text: "Original" })).json();
  for (const change of [{ title: "   " }, { text: 42 }, { color: "unknown" }, { text: "a".repeat(40001) }]) {
    assert.equal((await api("PUT", `/${saved.id}`, { ...saved, ...change })).status, 400);
  }
  assert.equal((await api("POST", "", { text: "a".repeat(270000) })).status, 413);
  const response = await api();
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), [saved]);
});
