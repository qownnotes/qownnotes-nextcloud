/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Parses an embed on its own Markdown line, with at most three leading spaces.
 *
 * @param {string} line the source line
 * @return {{path: string, heading: string, from: number, to: number}|null}
 */
export function parseNoteEmbedLine(line) {
	const match = /^( {0,3})!\[\[([^[\]\r\n]+)\]\][ \t]*$/u.exec(line)
	if (!match) {
		return null
	}
	const target = match[2].split('|', 1)[0]
	const hash = target.indexOf('#')
	const path = (hash === -1 ? target : target.slice(0, hash)).trim()
	const heading = hash === -1 ? '' : target.slice(hash + 1).trim()
	return path && !heading.startsWith('^')
		? { path, heading, from: match[1].length, to: match[1].length + match[2].length + 5 }
		: null
}

/**
 * Whether a note contains the QOwnNotes Desktop encrypted text markers.
 *
 * @param {string} content note text
 * @return {boolean}
 */
export function isEncryptedNote(content) {
	return /<!-- BEGIN ENCRYPTED TEXT --[\s\S]+?-- END ENCRYPTED TEXT -->/u.test(content)
}
