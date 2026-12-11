/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { languages } from '@codemirror/language-data'
import { getRequestToken } from '@nextcloud/auth'
import { describe, expect, it, vi } from 'vitest'
import { noteHeadings, renderMarkdown, toggleTask } from '../../src/utils/markdown.js'
import { attachmentUrl, isRelativeLink, resolveRelativePath } from '../../src/utils/mediaLinks.js'

const options = { apiBase: '/apps/qownnotes/api/v1', noteId: 42 }

vi.mock('@nextcloud/auth', () => ({ getRequestToken: vi.fn(() => 'token+/=') }))

describe('markdown', () => {
	it.each(['\n', '\r\n', '\r'])('hides leading front matter and preserves source lines with %j endings', (eol) => {
		const content = ['---', 'author: "Patrizio"', '# Metadata comment', '---', '# World of Warcraft Forever', '---', '## Todo'].join(eol)
		const html = renderMarkdown(content, options)
		expect(html).not.toContain('Patrizio')
		expect(html).not.toContain('Metadata comment')
		expect(html.match(/<hr\b/gu)).toHaveLength(1)
		expect(html).toContain('<h1 data-source-line="4">World of Warcraft Forever</h1>')
		expect(noteHeadings(content)).toEqual([
			{ level: 1, text: 'World of Warcraft Forever', line: 4 },
			{ level: 2, text: 'Todo', line: 6 },
		])
	})

	it('hides empty or metadata-only front matter', () => {
		expect(renderMarkdown('---\n---', options)).toBe('')
		expect(renderMarkdown('---\nauthor: Patrizio\n---', options)).toBe('')
	})

	it('keeps ordinary Markdown rules and Setext headings outside closed front matter', () => {
		expect(renderMarkdown('---\n# Note', options)).toContain('<hr data-source-line="0">')
		expect(renderMarkdown('# Note\n\n---\nHeading\n---', options)).toContain('<h2 data-source-line="3">Heading</h2>')
	})

	it('serves relative media links with the attachment API', () => {
		const html = renderMarkdown('![x](../media/a%20b.png)\n\n[pdf](../attachments/c.pdf) [web](https://example.com)', options)
		expect(html).toContain('src="/apps/qownnotes/api/v1/attachment/42?path=..%2Fmedia%2Fa%2520b.png&amp;requesttoken=token%2B%2F%3D"')
		expect(html).toContain('href="/apps/qownnotes/api/v1/attachment/42?path=..%2Fattachments%2Fc.pdf&amp;inline=1&amp;requesttoken=token%2B%2F%3D" data-href="../attachments/c.pdf" target="_blank" rel="noopener noreferrer"')
		expect(html).toContain('href="https://example.com" data-href="https://example.com" target="_blank" rel="noopener noreferrer"')
	})

	it('renders links to notes in angle brackets like QOwnNotes Desktop', () => {
		const html = renderMarkdown('See <Journal.md>, <Work/My note.md#Second%20heading> and <attachments/a.pdf>', options)
		expect(html).toContain('data-href="Journal.md" target="_blank" rel="noopener noreferrer">Journal.md</a>')
		expect(html).toContain('data-href="Work/My%20note.md#Second%20heading" target="_blank" rel="noopener noreferrer">Work/My note.md#Second%20heading</a>')
		expect(html).toContain('data-href="attachments/a.pdf"')

		const other = renderMarkdown('`<Code.md>` <https://example.com/a.md> <user@example.com> <b>bold</b>\n\n    <Block.md>', options)
		expect(other).toContain('<code>&lt;Code.md&gt;</code>')
		expect(other).toContain('<code>&lt;Block.md&gt;\n</code>')
		expect(other).toContain('data-href="https://example.com/a.md"')
		expect(other).toContain('href="mailto:user@example.com"')
		expect(other).toContain('<b>bold</b>')
	})

	it('does not add the session token to external images or links', () => {
		const html = renderMarkdown('![remote](https://example.com/image.png) [remote](https://example.com/file.pdf)', options)
		expect(html).toContain('src="https://example.com/image.png"')
		expect(html).toContain('href="https://example.com/file.pdf"')
		expect(html).not.toContain('requesttoken')
	})

	it('uses the current request token when generating attachment URLs', () => {
		vi.mocked(getRequestToken).mockReturnValueOnce('new&token')
		expect(attachmentUrl('/api', 1, 'media/a.png')).toBe('/api/attachment/1?path=media%2Fa.png&requesttoken=new%26token')
		expect(attachmentUrl('/api', 1, 'attachments/a.m4a#t=1', true)).toBe('/api/attachment/1?path=attachments%2Fa.m4a&inline=1&requesttoken=token%2B%2F%3D')
	})

	it('removes scripts', () => {
		const html = renderMarkdown('<script>alert(1)</script><img src="x" onerror="alert(1)">\n\n[a](javascript:alert(1)) <a href="javascript:alert(2)">b</a>', options)
		expect(html).not.toContain('<script')
		expect(html).not.toContain('onerror')
		expect(html).not.toContain('href="javascript:')
	})

	it('renders inline and multiline display math with accessible MathML and source lines', () => {
		const html = renderMarkdown('Inline $ x_i^2 < 3 $.\n\n$$\n\\frac{1}{2}\n$$\n\nDone.', options)
		expect(html.match(/class="katex"/gu)).toHaveLength(2)
		expect(html).toContain('<p data-source-line="2"><span class="katex-display">')
		expect(html).toContain('<math')
		expect(html).toContain('<mfrac>')
		expect(html).toContain('<p data-source-line="6">Done.</p>')
	})

	it('leaves currency, code, escaped delimiters and unclosed math as text', () => {
		const html = renderMarkdown('Pay $5 or $10. `code $x$` and \\$a\\$. $$$b$$$ and $unclosed.\n\n```\n$$x$$\n```\n\n    $y$', options)
		expect(html).not.toContain('class="katex')
		expect(html).toContain('Pay $5 or $10.')
		expect(html).toContain('<code>code $x$</code> and $a$. $$$b$$$ and $unclosed.')
		expect(html).toContain('<code data-source-line="2">$$x$$\n</code>')
		expect(html).toContain('<code>$y$\n</code>')
	})

	it('preserves escaped dollars inside math and falls back to source for unsupported commands', () => {
		const html = renderMarkdown('$x+\\$5$ $\\unknown{<b>}$', options)
		expect(html.match(/class="katex"/gu)).toHaveLength(1)
		expect(html).toContain('$\\unknown{&lt;b&gt;}$')
		expect(renderMarkdown('$\\includegraphics{https://example.com/image.png}$', options)).not.toContain('<img')
	})

	it('preserves formula source in headings and when rendering is switched off', () => {
		const content = '# Equation $x_i$\n\n$$\\frac{1}{2}$$'
		expect(noteHeadings(content)).toEqual([{ level: 1, text: 'Equation $x_i$', line: 0 }])
		const html = renderMarkdown(content, { ...options, renderLatexMath: false })
		expect(html).toContain('<h1 data-source-line="0">Equation $x_i$</h1>')
		expect(html).toContain('$$\\frac{1}{2}$$')
		expect(html).not.toContain('class="katex')
		expect(renderMarkdown('![Equation $x_i$](image.png)', options)).toContain('alt="Equation $x_i$"')
	})

	it('highlights code blocks once their language is loaded', async () => {
		const content = '```python\ndef answer():\n    return 42  # comment\n```\n\n```unknown\n<b>\n```'
		const loaded = vi.fn()
		const before = renderMarkdown(content, { ...options, onCodeLanguagesLoaded: loaded })
		expect(before).toContain('class="language-python">def answer():')
		expect(before).toContain('class="language-unknown">&lt;b&gt;')
		await vi.waitFor(() => expect(loaded).toHaveBeenCalledOnce())
		expect(languages.find((language) => language.name === 'Python').support).toBeDefined()

		const after = renderMarkdown(content, { ...options, onCodeLanguagesLoaded: loaded })
		expect(after).toContain('<span class="qn-code-keyword">def</span>')
		expect(after).toContain('<span class="qn-code-number">42</span>')
		expect(after).toContain('<span class="qn-code-comment"># comment</span>')
		expect(after).toContain('class="language-unknown">&lt;b&gt;')
		expect(loaded).toHaveBeenCalledOnce()
	})

	it('renders task lists', () => {
		const html = renderMarkdown('- [ ] open\n- [x] done', options)
		expect(html.match(/task-list-item-checkbox/g)).toHaveLength(2)
		expect(html).toContain('checked')
	})

	it('toggles tasks outside of code blocks', () => {
		const content = '- [ ] one\n```\n- [ ] code\n```\n1. [x] two\n* [ ] three'
		expect(toggleTask(content, 0)).toBe('- [x] one\n```\n- [ ] code\n```\n1. [x] two\n* [ ] three')
		expect(toggleTask(content, 1)).toBe('- [ ] one\n```\n- [ ] code\n```\n1. [ ] two\n* [ ] three')
		expect(toggleTask(content, 2)).toBe('- [ ] one\n```\n- [ ] code\n```\n1. [x] two\n* [x] three')
		expect(toggleTask(content, 3)).toBe(content)
	})

	it('resolves relative links', () => {
		expect(isRelativeLink('media/a.png')).toBe(true)
		expect(isRelativeLink('https://example.com')).toBe(false)
		expect(isRelativeLink('/absolute')).toBe(false)
		expect(isRelativeLink('#anchor')).toBe(false)
		expect(resolveRelativePath('Work', '../media/a%20b.png')).toBe('media/a b.png')
		expect(resolveRelativePath('', '../outside.png')).toBeNull()
		expect(attachmentUrl('/api', 1, 'media/a.png?x#y')).toBe('/api/attachment/1?path=media%2Fa.png&requesttoken=token%2B%2F%3D')
	})
})
