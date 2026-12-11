# QOwnNotes for Nextcloud Changelog

## Unreleased

- Show the live preview beside the editor by default, while keeping saved browser preferences.
- Render inline `$…$` and display `$$…$$` LaTeX math locally in the note preview, and highlight math syntax in the editor
  ([QOwnNotes #529](https://github.com/pbek/QOwnNotes/issues/529)).
- Embed read-only previews of other notes or their heading sections with `![[Note]]` and `![[Note#Heading]]`, or use
  **Insert note embed** in the note actions. Open the source from the preview or with Ctrl-click in the editor
  ([QOwnNotes #3886](https://github.com/pbek/QOwnNotes/issues/3886)).

## 26.12.1

- Hide YAML front matter from the note preview.

## 26.12.0

- Highlight YAML front matter in the note editor instead of treating metadata as Markdown headings.
- Preserve note names when adding YAML front matter. The editor uses the heading below the metadata and repairs a note
  incorrectly named `---` the next time it is edited and saved.

## 26.11.1

- Fix the note folder of the Nextcloud Notes app not being taken over on first use: current versions of the Notes app
  store it in their JSON settings, so users of a localized Notes folder like `Notizen` got a separate `Notes` folder
  ([qownnotes-android#54](https://github.com/qownnotes/qownnotes-android/issues/54))
- Choose the note folder in the settings dialog with the Nextcloud file picker instead of typing its path; the picker
  shows the notes in each folder, so the right one is easy to recognize, and the path can still be typed
  ([qownnotes-android#54](https://github.com/qownnotes/qownnotes-android/issues/54))
- The settings dialog lists other folders that already contain notes, like the localized folder of the Nextcloud
  Notes app or a QOwnNotes Desktop note folder with `notes.sqlite`, and lets you choose one of them; the note folder
  is only changed when you save, and no notes are moved
  ([qownnotes-android#54](https://github.com/qownnotes/qownnotes-android/issues/54))
- If the note folder has no notes but other folders with notes were found, the note list offers to use one of them
  ([qownnotes-android#54](https://github.com/qownnotes/qownnotes-android/issues/54))
- New QOwnNotes extension of the Notes API, `GET settings/note-folder-candidates`, which lists these folders
  ([qownnotes-android#54](https://github.com/qownnotes/qownnotes-android/issues/54))

## 26.11.0

- A **Bookmarks** dialog in the app navigation lists the bookmarks of notes tagged `bookmarks` or named `Bookmarks`,
  like the QOwnNotes Web Companion bookmarks of QOwnNotes Desktop and the bookmarks of QOwnNotes Android
- Bookmarks can be searched and filtered by their tags, opened, edited and deleted; changes are written to all
  bookmark notes that contain the bookmark, in the `- [Name](https://example.com) #tag description` format
- The bookmarks dialog shows the most used tags with their counts, filters by a click on the tags of a bookmark,
  previews the Markdown of edited bookmarks and keeps the list position when Escape returns from editing
- Fix the notes failing to load with "Request failed with status code 423" when the note folder doesn't exist yet,
  because the parallel requests of the web interface all tried to create it

## 26.10.4

- Hide the QOwnNotes navigation entry for users excluded by Nextcloud's app group restrictions
  ([#2](https://github.com/qownnotes/qownnotes-nextcloud/issues/2))

## 26.10.3

- Ctrl+L (Cmd+L on macOS) opens a link dialog with web page title fetching and a searchable **Link to note** tab,
  inserting relative file links compatible with QOwnNotes Desktop
- Ctrl+Shift+L (Cmd+Shift+L on macOS) opens the **Link to note** tab directly
- The link dialog prefills an empty URL from the clipboard when permitted by the browser; Escape closes it immediately
- The note's "…" menu has a **Link to note** action with the same behavior as Ctrl+Shift+L
- Ctrl+Shift+C (Cmd+Shift+C on macOS) inserts inline code within a line or a fenced code block at the start of a line,
  placing the cursor inside; selected text is wrapped in inline code, or a fenced block for multi-line selections
- The note's "…" menu has an **Insert code** action with the same behavior as Ctrl+Shift+C
- Alt+L toggles checkbox list formatting on the current line or selected lines, preserving list markers and indentation
- The note's "…" menu has a translated **Toggle checkbox list item** action with the same behavior as Alt+L

## 26.10.2

- The web interface, admin settings and Nextcloud integrations are translated into German, Simplified Chinese,
  Russian, Italian, Brazilian Portuguese, Polish, French and Spanish, following the user's Nextcloud language
- Notes whose title starts with an emoji, like `# 🛒 Shopping`, show the emoji as icon in the note list instead of
  the note icon, like in QOwnNotes Desktop; the emoji is taken from the headline of the note, so it also works if
  QOwnNotes Desktop removed it from the file name. Sync conflict copies like `TODO (conflicted copy 2026-07-10 070952)`
  are marked with ⚠️. The emoji icons can be turned off in the menu of the note list
- The editor cursor is clearly visible in dark mode

## 26.10.1

- Code blocks are syntax highlighted in the editor and the preview, with colors for light and dark themes;
  in the editor, code blocks are shown in a monospace font on a background like in the preview
- Links to attachments like `[Audio recording](attachments/audio.m4a)` or `[prompt.md](attachments/prompt.md)`
  open in a new browser tab instead of being downloaded, so audio, video, PDF and text files can be viewed right away
  (`GET attachment/{noteId}?path=…&inline=1` of the Notes API)
- The editor and the preview scroll together when they are shown side by side, like in QOwnNotes Desktop;
  the source lines of the rendered blocks keep headings, code blocks and images aligned, and switching between
  the editor and the preview keeps the scroll position
- Polished search panel of the editor in the Nextcloud style: one compact row with icon buttons, toggles for
  case, whole words and regular expressions, the number of matches ("2 of 60", "No results"), and a collapsible
  replace row that is hidden for read-only notes
- Links to other notes like `[TODO](TODO.md#todo)` can be clicked in the preview and Ctrl+clicked (Cmd+click on macOS)
  in the editor, like in QOwnNotes Desktop; Ctrl+Space follows the link at the cursor. The linked note opens relative
  to the subfolder of the current note, and the fragment jumps to its heading (URL-encoded heading text or
  `#heading-anchor`), also for headings of the same note. Other files and web pages open in a new browser tab
- Note links in angle brackets like `<Journal.md>` or `<Work/My note.md>` are rendered as links in the preview and
  highlighted as links in the editor, like in QOwnNotes Desktop, so they can be followed like other note links;
  `<Journal.md#Heading>` also jumps to the heading
- The selected text in the editor is clearly visible again, also in the current line, in code blocks and in inline
  code, because the selection is shown in a stronger color and the line backgrounds no longer cover it
- Trash listings can skip the contents of the deleted notes with `content=0` (`GET note/trashed` and `GET trash`
  of the QOwnNotes API), so large trash folders are listed quickly
- Users who only sync with QOwnNotes Desktop or Android can hide QOwnNotes from their app navigation in the settings
  of the web interface (setting `hideNavigation`); the web interface stays available at `/apps/qownnotes/`
- The endpoints of QOwnNotes API 1.0 (`note/app_info`, `note/versions`, `note/trashed`, `note/restore_trashed`) also
  send the headers `X-Notes-API-Versions` and `X-QOwnNotes-API-Versions`, like all other API responses

## 26.10.0

- Initial development version
  - App skeleton with capabilities (published as `qownnotes`)
  - API-only mode: the web interface can be disabled in the admin settings or with
    `occ config:app:set qownnotes ui_enabled --value=no`
  - Nextcloud Notes API v1.4 compatible note API for QOwnNotes Android under
    `/index.php/apps/qownnotes/api/v1/` (notes, settings, attachments, chunked listing, ETags)
  - Note responses include `internalPath` for Android's version history requests; client request
    contracts for Android and Desktop are checked in the multi-version VM test
  - Notes follow the QOwnNotes conventions: categories are note subfolders, internal and ignored
    subfolders are skipped, new notes are numbered like in QOwnNotes Desktop, and media files and
    attachments are stored in the `media` and `attachments` folders
  - QOwnNotes API 1.0 compatible with the qownnotesapi app for QOwnNotes Desktop and Android
    (`note/app_info`, `note/versions`, `note/trashed`, `note/restore_trashed`)
  - QOwnNotes API 1.1: note subfolders (`subfolders`) and tags of the note folder database
    `notes.sqlite` (`tags`, `tags/batch`, `tag-links`, `note/{id}/tags`), with safe, ETag-protected
    writes in the QOwnNotes Desktop format
  - Web interface: note list with search, note subfolder tree with folder operations and drag and drop,
    tag tree with filtering (all/any tags, child tags, untagged notes), tag editor, Markdown editor with
    autosave and conflict handling, preview with checkable tasks, favorites and media uploads
  - Optional live Markdown preview beside the editor, with a browser-local setting and stacked panes on narrow screens
  - Pressing Enter before a checkbox item or at the start of its text inserts a new unchecked item above it
  - Notes renamed or moved by the web interface keep their tags, and relative links to media files and
    attachments are adapted to the new subfolder depth (opt-in for API clients with `X-QOwnNotes-Relink-Tags`)
  - Tag management in the web interface: colors for light and dark themes, moving tags by drag and drop,
    and tagging, untagging, favoring or deleting several selected notes at once (Ctrl/Shift+click)
  - Note sidebar with file details and previous versions (with differences and restore), deleted notes
    can be restored with their tags, and the conflict dialog shows the differences
  - QOwnNotes API 1.1: `note/{id}/info`, `note/{id}/versions`, `trash` and `trash/restore`
  - Integrations: "Recent notes" dashboard widget, unified search for notes (including tags, `#tag`),
    link previews and smart picker for notes, and "Open in QOwnNotes" in the Files app; all of them are
    hidden in API-only mode
  - Changes of `notes.sqlite` within the same second always get a new ETag, so other clients notice them;
    the modification time keeps increasing, so quick successive changes never bring back an earlier ETag
    and its cached tags
  - `just screenshots` creates the app store and README screenshots with Playwright and a demo user
  - Rejected `notes.sqlite` copies are cleaned up, and the 50 MiB limit is enforced even with stale storage metadata
  - The `notes.sqlite` size limit can be changed in the admin settings or with
    `occ config:app:set qownnotes tag_database_max_size_mib --value=100`
  - Expensive writes outside of the note sync (tags, subfolders, attachments, trash restores) are rate-limited
    to 300 requests per user and endpoint within 5 minutes; the note sync itself is never rate-limited
  - Tag compatibility tests use a real Desktop schema-16 database; VM tests exercise parallel API and WebDAV writes
  - Tag responses respect read-only shares even when permissions change without a new database ETag
  - Tag keys use Desktop and Android base names without suffixes; repeated links do not upload, and changed tag transactions reconcile missing, restored and expired links
  - Release preflight checks versions, release notes, packaging inputs and app store screenshots locally and in CI; signing rejects missing inputs
  - Polished web interface and dialogs for desktop and mobile in light and dark themes: notes selected with
    Ctrl/Shift+click are now highlighted, the editor actions stay beside long titles, the settings dialog keeps
    Save and Cancel visible, the deleted notes dialog stacks its preview on small screens and selects the next
    note after a restore, and long tag names wrap in the tag color dialog
  - The save status ("Unsaved changes", "Saving …") is shown beside the editor actions instead of pushing the editor down
  - Monochrome app icon based on the QOwnNotes icon (note sheet with header bar, cloud and folded corner)
  - Documentation of the APIs (`docs/api/`), the handling of `notes.sqlite` and a migration guide for
    users of the QOwnNotesAPI and Nextcloud Notes apps
