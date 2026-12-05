/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import { matchAngleLink } from './angleLinks.js'
import { highlightCodeToHtml, loadCodeLanguage } from './codeHighlighting.js'
import { attachmentUrl, isRelativeLink } from './mediaLinks.js'

const TASK_PATTERN = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/u
const FENCE_PATTERN = /^\s*(`{3,}|~{3,})/u
const FRONTMATTER_PATTERN = /^---(?:\r\n?|\n)(?:[\s\S]*?[\r\n])?---(?:\r\n?|\n|$)/u

// Languages of code blocks of the running render whose parser still has to be loaded
let pendingLanguages = new Set()

const markdownIt = new MarkdownIt({
	html: true,
	linkify: true,
	breaks: false,
	highlight(code, info) {
		const { html, pending } = highlightCodeToHtml(code, info)
		if (pending) {
			pendingLanguages.add(pending)
		}
		// An empty string lets markdown-it escape the code
		return html ?? ''
	},
}).use(taskLists, { enabled: true, label: true })

// Hide a closed front matter block while keeping the original source line numbers.
markdownIt.core.ruler.after('normalize', 'front_matter', (state) => {
	state.src = state.src.replace(FRONTMATTER_PATTERN, (block) => block.replace(/[^\n]/gu, ''))
})

// Links like <Journal.md> are links to files of the note folder, like in QOwnNotes Desktop
markdownIt.inline.ruler.before('html_inline', 'angle_link', (state, silent) => {
	if (state.src.charCodeAt(state.pos) !== 0x3C /* < */) {
		return false
	}
	const match = matchAngleLink(state.src.slice(state.pos))
	if (!match) {
		return false
	}
	const href = state.md.normalizeLink(match.href)
	if (!state.md.validateLink(href)) {
		return false
	}
	if (!silent) {
		const open = state.push('link_open', 'a', 1)
		open.attrs = [['href', href]]
		open.markup = 'autolink'
		open.info = 'auto'
		state.push('text', '', 0).content = match.href
		const close = state.push('link_close', 'a', -1)
		close.markup = 'autolink'
		close.info = 'auto'
	}
	state.pos += match.length
	return true
})

// The source line of each block, so the scrolling of the editor and the preview can be linked
markdownIt.core.ruler.push('source_lines', (state) => {
	for (const token of state.tokens) {
		if (token.map && token.nesting !== -1) {
			token.attrSet('data-source-line', String(token.map[0]))
		}
	}
})

/**
 * Renders the note text to sanitized HTML; relative links to media files and attachments are served by the
 * attachment API
 *
 * @param {string} content the note text
 * @param {object} options the options
 * @param {string} options.apiBase base URL of the API
 * @param {number} options.noteId ID of the note
 * @param {() => void} [options.onCodeLanguagesLoaded] called when the languages of code blocks that could not be
 *   highlighted yet are loaded, so the note can be rendered again
 * @return {string}
 */
export function renderMarkdown(content, { apiBase, noteId, onCodeLanguagesLoaded }) {
	pendingLanguages = new Set()
	const html = DOMPurify.sanitize(markdownIt.render(content), { ADD_ATTR: ['target'] })
	if (pendingLanguages.size > 0 && onCodeLanguagesLoaded) {
		Promise.all([...pendingLanguages].map(loadCodeLanguage)).then(onCodeLanguagesLoaded)
	}
	const template = document.createElement('template')
	template.innerHTML = html

	for (const image of template.content.querySelectorAll('img[src]')) {
		const src = image.getAttribute('src')
		if (isRelativeLink(src)) {
			image.setAttribute('src', attachmentUrl(apiBase, noteId, src))
		}
	}
	for (const link of template.content.querySelectorAll('a[href]')) {
		const href = link.getAttribute('href')
		// The original link, for opening notes and headings
		link.dataset.href = href
		if (isRelativeLink(href)) {
			link.setAttribute('href', attachmentUrl(apiBase, noteId, href, true))
		}
		if (!href.startsWith('#')) {
			link.setAttribute('target', '_blank')
			link.setAttribute('rel', 'noopener noreferrer')
		}
	}

	return template.innerHTML
}

/**
 * The headings of the note text, excluding front matter and code blocks
 *
 * @param {string} content the note text
 * @return {Array<{level: number, text: string, line: number}>} line is 0-based
 */
export function noteHeadings(content) {
	const tokens = markdownIt.parse(content, {})
	const headings = []
	for (let i = 0; i < tokens.length - 1; i++) {
		if (tokens[i].type === 'heading_open') {
			headings.push({ level: Number(tokens[i].tag.slice(1)), text: tokens[i + 1].content, line: tokens[i].map[0] })
		}
	}
	return headings
}

/**
 * Toggles the checkbox of the n-th task list item of the note text, skipping front matter and code blocks
 *
 * @param {string} content the note text
 * @param {number} index index of the task, in the order of the rendered checkboxes
 * @return {string} the changed text, or the unchanged text if there is no such task
 */
export function toggleTask(content, index) {
	const bodyStart = content.match(FRONTMATTER_PATTERN)?.[0].length ?? 0
	// Keep the original line endings when writing the updated body back.
	const lines = content.slice(bodyStart).split(/(\r\n?|\n)/u)
	let fence = null
	let count = 0
	for (let i = 0; i < lines.length; i += 2) {
		const fenceMatch = lines[i].match(FENCE_PATTERN)
		if (fenceMatch) {
			if (fence === null) {
				fence = fenceMatch[1][0]
			} else if (fenceMatch[1][0] === fence) {
				fence = null
			}
			continue
		}
		if (fence !== null || !TASK_PATTERN.test(lines[i])) {
			continue
		}
		if (count === index) {
			lines[i] = lines[i].replace(TASK_PATTERN, (match, start, mark, end) => start + (mark === ' ' ? 'x' : ' ') + end)
			return content.slice(0, bodyStart) + lines.join('')
		}
		count++
	}

	return content
}
