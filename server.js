import { readFileSync } from "node:fs";
import { join } from "node:path";
import express from "express";
import helmet from "helmet";
import { openNotes } from "./notes.js";

const colors = new Set(["sage", "gold", "coral", "blue", "lilac"]);
const site = join(import.meta.dirname, "public");
const page = readFileSync(join(site, "index.html"), "utf8")
  .replace('data-storage="browser"', 'data-storage="server"');

export function createApp(notes) {
  const app = express();
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        "style-src": ["'self'"],
        "frame-ancestors": ["'none'"],
        "upgrade-insecure-requests": null,
      },
    },
    strictTransportSecurity: false, // Local HTTP only.
  }));
  app.use((req, res, next) => {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.get("host") ?? "")) {
      return res.status(403).json({ error: "Use localhost to access this notebook." });
    }
    next();
  });
  app.use("/assets", express.static(join(site, "assets")));
  app.get(["/", "/index.html", "/notes", "/notes.html"], (req, res) => res.send(page));

  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const site = req.get("Sec-Fetch-Site");
    if (site && site !== "same-origin" && site !== "none") {
      return res.status(403).json({ error: "Use the notebook directly." });
    }
    next();
  });
  app.use("/api", express.json({ limit: "256kb", inflate: false }));
  app.get("/api/notes", (req, res) => res.json(notes.list()));

  app.param("id", (req, res, next, id) => {
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
      return res.status(400).json({ error: "Invalid note ID." });
    }
    next();
  });

  function save(req, res) {
    if (!req.is("application/json")) {
      return res.status(415).json({ error: "Send notes as JSON." });
    }
    const { title, text, color = "sage" } = req.body ?? {};
    if (typeof title !== "string" || !title.trim() || title.length > 120 ||
        typeof text !== "string" || !text.trim() || text.length > 40000 ||
        !colors.has(color)) {
      return res.status(400).json({
        error: "Choose a note color and enter a title (1–120 characters) and text (1–40,000 characters).",
      });
    }
    if (!req.params.id) {
      return res.status(201).json(notes.create(title.trim(), text, color));
    }
    const note = notes.update(Number(req.params.id), title.trim(), text, color);
    if (!note) return res.status(404).json({ error: "Note not found. Reload your notebook." });
    res.json(note);
  }

  app.post("/api/notes", save);
  app.put("/api/notes/:id", save);
  app.delete("/api/notes/:id", (req, res) => {
    if (!notes.remove(Number(req.params.id))) {
      return res.status(404).json({ error: "Note not found. Reload your notebook." });
    }
    res.sendStatus(204);
  });
  app.use((req, res) => res.status(404).json({ error: "Not found." }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status >= 400 && error.status < 500) {
      const message = error.status === 413 ? "Note too large." : "Invalid request.";
      return res.status(error.status).json({ error: message });
    }
    console.error("Notebook operation failed:", error.code ?? error.name);
    res.status(500).json({ error: "Could not access notes. Please try again." });
  });
  return app;
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 3000);
  const notes = openNotes(join(import.meta.dirname, "db"));
  createApp(notes).listen(port, "127.0.0.1", (error) => {
    if (error) throw error;
    console.log(`Note Taker is ready at http://127.0.0.1:${port}`);
  });
}
