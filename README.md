# QOwnNotes for Nextcloud

[Nextcloud App Store](https://apps.nextcloud.com/apps/qownnotes) |
[Changelog](CHANGELOG.md) |
[Issues](https://github.com/qownnotes/qownnotes-nextcloud/issues) |
[API documentation](docs/api/README.md) |
[Migration guide](docs/migration.md)

QOwnNotes for Nextcloud lets you view and edit the notes of your [QOwnNotes](https://www.qownnotes.org) note folder in the Nextcloud web interface, including note subfolders and the tags stored in the note folder's `notes.sqlite`.

It also provides the server APIs for the [QOwnNotes desktop app](https://www.qownnotes.org) (note versions and trash) and the [QOwnNotes Android app](https://github.com/qownnotes/qownnotes-android) (a Nextcloud Notes API compatible note API), and replaces the QOwnNotesAPI app and, for QOwnNotes Android, the Nextcloud Notes app.

![Markdown editor with note subfolders and tags](docs/screenshots/editor.png)

## Features

- Notes stay plain Markdown files in your Nextcloud, organized in note subfolders like in QOwnNotes Desktop
- Tags with hierarchy and colors, read from and written to the note folder's `notes.sqlite`, so they are the same in QOwnNotes Desktop, Android and on the web ([details](docs/notes-sqlite.md))
- Web interface with note list, subfolder tree, tag tree and filters, Markdown editor with preview, conflict handling, versions and deleted notes
- Bookmarks dialog to search, filter, edit and delete the bookmarks of your bookmark notes, like in QOwnNotes Desktop and Android ([details](#bookmarks))
- Dashboard widget, unified search (also by tags), link previews and "Open in QOwnNotes" in the Files app
- [Notes API 1.4](docs/api/notes-api.md) for QOwnNotes Android and the [QOwnNotes API](docs/api/qownnotes-api.md) for QOwnNotes Desktop and Android
- API-only mode: administrators can disable the web interface and only provide the APIs

Requirements: Nextcloud 32 to 35, PHP 8.2 to 8.5, and the PHP extension `pdo_sqlite` for tags.

## Installation

Install **QOwnNotes** from the [Nextcloud App Store](https://apps.nextcloud.com/apps/qownnotes) (**Office & text**), or run:

```bash
occ app:install qownnotes
```

Users who switch from the QOwnNotesAPI or Nextcloud Notes app should read the [migration guide](docs/migration.md).

### From the git repository

```bash
git clone https://github.com/qownnotes/qownnotes-nextcloud.git apps/qownnotes
cd apps/qownnotes
npm ci && npm run build
occ app:enable qownnotes
```

## Markdown editor

Edit mode highlights headings, inline formatting, links, task checkboxes, Markdown markers and comments.
Fenced code blocks with a language label (for example, `js`, `python` or `php`) also get syntax highlighting in the editor and the preview, with colors for light and dark themes; language support is loaded on demand.

Press **Ctrl+F** to search in the note: Enter and Shift+Enter jump between the matches, the buttons in the search field match case, whole words or regular expressions, and the arrow on the left shows the replace field.

Press **Ctrl+L** (**Cmd+L** on macOS) in the editor, or choose **Insert link** in the note actions, to open the link dialog.
The **Web link** tab fetches the page title automatically when the link text is empty; **Fetch title** fetches it again.
You can edit the link text or enter it yourself if fetching fails. Selected text becomes the link text, or the URL if it is a web address.
When opening the **Web link** tab, clipboard text fills an empty URL field if the browser allows clipboard access. Press **Escape** to close the dialog and return to the editor.
The **Link to note** tab searches all note subfolders and inserts a relative file link compatible with QOwnNotes Desktop.
Press **Ctrl+Shift+L** (**Cmd+Shift+L** on macOS) to open that tab directly.
The **Link to note** action in the note's **…** menu opens that tab too.
Inserting replaces the selection and can be undone like a normal edit. Title fetching only accesses public HTTP(S) pages, without forwarding your session credentials.

Press **Ctrl+Space** with the cursor on a task line to check or uncheck its checkbox (`- [ ]` / `- [x]`).
This also works for nested tasks and tasks in blockquotes or numbered lists, and can be undone like a normal edit.

Like in QOwnNotes Desktop, hold **Ctrl** (**Cmd** on macOS) and click a link, or press **Ctrl+Space** with the cursor on it, to follow it; in the preview, a normal click is enough.
Links to other notes like `[TODO](TODO.md#todo)` or `<Journal.md>` open the note, relative to the subfolder of the current note.
The fragment jumps to a heading, either as URL-encoded heading text (`#My%20heading`) or as anchor (`#my-heading`), also within the same note (`[Back to the top](#title)`).
Links to other files, like `[Audio recording](attachments/audio.m4a)`, and web pages open in a new browser tab.

## Live preview

The Markdown preview appears beside the editor by default and updates as you type, without waiting for autosave.
On narrow screens, it appears below the editor. Use the **Preview** button to hide or show it.
To switch between the editor and a full-width preview instead, turn off **Show preview beside the editor** in **QOwnNotes settings → Editor**.
The editor and the preview scroll together like in QOwnNotes Desktop, and switching between them keeps the position.
This preference is remembered in the current browser only.

### LaTeX math

Write `$E = mc^2$` for inline math, or put `$$` on separate lines around an equation for display math.
The preview renders formulas locally without sending them to a remote service, and the editor highlights LaTeX syntax.
To show the source instead, turn off **Render LaTeX math in the preview** under **QOwnNotes settings → Editor**.
Unsupported formulas are shown as source.

![LaTeX syntax highlighting in the editor alongside rendered inline and display equations](docs/screenshots/latex-math.png)

### Note embeds

Put `![[Project]]` or `![[Project#Next steps]]` on its own line to show a whole note or a heading and its section in the preview.
Sections include subheadings and stop at the next heading of the same or higher level. Use a path from the note folder
root, such as `![[/Work/Project#Next steps]]`, to distinguish notes with the same name.

Choose **Insert note embed** in the note’s **…** menu to pick a note and optionally a section. The editor stores only the embed
markup. Relative links and images resolve from the source note, and tasks in the embed are read-only.
Click the source link in the preview or **Ctrl-click** (**Cmd-click** on macOS) the markup in the editor to open the source
at the specified heading. Hold **Shift** as well in the editor to open it in a new browser tab.

Embeds are on by default. To disable them in this browser, turn off **Enable note embeds** under **QOwnNotes settings → Editor**.

![A weekly update with note embed markup in the editor and a checklist from another note in the preview](docs/screenshots/note-embeds.png)

## Bookmarks

Click **Bookmarks** at the bottom of the app navigation to see all bookmarks, like the bookmarks that the
[QOwnNotes Web Companion](https://github.com/qownnotes/web-companion) browser extension gets from QOwnNotes Desktop
and the bookmarks of QOwnNotes Android. Bookmarks are list items with a link in notes with the tag `bookmarks` or
with the name `Bookmarks` (in any subfolder):

```markdown
- [QOwnNotes](https://www.qownnotes.org) #notes #app The open source notepad
```

Text after the link becomes the description, and words starting with `#` become the bookmark's tags.
Bookmarks with the same URL are shown once, with the tags and descriptions of all their list items.

Search the bookmarks by name, URL, description or tag, filter them by clicking their tags, open them in a new browser
tab, or open the notes that contain them. **Edit** and **Delete** change every list item of the bookmark in all
bookmark notes; edited bookmarks are written in the format above, keeping the list character and indentation.
Notes that were changed by another client in the meantime are reloaded first, so their changes are kept.

## API-only mode

Disable the web interface in the admin settings (section "QOwnNotes"), or with:

```bash
occ config:app:set qownnotes ui_enabled --value=no
```

The navigation entry, the web interface and all integrations (dashboard, search, link previews, Files action) disappear. The APIs and the capabilities keep working.

Users who only sync with QOwnNotes Desktop or Android can hide the navigation entry for themselves with **Hide QOwnNotes from the app navigation** in the settings of the web interface. The web interface stays available at `/apps/qownnotes/`.

## Documentation

- [API overview](docs/api/README.md): base URL, authentication, capabilities and errors
- [Notes API](docs/api/notes-api.md) and [QOwnNotes API](docs/api/qownnotes-api.md)
- [Tags and `notes.sqlite`](docs/notes-sqlite.md)
- [Migration guide](docs/migration.md)
- [Planning document](docs/plan.md) and [release process](docs/release.md)

## Development

The development environment is provided by [devenv](https://devenv.sh) (`direnv allow` or `devenv shell`).

```bash
composer install
npm ci
npm run build          # build the web interface into js/ (or `npm run watch`)
just lint-php          # syntax, code style, static analysis and unit tests
just lint-js           # ESLint and JavaScript unit tests
just vm-test-version   # NixOS VM test against a single Nextcloud version (default: 34)
just vm-test           # NixOS VM test against all supported Nextcloud versions
just release-check     # validate release metadata and packaging inputs (no credentials needed)
just sign-app          # signed release archive in build/ (see docs/release.md)
just screenshots       # app store and README screenshots in docs/screenshots/ (docker dev server)
```

The VM tests use the git-tracked files, so add new files with `git add` before running them.

A Nextcloud development server with the app is in [docker/](docker/README.md), the Playwright end-to-end tests in [tests/e2e/](tests/e2e/README.md).

## License

AGPL-3.0-or-later, see [COPYING](COPYING).
