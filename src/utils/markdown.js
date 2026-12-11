/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { t } from '@nextcloud/l10n'
import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import { matchAngleLink } from './angleLinks.js'
import { highlightCodeToHtml, loadCodeLanguage } from './codeHighlighting.js'
import { markdownMath } from './markdownMath.js'
import { attachmentUrl, isRelativeLink } from './mediaLinks.js'
import { isEncryptedNote, parseNoteEmbedLine } from './noteEmbeds.js'

const TASK_PATTERN = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/u
const FENCE_PATTERN = /^\s*(`{3,}|~{3,})/u
const FRONTMATTER_PATTERN = /^---(?:\r\n?|\n)(?:[\s\S]*?[\r\n])?---(?:\r\n?|\n|$)/u
const MAX_EMBED_DEPTH = 8
const MAX_EMBEDS = 128
const MAX_EMBED_TEXT = 4 * 1024 * 1024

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
}).use(taskLists, { enabled: true, label: true }).use(markdownMath)

// Hide a closed front matter block while keeping the original source line numbers.
markdownIt.core.ruler.after('normalize', 'front_matter', (state) => {
	state.src = state.src.replace(FRONTMATTER_PATTERN, (block) => block.replace(/[^\n]/gu, ''))
})

// Let the Markdown parser handle code blocks, HTML, and paragraph boundaries.
markdownIt.block.ruler.before('lheading', 'note_embed', (state, line, end, silent) => {
	if (!state.env.noteEmbeds || state.level !== 0) {
		return false
	}
	const target = parseNoteEmbedLine(state.src.slice(state.bMarks[line], state.eMarks[line]))
	if (!target) {
		return false
	}
	if (!silent) {
		const token = state.push('note_embed', '', 0)
		state.line = line + 1
		token.map = [line, state.line]
		token.meta = target
	}
	return true
}, { alt: ['paragraph', 'reference'] })

// Replace only renderer-owned slots after sanitizing each note on its own.
markdownIt.renderer.rules.note_embed = (tokens, index, options, env) => {
	env.slotKey ??= globalThis.crypto.getRandomValues(new Uint32Array(4)).join('-')
	const slot = `${env.slotKey}-${env.slots.length}`
	env.slots.push(tokens[index])
	return `<div data-embed-slot="${slot}"></div>\n`
}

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
 * @param {string} [options.category] subfolder of the note
 * @param {(category: string, path: string) => object|null} [options.resolveEmbed] finds a wiki-style target when embeds are enabled
 * @param {(id: number, heading: string) => string} [options.noteHref] builds a source note URL
 * @param {boolean} [options.renderLatexMath] whether to render math instead of showing its source
 * @param {() => void} [options.onCodeLanguagesLoaded] called when the languages of code blocks that could not be
 *   highlighted yet are loaded, so the note can be rendered again
 * @return {string}
 */
export function renderMarkdown(content, { apiBase, noteId, category = '', resolveEmbed, noteHref, renderLatexMath = true, onCodeLanguagesLoaded }) {
	pendingLanguages = new Set()
	let embedCount = 0
	let remaining = MAX_EMBED_TEXT
	// Bound typesetting work across the note and all of its embeds.
	const mathBudget = { remaining: 256 }

	/**
	 * @param {Array} tokens parsed Markdown
	 * @param {object} note source of the Markdown
	 * @param {number[]} ancestors note IDs on the current branch
	 * @return {HTMLTemplateElement} the rendered note or section
	 */
	function renderNote(tokens, note, ancestors) {
		const embedded = ancestors.length > 1
		const env = { slots: [], renderLatexMath, mathBudget }
		const html = markdownIt.renderer.render(tokens, markdownIt.options, env)
		const template = document.createElement('template')
		template.innerHTML = DOMPurify.sanitize(html, {
			ADD_ATTR: ['target'],
			FORBID_ATTR: ['data-href', 'data-source-note-id', 'data-embed-note-id', 'data-embed-heading', ...(embedded ? ['data-source-line'] : [])],
		})

		for (const image of template.content.querySelectorAll('img[src]')) {
			const src = image.getAttribute('src')
			if (isRelativeLink(src)) {
				image.setAttribute('src', attachmentUrl(apiBase, note.id, src))
			}
		}
		for (const media of template.content.querySelectorAll('audio[src], video[src], source[src]')) {
			const src = media.getAttribute('src')
			if (isRelativeLink(src)) {
				media.setAttribute('src', attachmentUrl(apiBase, note.id, src, true))
			}
		}
		for (const link of template.content.querySelectorAll('a[href]')) {
			const href = link.getAttribute('href')
			link.dataset.href = href
			if (embedded) {
				link.dataset.sourceNoteId = String(note.id)
			}
			if (isRelativeLink(href)) {
				link.setAttribute('href', attachmentUrl(apiBase, note.id, href, true))
			} else if (embedded && href.startsWith('#')) {
				link.setAttribute('href', noteHref(note.id, href.slice(1)))
			}
			if (!href.startsWith('#')) {
				link.setAttribute('target', '_blank')
				link.setAttribute('rel', 'noopener noreferrer')
			}
		}
		if (embedded) {
			for (const checkbox of template.content.querySelectorAll('input.task-list-item-checkbox')) {
				checkbox.disabled = true
			}
		}

		for (const slot of template.content.querySelectorAll('[data-embed-slot]')) {
			const key = slot.dataset.embedSlot
			slot.removeAttribute('data-embed-slot')
			if (env.slotKey && key.startsWith(`${env.slotKey}-`)) {
				const token = env.slots[Number(key.slice(env.slotKey.length + 1))]
				const embed = renderEmbed(token.meta.path, token.meta.heading, note, ancestors)
				if (!embedded) {
					embed.dataset.sourceLine = String(token.map[0])
				}
				slot.replaceWith(embed)
			}
		}
		return template
	}

	/**
	 * @param {string} path wiki-style note target
	 * @param {string} heading optional section heading
	 * @param {object} host note containing the embed
	 * @param {number[]} ancestors note IDs on the current branch
	 * @return {HTMLElement} a read-only embed or an error that stays local to the embed
	 */
	function renderEmbed(path, heading, host, ancestors) {
		const embed = document.createElement('blockquote')
		embed.className = 'note-embed'
		const label = `${path}${heading ? '#' + heading : ''}`
		const unavailable = (message) => {
			embed.classList.add('note-embed--unavailable')
			embed.textContent = `${message} ${label}`
			return embed
		}
		if (ancestors.length >= MAX_EMBED_DEPTH || ++embedCount > MAX_EMBEDS || remaining <= 0) {
			return unavailable(t('qownnotes', 'Note embed preview limit reached.'))
		}
		const source = resolveEmbed(host.category ?? '', path)
		if (!source) {
			return unavailable(t('qownnotes', 'Embedded note not found.'))
		}
		if (ancestors.includes(source.id)) {
			return unavailable(t('qownnotes', 'Circular note embed.'))
		}
		if (typeof source.content !== 'string') {
			return unavailable(t('qownnotes', 'Embedded note not found.'))
		}
		if (source.content.length > remaining) {
			return unavailable(t('qownnotes', 'Note embed preview limit reached.'))
		}
		remaining -= source.content.length
		if (isEncryptedNote(source.content)) {
			return unavailable(t('qownnotes', 'Encrypted notes cannot be embedded.'))
		}

		// Parse the full source first, so reference definitions outside a selected section still work.
		let tokens = markdownIt.parse(source.content, { noteEmbeds: true })
		if (heading) {
			const headings = parsedHeadings(tokens, true)
			const start = matchHeading(headings, heading)
			if (!start) {
				return unavailable(t('qownnotes', 'Embedded heading not found.'))
			}
			const end = headings.find((candidate) => candidate.index > start.index && candidate.level <= start.level)
			tokens = tokens.slice(start.index, end?.index)
		}
		const sourceLink = document.createElement('a')
		sourceLink.className = 'note-embed-source'
		sourceLink.setAttribute('href', noteHref(source.id, heading))
		sourceLink.title = t('qownnotes', 'Open source note')
		sourceLink.textContent = `↗ ${source.title}${heading ? '#' + heading : ''}`
		sourceLink.dataset.embedNoteId = String(source.id)
		sourceLink.dataset.embedHeading = heading
		embed.append(sourceLink, renderNote(tokens, source, [...ancestors, source.id]).content)
		return embed
	}

	const tokens = markdownIt.parse(content, { noteEmbeds: Boolean(resolveEmbed && noteHref) })
	const template = renderNote(tokens, { id: noteId, category }, [noteId])
	if (pendingLanguages.size > 0 && onCodeLanguagesLoaded) {
		Promise.all([...pendingLanguages].map(loadCodeLanguage)).then(onCodeLanguagesLoaded)
	}
	return template.innerHTML
}

/**
 * @param {Array} tokens parsed Markdown
 * @param {boolean} topLevel only headings whose sections can be sliced as balanced blocks
 * @return {Array<object>}
 */
function parsedHeadings(tokens, topLevel) {
	const headings = []
	for (let index = 0; index < tokens.length - 1; index++) {
		const token = tokens[index]
		if (token.type === 'heading_open' && (!topLevel || token.level === 0)) {
			const inline = tokens[index + 1]
			const text = inline.children.map((child) => (['text', 'code_inline', 'image', 'latex_math'].includes(child.type) ? child.content : '')).join('')
			headings.push({ level: Number(token.tag.slice(1)), text, raw: inline.content, line: token.map[0], index })
		}
	}
	return headings
}

/**
 * The headings of the note text, excluding front matter and code blocks
 *
 * @param {string} content the note text
 * @param {boolean} [topLevel] exclude headings inside lists and blockquotes
 * @return {Array<{level: number, text: string, line: number}>} line is 0-based
 */
export function noteHeadings(content, topLevel = false) {
	return parsedHeadings(markdownIt.parse(content, { noteEmbeds: topLevel }), topLevel)
		.map(({ level, text, line }) => ({ level, text, line }))
}

/**
 * @param {string} text heading text
 * @return {string} GitHub-style heading anchor
 */
export function headingSlug(text) {
	return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/gu, '-')
}

/**
 * @param {Array<object>} headings heading candidates
 * @param {string} fragment heading text or anchor, optionally URL-encoded
 * @return {object|undefined}
 */
function matchHeading(headings, fragment) {
	let decoded = fragment
	try {
		decoded = decodeURIComponent(fragment)
	} catch {
		// Fragments with invalid escape sequences are used as they are.
	}
	const names = [decoded.trim().toLowerCase(), fragment.trim().toLowerCase()].filter(Boolean)
	return headings.find(({ text }) => names.includes(text.trim().toLowerCase()))
		?? headings.find(({ raw }) => names.includes(raw.trim().toLowerCase()))
		?? headings.find(({ text }) => names.some((name) => headingSlug(name) === headingSlug(text)))
}

/**
 * @param {string} content note text
 * @param {string} fragment heading text or anchor, optionally URL-encoded
 * @return {number|null} the heading's 0-based line
 */
export function findHeadingLine(content, fragment) {
	if (!fragment) {
		return null
	}
	const tokens = markdownIt.parse(content, { noteEmbeds: true })
	return (matchHeading(parsedHeadings(tokens, true), fragment) ?? matchHeading(parsedHeadings(tokens, false), fragment))?.line ?? null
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
