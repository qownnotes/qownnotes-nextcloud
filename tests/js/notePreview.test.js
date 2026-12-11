/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import NotePreview from '../../src/components/NotePreview.vue'
import { toggleTask } from '../../src/utils/markdown.js'

vi.mock('../../src/api.js', () => ({ API_BASE: '/apps/qownnotes/api/v1' }))

let app
let container

afterEach(() => {
	app?.unmount()
	container?.remove()
})

/**
 * Mounts the preview with the same shared draft binding as the note editor.
 *
 * @param {object} content reactive draft text
 * @param {object} props extra preview props
 */
function mountPreview(content, props = {}) {
	container = document.createElement('div')
	document.body.append(container)
	app = createApp({
		render: () => h(NotePreview, {
			content: content.value,
			noteId: 1,
			onToggleTask: (index) => { content.value = toggleTask(content.value, index) },
			...props,
		}),
	})
	app.mount(container)
}

describe('live note preview', () => {
	it('renders draft edits immediately without a server save', async () => {
		const content = ref('# Original')
		mountPreview(content)
		expect(container.querySelector('h1').textContent).toBe('Original')
		content.value = '# Draft\n\n**Typed text**'
		await nextTick()
		expect(container.querySelector('h1').textContent).toBe('Draft')
		expect(container.querySelector('strong').textContent).toBe('Typed text')
	})

	it('shares task changes with the editor draft without changing front matter', async () => {
		const frontMatter = '---\r\nitems:\r\n  - [ ] metadata\r\n---\r\n'
		const content = ref(`${frontMatter}- [ ] task`)
		mountPreview(content)
		expect(container.querySelectorAll('input')).toHaveLength(1)
		container.querySelector('input').click()
		await nextTick()
		expect(content.value).toBe(`${frontMatter}- [x] task`)
		expect(container.querySelector('input').checked).toBe(true)
	})

	it('keeps embedded tasks read-only and forwards links with the source note context', async () => {
		const content = ref('![[Project]]\n\n- [ ] Host task')
		const source = ref({ id: 2, title: 'Project', content: '# Heading\n\n- [ ] Source task\n\n[Jump](#Heading)' })
		const openLink = vi.fn()
		const openNote = vi.fn()
		mountPreview(content, {
			resolveEmbed: () => source.value,
			noteHref: (id) => `/note/${id}`,
			onOpenLink: openLink,
			onOpenNote: openNote,
		})
		const [embeddedTask, hostTask] = container.querySelectorAll('input')
		expect(embeddedTask.disabled).toBe(true)
		embeddedTask.click()
		expect(content.value).toBe('![[Project]]\n\n- [ ] Host task')
		container.querySelector('[data-href="#Heading"]').click()
		expect(openLink).toHaveBeenCalledWith('#Heading', 2)
		container.querySelector('.note-embed-source').click()
		expect(openNote).toHaveBeenCalledWith(2, '')
		hostTask.click()
		await nextTick()
		expect(content.value).toBe('![[Project]]\n\n- [x] Host task')
		source.value = { ...source.value, content: 'Updated elsewhere' }
		await nextTick()
		expect(container.querySelector('.note-embed').textContent).toContain('Updated elsewhere')
	})
})
