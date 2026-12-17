# Note Taker

A single-user notebook with search, color labels, light and dark modes, and a responsive editor. Originally built for the University of Sydney coding bootcamp.

![Note Taker showing a mountain trip note and searchable sidebar](preview.png)

## Try it without installing anything

[Open the live browser demo](https://mohammad-pishdar.github.io/Note-Taker/).

Download and unzip the repository, then open `public/index.html` in a modern browser. Enter a title and some text, choose a color and select **Save note**. Select any saved note to edit it. Use **Ctrl/Cmd + S** to save and **/** outside the editor to search.

The static version uses browser storage. It does not sync with the server or other devices. Local file storage varies by browser, and clearing site data removes notes. Use sample content, not sensitive information.

## Run the full app

Install Node.js 24 LTS (24.2 or newer) or 26. From the repository directory:

```sh
npm ci
npm start
```

Open <http://127.0.0.1:3000>. Set `PORT` to change the port. Express listens on the loopback interface only. This is a local app without accounts or access controls, not a shared web service.

The local app stores notes in `db/notes.sqlite` using Node's built-in SQLite. No database installation or API key is required. Stop the server before copying the database for backup. The file is excluded from Git.

**Upgrading from the original version:** Back up `db/db.json` before starting. The first database initialization imports the array of notes in one transaction, assigns new IDs and leaves the JSON file untouched. If the import fails, fix the JSON and restart. Do not commit personal notes in the legacy file.

## Publish the browser version

In **Settings → Pages**, select **GitHub Actions** as the source. The **Publish browser notebook** workflow uploads only `public/` when the site changes on `master`. To deploy manually after enabling Pages, run it from **Actions** on `master` and open the deployment URL. The SQLite database and API are not published.

## Development

Run `npm test` to exercise the HTTP API with temporary databases, including restart persistence, duplicate titles and legacy imports. CI runs on Node 24 and 26 and checks production dependencies. Dependabot checks npm packages and GitHub Actions weekly.

[MIT License](LICENSE)
