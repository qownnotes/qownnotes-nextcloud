/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

const BOUNDARY = /[\s\p{P}\p{S}]/u

/**
 * Match math inside a Markdown inline section, after the host parser handles escapes and code.
 * Like QOwnNotes Desktop, delimiters are one or two dollars and must face a word boundary
 * on the outside. This keeps prices like "$5 or $10" from being paired.
 *
 * @param {string} text the inline section
 * @param {number} start the possible opening dollar
 * @param {number} [limit] the end of the inline section
 * @return {{from: number, to: number, end: number, display: boolean}|null} formula offsets
 */
export function matchMath(text, start, limit = text.length) {
	if (text[start] !== '$' || text[start - 1] === '$' || (start > 0 && !BOUNDARY.test(text[start - 1]))) {
		return null
	}
	const size = text[start + 1] === '$' ? 2 : 1
	const from = start + size
	if (text[from] === '$') {
		return null
	}
	for (let to = from; to < limit; to++) {
		if (text[to] === '\\') {
			to++
		} else if (text[to] === '`') {
			// Don't pair a dollar outside code with one inside a code span.
			return null
		} else if (text[to] === '$') {
			const closingSize = text[to + 1] === '$' ? 2 : 1
			const end = to + closingSize
			if (size === closingSize && end <= limit && text[end] !== '$'
				&& (end === limit || BOUNDARY.test(text[end])) && text.slice(from, to).trim()) {
				return { from, to, end, display: size === 2 }
			}
			return null
		}
	}
	return null
}
