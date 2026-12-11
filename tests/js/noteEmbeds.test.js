/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { EditorState } from '@codemirror/state'
import { describe, expect, it, vi } from 'vitest'
import { noteHeadings, renderMarkdown } from '../../src/utils/markdown.js'
import { insertNoteEmbed, markdownEditorHighlighting, noteEmbedAt } from '../../src/utils/markdownEditor.js'
import { findHeadingLine, findWikiNote, noteEmbedMarkup } from '../../src/utils/noteLinks.js'

vi.mock('@nextcloud/l10n', () => ({ t: (app, text) => text }))
vi.mock('@nextcloud/auth', () => ({ getRequestToken: () => 'token' }))

/**
 * @param {string} content host Markdown
 * @param {Array<object>} notes notes indexed by the web app
 * @param {string} category host folder
 * @return {DocumentFragment}
 */
function preview(content, notes, category = '') {
	const root = document.createElement('template')
	root.innerHTML = renderMarkdown(content, {
		apiBase: '/api',
		noteId: 1,
		category,
		resolveEmbed: (folder, path) => findWikiNote(notes, folder, path),
		noteHref: (id, heading) => `/note/${id}${heading ? '?heading=' + encodeURIComponent(heading) : ''}`,
	})
	return root.content
}

const project = {
	id: 2,
	title: 'Project',
	category: 'Work',
	content: [
		'---',
		'secret: hidden',
		'---',
		'# Project',
		'',
		'Intro',
		'',
		'## Next *steps* ##',
		'',
		'[Spec][pdf] ![Diagram](media/diagram.png) [Details](#Details)',
		'',
		'<audio controls src="media/recording.mp3"></audio>',
		'',
		'- [ ] Embedded task',
		'',
		'### Details',
		'',
		'```md',
		'## Not a heading',
		'![[Not an embed]]',
		'```',
		'',
		'Other section',
		'-------------',
		'',
		'Outro',
		'',
		'[pdf]: spec.pdf',
	].join('\n'),
}

describe('note embeds', () => {
	it('renders standalone whole-note and heading embeds with source links and source-relative media', () => {
		const root = preview('Before\n![[Project#Next steps]]\nAfter\n![[/Work/Project]]', [project])
		const [section, whole] = root.querySelectorAll('.note-embed')
		expect(section.querySelector('h2 em').textContent).toBe('steps')
		expect(section.querySelector('h3').textContent).toBe('Details')
		expect(section.textContent).not.toMatch(/Intro|Outro|secret/u)
		expect(whole.textContent).toMatch(/Intro[\s\S]*Outro/u)
		expect(whole.textContent).not.toContain('secret')
		expect(root.querySelector('p').textContent).toBe('Before')
		expect(section.nextElementSibling.textContent).toBe('After')
		expect(section.querySelector('.note-embed-source').getAttribute('href')).toBe('/note/2?heading=Next%20steps')
		expect(section.querySelector('img').getAttribute('src')).toBe('/api/attachment/2?path=media%2Fdiagram.png&requesttoken=token')
		expect(section.querySelector('audio').getAttribute('src')).toBe('/api/attachment/2?path=media%2Frecording.mp3&inline=1&requesttoken=token')
		expect(section.querySelector('[data-href="spec.pdf"]').getAttribute('href')).toContain('/attachment/2?')
		expect(section.querySelector('[data-href="#Details"]').getAttribute('href')).toBe('/note/2?heading=Details')
		expect(section.querySelector('[data-href="#Details"]').dataset.sourceNoteId).toBe('2')
		expect(section.querySelector('input').disabled).toBe(true)
		expect([...root.querySelectorAll('[data-source-line]')].map((element) => element.dataset.sourceLine)).toEqual(['0', '1', '2', '3'])
		expect(findHeadingLine(project.content, 'Next%20steps')).toBe(7)
		expect(noteHeadings(project.content, true).map(({ text }) => text)).toEqual(['Project', 'Next steps', 'Details', 'Other section'])
	})

	it('updates nested sources and reports missing targets, headings, encrypted notes and cycles locally', () => {
		const notes = [
			{ id: 1, title: 'Host', category: '' },
			{ id: 2, title: 'Project', category: 'Work', content: '![[Nested]]\n\n![[/Host]]' },
			{ id: 3, title: 'Nested', category: 'Work', content: 'Latest version' },
			{ id: 4, title: 'Nested', category: '', content: 'Wrong version' },
			{ id: 5, title: 'Encrypted', content: '<!-- BEGIN ENCRYPTED TEXT --\nprivate\n-- END ENCRYPTED TEXT -->' },
		]
		const host = '![[Project]]\n![[Project#Missing heading]]\n![[Absent]]\n![[Encrypted]]\n![[<img src=x onerror=alert(1)>]]\nStill visible.'
		const root = preview(host, notes)
		expect(root.textContent).toContain('Latest version')
		expect(root.textContent).not.toMatch(/Wrong version|private/u)
		expect(root.textContent).toContain('Circular note embed.')
		expect(root.textContent).toContain('Embedded heading not found.')
		expect(root.textContent).toContain('Embedded note not found.')
		expect(root.textContent).toContain('Encrypted notes cannot be embedded.')
		expect(root.querySelector('img')).toBeNull()
		expect(root.lastElementChild.textContent).toBe('Still visible.')
		notes[2].content = 'Edited version'
		expect(preview(host, notes).textContent).toContain('Edited version')
	})

	it('bounds expansion without hiding later host content', () => {
		const root = preview('![[Project]]\n'.repeat(130) + '\nHost text', [project])
		expect(root.querySelectorAll('.note-embed-source')).toHaveLength(128)
		expect(root.querySelector('.note-embed--unavailable').textContent).toContain('Note embed preview limit reached.')
		expect(root.lastElementChild.textContent).toBe('Host text')
	})

	it('leaves disabled embeds, ordinary wiki links and examples unchanged', () => {
		const literal = '---\n![[Project]]\n---\n\n```md\n![[Project]]\n```\n\n    ![[Project]]\n\n<!--\n![[Project]]\n-->\n\n`![[Project]]`\n\n\\![[Project]]\n\n[[Project]]\n\nText ![[Project]]\n\n![[Project#^block]]'
		expect(preview(literal, [project]).querySelectorAll('.note-embed')).toHaveLength(0)
		expect(renderMarkdown('![[Project]]', { apiBase: '/api', noteId: 1 })).toContain('![[Project]]')
	})

	it('resolves duplicate names in source context and qualifies picker targets when needed', () => {
		const elsewhere = { ...project, id: 3, category: 'Personal', modified: 10 }
		const root = { ...project, id: 4, category: '' }
		const notes = [project, elsewhere, root]
		expect(findWikiNote(notes, 'Work', 'project')).toBe(project)
		expect(findWikiNote(notes, '', 'Work/Project')).toBe(project)
		expect(findWikiNote(notes, 'Work', '/Personal/Project')).toBe(elsewhere)
		expect(findWikiNote(notes, 'Work', '/Project')).toBe(root)
		expect(findWikiNote(notes, 'Work', 'Project.md')).toBe(project)
		expect(noteEmbedMarkup(notes, 'Work', elsewhere, 'Next steps')).toBe('![[/Personal/Project#Next steps]]')
		expect(noteEmbedMarkup(notes, 'Work', root)).toBe('![[/Project]]')
	})

	it('detects editor embeds outside of code and inserts markup on its own line', () => {
		const doc = '---\n![[Metadata]]\n---\n\n```md\n![[Fenced]]\n```\n\n    ![[Indented]]\n\n`![[Inline]]`\n\n  ![[/Work/Project#Next steps|alias]]'
		const state = EditorState.create({ doc, extensions: markdownEditorHighlighting() })
		for (const text of ['Metadata', 'Fenced', 'Indented', 'Inline']) {
			expect(noteEmbedAt(state, doc.indexOf(text))).toBeNull()
		}
		expect(noteEmbedAt(state, doc.indexOf('Project'))).toMatchObject({ path: '/Work/Project', heading: 'Next steps' })
		const dispatch = vi.fn()
		expect(insertNoteEmbed({ state: EditorState.create({ doc: 'LeftRight', selection: { anchor: 4 } }), dispatch }, '![[Project]]')).toBe(true)
		expect(dispatch.mock.calls[0][0].newDoc.toString()).toBe('Left\n![[Project]]\nRight')
	})
})
