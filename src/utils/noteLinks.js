/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { isRelativeLink, resolveRelativePath } from './mediaLinks.js'

export { findHeadingLine, headingSlug } from './markdown.js'

// External links that can be opened in a new browser tab
const EXTERNAL_LINK = /^(?:https?|ftp|mailto):/iu

/**
 * What a link of a note points to
 *
 * @param {string} href the link
 * @return {{type: 'external'|'heading'|'file'|'none', path: string, fragment: string}} "file" links are
 *   relative links to notes or other files of the note folder
 */
export function parseLink(href) {
	const link = href.trim()
	const hashIndex = link.indexOf('#')
	const fragment = hashIndex === -1 ? '' : link.slice(hashIndex + 1)
	if (EXTERNAL_LINK.test(link)) {
		return { type: 'external', path: link, fragment: '' }
	}
	if (link.startsWith('#')) {
		return { type: 'heading', path: '', fragment }
	}
	if (isRelativeLink(link)) {
		return { type: 'file', path: hashIndex === -1 ? link : link.slice(0, hashIndex), fragment }
	}
	return { type: 'none', path: '', fragment: '' }
}

/**
 * The path of a note's file in the note folder, e.g. "Work/Project.md"
 *
 * @param {{category: string, title: string, internalPath?: string}} note the note
 * @return {string}
 */
export function notePath(note) {
	const fileName = note.internalPath?.split('/').pop() || `${note.title}.md`
	return note.category ? `${note.category}/${fileName}` : fileName
}

/**
 * The note a relative link points to, like in QOwnNotes Desktop the link is relative to the note's subfolder
 *
 * @param {Array<object>} notes all notes
 * @param {string} category subfolder of the note with the link
 * @param {string} link the link without fragment, e.g. "TODO.md" or "../Work/Project%20A.md"
 * @return {object|null}
 */
export function findLinkedNote(notes, category, link) {
	const path = resolveRelativePath(category, link)
	if (!path) {
		return null
	}
	const candidates = /\.[^/.]+$/u.test(path) ? [path] : [path, `${path}.md`, `${path}.txt`]
	for (const caseSensitive of [true, false]) {
		const normalize = (value) => (caseSensitive ? value : value.toLowerCase())
		const wanted = candidates.map(normalize)
		const note = notes.find((candidate) => wanted.includes(normalize(notePath(candidate))))
		if (note) {
			return note
		}
	}
	return null
}

/**
 * Resolves a wiki-style note target using the source note's subfolder, not the selected note-list filter.
 * Unqualified names prefer the current subfolder, then its descendants, then the rest of the note folder.
 *
 * @param {Array<object>} notes all indexed notes
 * @param {string} category source subfolder
 * @param {string} path note name or path, with a leading slash for a path from the note folder root
 * @return {object|null}
 */
export function findWikiNote(notes, category, path) {
	const segments = path.replace(/^\//u, '').split('/')
	const name = segments.pop().toLowerCase()
	const folder = path.startsWith('/') ? segments.join('/') : segments.length ? [category, ...segments].filter(Boolean).join('/') : null
	let best = null
	let bestRank = Infinity
	for (const note of notes) {
		const candidateFolder = note.category ?? ''
		if (folder !== null && candidateFolder !== folder) {
			continue
		}
		const fileName = notePath(note).split('/').pop().toLowerCase()
		if (name !== note.title.toLowerCase() && name !== fileName && name !== fileName.replace(/\.[^.]+$/u, '')) {
			continue
		}
		const rank = candidateFolder === category
			? 0
			: category && candidateFolder.startsWith(category + '/') ? candidateFolder.split('/').length : Infinity
		if (!best || rank < bestRank || (rank === bestRank && ((note.modified ?? 0) > (best.modified ?? 0)
			|| ((note.modified ?? 0) === (best.modified ?? 0) && note.id < best.id)))) {
			best = note
			bestRank = rank
		}
	}
	return best
}

/**
 * Builds unambiguous markup for the embed picker, qualifying a note when its name would select another note.
 *
 * @param {Array<object>} notes all indexed notes
 * @param {string} category source subfolder
 * @param {object} note the selected note
 * @param {string} heading the optional heading
 * @return {string} empty if the target cannot be represented
 */
export function noteEmbedMarkup(notes, category, note, heading = '') {
	if (/[|[\]\r\n]/u.test(heading) || heading.startsWith('^')) {
		return ''
	}
	const folder = note.category ? `/${note.category}/` : '/'
	for (const path of [note.title, folder + note.title, '/' + notePath(note)]) {
		if (!/[#|[\]\r\n]/u.test(path) && findWikiNote(notes, category, path)?.id === note.id) {
			return `![[${path}${heading ? '#' + heading : ''}]]`
		}
	}
	return ''
}
