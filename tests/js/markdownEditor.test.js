/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { syntaxTree } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { highlightTree, tags } from '@lezer/highlight'
import { describe, expect, it } from 'vitest'
import { codeHighlighter } from '../../src/utils/codeHighlighting.js'
import { linkAt, markdownEditorHighlighting, markdownHighlightStyle } from '../../src/utils/markdownEditor.js'
import { mathCommand, mathNumber, mathOperator } from '../../src/utils/markdownEditorMath.js'

/**
 * Returns highlighted text and classes from the actual editor parser.
 *
 * @param {string} doc Markdown text
 * @param {import('@lezer/highlight').Highlighter} highlighter the highlighter
 * @return {Array} highlighted spans
 */
function highlights(doc, highlighter = markdownHighlightStyle) {
	const state = EditorState.create({ doc, extensions: markdownEditorHighlighting() })
	const spans = []
	highlightTree(syntaxTree(state), highlighter, (from, to, classes) => {
		spans.push({ text: doc.slice(from, to), classes })
	})
	return spans
}

describe('Markdown editor highlighting', () => {
	it('highlights syntax markers, task boxes, code info, escapes and comments', () => {
		const spans = highlights('# Heading\n\n- [ ] task\n\n```unknown\nplain code\n```\n\n\\* &amp; <!-- comment -->')
		for (const text of ['#', '-', '```']) {
			expect(spans.some((span) => span.text === text && span.classes.split(' ').includes(markdownHighlightStyle.style([tags.processingInstruction])))).toBe(true)
		}
		for (const text of ['[ ]', 'unknown']) {
			expect(spans).toContainEqual({ text, classes: markdownHighlightStyle.style([tags.atom]) })
		}
		expect(spans).toContainEqual({ text: '\\*', classes: markdownHighlightStyle.style([tags.escape]) })
		expect(spans).toContainEqual({ text: '&amp;', classes: markdownHighlightStyle.style([tags.character]) })
		expect(highlights('<!-- comment -->', codeHighlighter)).toContainEqual({ text: '<!-- comment -->', classes: 'qn-code-comment' })
	})

	it('highlights commands, numbers and operators inside inline and display math', () => {
		const spans = highlights('Inline $x_i^2$.\n\n$$\n\\frac{1}{2} + 3.5\n$$')
		expect(spans).toContainEqual({ text: '\\frac', classes: markdownHighlightStyle.style([mathCommand]) })
		expect(spans).toContainEqual({ text: '3.5', classes: markdownHighlightStyle.style([mathNumber]) })
		expect(spans).toContainEqual({ text: '^', classes: markdownHighlightStyle.style([mathOperator]) })
		for (const delimiter of ['$', '$$']) {
			expect(spans.filter(({ text }) => text === delimiter)).toHaveLength(2)
		}
	})

	it('does not treat code, currency, front matter or escaped dollars as math', () => {
		const doc = '---\ntitle: $metadata$\n---\n\nPay $5 or $10. `$x$` and \\$y\\$. $$$z$$$.\n\n```\n$$a$$\n```\n\n    $b$'
		const state = EditorState.create({ doc, extensions: markdownEditorHighlighting() })
		expect(syntaxTree(state).toString()).not.toContain('MathSpan')
	})

	it.each(['', '---\nauthor: "Patrizio"\n---\n'])('highlights fenced JavaScript using the language alias (front matter: %j)', async (prefix) => {
		await languages.find((language) => language.name === 'JavaScript').load()
		const spans = highlights(prefix + '```js\nconst answer = "hello"; // comment\nlet count = 42;\nconsole.log(answer)\n```', codeHighlighter)
		expect(spans).toContainEqual({ text: 'const', classes: 'qn-code-keyword' })
		expect(spans).toContainEqual({ text: '"hello"', classes: 'qn-code-string' })
		expect(spans).toContainEqual({ text: '42', classes: 'qn-code-number' })
		expect(spans).toContainEqual({ text: '// comment', classes: 'qn-code-comment' })
		expect(spans).toContainEqual({ text: 'log', classes: 'qn-code-function' })
	})

	it('highlights front matter as YAML and the note body as Markdown', () => {
		const doc = '---\nauthor: "Patrizio"\n# metadata comment\nrelated: <Journal.md>\n---\n# World of Warcraft Forever\n\nSee <Other note.md>'
		const markdownSpans = highlights(doc)
		const codeSpans = highlights(doc, codeHighlighter)
		expect(codeSpans).toContainEqual({ text: 'author', classes: 'qn-code-property' })
		expect(codeSpans).toContainEqual({ text: '"Patrizio"', classes: 'qn-code-string' })
		expect(codeSpans).toContainEqual({ text: '# metadata comment', classes: 'qn-code-comment' })
		const delimiters = markdownSpans.filter(({ text }) => text.trim() === '---')
		expect(delimiters.map(({ classes }) => classes)).toEqual(Array(2).fill(markdownHighlightStyle.style([tags.meta])))
		const headings = markdownSpans.filter(({ classes }) => classes.split(' ').includes(markdownHighlightStyle.style([tags.heading1])))
		expect(headings.map(({ text }) => text).join('')).toBe('# World of Warcraft Forever')

		const state = EditorState.create({ doc, extensions: markdownEditorHighlighting() })
		expect(linkAt(state, doc.indexOf('Journal'))).toBeNull()
		expect(linkAt(state, doc.indexOf('Other'))).toBe('Other note.md')
	})

	it('keeps ordinary Markdown rules and Setext headings outside front matter', () => {
		for (const doc of ['---\n# Heading', '# Heading\n\n---\nSection\n---']) {
			const state = EditorState.create({ doc, extensions: markdownEditorHighlighting() })
			expect(syntaxTree(state).toString()).toContain('HorizontalRule')
			expect(syntaxTree(state).toString()).not.toContain('Frontmatter')
		}
		expect(highlights('# Heading\n\nSection\n---')).toContainEqual({ text: 'Section\n', classes: markdownHighlightStyle.style([tags.heading2]) })
	})

	it('updates the parse when the closing delimiter is added or removed', () => {
		const doc = '---\nauthor: "Patrizio"\n'
		const state = EditorState.create({ doc, extensions: markdownEditorHighlighting() })
		expect(syntaxTree(state).toString()).toContain('HorizontalRule')
		const closed = state.update({ changes: { from: doc.length, insert: '---' } }).state
		expect(syntaxTree(closed).toString()).toContain('Frontmatter')
		const reopened = closed.update({ changes: { from: doc.length, to: closed.doc.length } }).state
		expect(syntaxTree(reopened).toString()).not.toContain('Frontmatter')
	})

	it('retains headings and inline formatting while leaving ordinary text unstyled', () => {
		const spans = highlights('# Heading\n\n**bold** *italic* ~~deleted~~ `code` [link](https://example.com)\n\nordinary text')
		for (const text of ['Heading', 'bold', 'italic', 'deleted', 'code', 'link', 'https://example.com']) {
			expect(spans.some((span) => span.text.includes(text))).toBe(true)
		}
		expect(spans.some((span) => span.text.includes('ordinary text'))).toBe(false)
	})

	it('marks the lines of code blocks', () => {
		const parent = document.createElement('div')
		document.body.append(parent)
		const view = new EditorView({
			parent,
			state: EditorState.create({ doc: 'text\n\n```\ncode\n```\n\n    indented', extensions: markdownEditorHighlighting() }),
		})
		const classes = [...parent.querySelectorAll('.cm-line')].map((line) => line.className.replace('cm-line', '').trim())
		expect(classes).toEqual([
			'',
			'',
			'cm-qn-code-block cm-qn-code-block-first',
			'cm-qn-code-block',
			'cm-qn-code-block cm-qn-code-block-last',
			'',
			'cm-qn-code-block cm-qn-code-block-first cm-qn-code-block-last',
		])
		view.destroy()
		parent.remove()
	})
})
