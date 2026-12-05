/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Same rules as lib/Service/NoteTitle.php (QOwnNotes Desktop: Note::cleanupFileName)

export const DEFAULT_TITLE = 'Note'
export const MAX_LENGTH = 200
const FRONTMATTER_OPENING = /^---(?:\r\n|[\r\n]|$)/u
const FRONTMATTER_END = /(?:^|[\r\n])---(?:\r\n|[\r\n]|$)/u

/**
 * Makes a title usable as file name
 *
 * @param {string} title the title
 * @return {string}
 */
export function sanitizeTitle(title) {
	let result = String(title)
		.replace(/[/\\:]/gu, '')
		// eslint-disable-next-line no-control-regex
		.replace(/[<>"|?*\x00-\x1F\x7F]/gu, ' ')
		.replace(/\s+/gu, ' ')
		.trim()
		.replace(/^[. ]+/u, '')
	result = Array.from(result).slice(0, MAX_LENGTH).join('')
	return result.replace(/[. ]+$/u, '')
}

/**
 * Derives the note name from the first line, skipping an initial front matter block.
 * Returns null if front matter is incomplete or there is no title below it.
 *
 * @param {string} content the note text
 * @return {string|null}
 */
export function titleFromContent(content) {
	let text = String(content)
	const opening = FRONTMATTER_OPENING.exec(text)
	if (opening) {
		const rest = text.slice(opening[0].length)
		const end = FRONTMATTER_END.exec(rest)
		if (!end) {
			return null
		}
		text = rest.slice(end.index + end[0].length).replace(/^(?:[ \t]*(?:\r\n|[\r\n]))+/u, '')
	}
	const firstLine = text.split(/\r\n|\r|\n/u, 1)[0] ?? ''
	const title = sanitizeTitle(firstLine.trim().replace(/^#\s/u, ''))
	return title || (opening ? null : DEFAULT_TITLE)
}

/**
 * Whether an autosave should rename the file, including recovery from the old delimiter-as-name bug.
 *
 * @param {string} content the note text
 * @param {string|null} title the title derived from this text
 * @param {string|null} baselineTitle the last title derived from saved text
 * @param {string} fileTitle the current filename without its extension
 * @return {boolean}
 */
export function shouldRenameFromContent(content, title, baselineTitle, fileTitle) {
	return title !== null && title !== fileTitle && (title !== baselineTitle
		|| (fileTitle === '---' && FRONTMATTER_OPENING.test(content)))
}

/**
 * The name of a new note, like in QOwnNotes Desktop, e.g. "Note 2026-10-06 14h05s09"
 *
 * @param {Date} date the creation time
 * @return {string}
 */
export function defaultNoteTitle(date) {
	const pad = (value) => String(value).padStart(2, '0')
	return `Note ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
		+ `${pad(date.getHours())}h${pad(date.getMinutes())}s${pad(date.getSeconds())}`
}

/**
 * Creates the headline of a new note, like Note::createNoteHeader in QOwnNotes Desktop
 *
 * @param {string} title the note title
 * @param {string} style "atx" (# Title) or "setext" (underlined title)
 * @return {string}
 */
export function createNoteHeader(title, style = 'atx') {
	const trimmed = String(title).trim()
	if (style !== 'setext') {
		return `# ${trimmed}\n\n`
	}

	return `${trimmed}\n${'='.repeat(Math.min(Array.from(trimmed).length, 40))}\n\n`
}
