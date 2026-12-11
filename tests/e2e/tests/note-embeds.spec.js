/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { expect, test } from '@playwright/test'
import { apiClient, APP_PATH, login, navigationEntry, uniqueName } from './helpers.js'

test('inserts a note section, previews it read-only, and opens the sources of its links', async ({ page, baseURL }) => {
	const api = await apiClient(baseURL)
	const folder = uniqueName('E2E embeds')
	const hostTitle = uniqueName('E2E embed host')
	const sourceTitle = uniqueName('E2E embed source')
	const linkedTitle = uniqueName('E2E linked note')
	const original = `# ${sourceTitle}\n\n## Next *steps*\n\n- [ ] Source task\n\n[Related](${encodeURIComponent(linkedTitle)}.md)\n\n## Other section\n\nNot embedded`
	let host
	try {
		await api.post('subfolders', { path: folder })
		const source = await api.post('notes', { title: sourceTitle, category: folder, content: original })
		const linked = await api.post('notes', { title: linkedTitle, category: folder, content: `# ${linkedTitle}` })
		host = await api.post('notes', { title: hostTitle, content: `# ${hostTitle}\n\nBefore the embed` })
		await login(page)
		await page.goto(`${APP_PATH}/note/${host.id}`)
		const editor = page.locator('.cm-content')
		await editor.click()
		await page.keyboard.press('ControlOrMeta+End')
		await page.locator('.note-editor__actions').getByRole('button', { name: 'Actions', exact: true }).click()
		await page.getByText('Insert note embed', { exact: true }).click()
		const picker = page.getByRole('dialog', { name: 'Insert note embed' })
		await picker.getByRole('textbox', { name: 'Search notes' }).fill(sourceTitle)
		await picker.getByRole('button', { name: `${sourceTitle} (${folder})`, exact: true }).click()
		await picker.getByRole('combobox', { name: 'Section to embed' }).selectOption('Next steps')
		await picker.getByRole('button', { name: 'Insert note embed', exact: true }).click()
		const markup = `![[${sourceTitle}#Next steps]]`
		const highlighted = editor.locator('.cm-qn-embed')
		await expect(highlighted).toHaveText(markup)
		await expect.poll(async () => (await api.get(`notes/${host.id}`)).content).toBe(`# ${hostTitle}\n\nBefore the embed\n${markup}`)

		const [tab] = await Promise.all([
			page.context().waitForEvent('page', { timeout: 10000 }),
			highlighted.click({ modifiers: ['ControlOrMeta', 'Shift'] }),
		])
		await expect(tab).toHaveURL(new RegExp(`/note/${source.id}`, 'u'))
		await expect(tab.locator('.cm-activeLine')).toHaveText('## Next *steps*')
		await tab.close()

		await highlighted.click({ modifiers: ['ControlOrMeta'] })
		await expect(page).toHaveURL(new RegExp(`/note/${source.id}`, 'u'))
		await expect(editor.locator('.cm-activeLine')).toHaveText('## Next *steps*')
		await page.goBack()

		await page.getByRole('button', { name: 'Preview', exact: true }).click()
		const embed = page.locator('.note-preview .note-embed')
		await expect(embed.getByRole('heading', { name: 'Next steps' })).toBeVisible()
		await expect(embed.getByRole('checkbox')).toBeDisabled()
		await expect(embed).not.toContainText('Not embedded')
		await embed.getByRole('link', { name: 'Related' }).click()
		await expect(page).toHaveURL(new RegExp(`/note/${linked.id}`, 'u'))
		await page.goBack()
		await embed.locator('.note-embed-source').click()
		await expect(page).toHaveURL(new RegExp(`/note/${source.id}`, 'u'))
		expect((await api.get(`notes/${source.id}`)).content).toBe(original)
	} finally {
		if (host) {
			await api.delete(`notes/${host.id}`)
		}
		await api.delete(`subfolders?path=${encodeURIComponent(folder)}`)
		await api.dispose()
	}
})

test('marks missing embeds and remembers disabling embeds in this browser', async ({ page, baseURL }) => {
	const api = await apiClient(baseURL)
	const title = uniqueName('E2E missing embed')
	const missing = `![[${uniqueName('Absent note')}]]`
	const host = await api.post('notes', { title, content: `# ${title}\n\n${missing}` })
	try {
		await login(page)
		await page.goto(`${APP_PATH}/note/${host.id}`)
		await expect(page.locator('.cm-qn-embed-broken')).toHaveText(missing)
		await navigationEntry(page, 'Settings').click()
		const settings = page.getByRole('dialog', { name: 'QOwnNotes settings' })
		await settings.getByText('Enable note embeds', { exact: true }).click()
		await settings.getByRole('button', { name: 'Save', exact: true }).click()
		await expect(settings).not.toBeVisible()
		await page.reload()
		await expect(page.locator('.cm-content')).toContainText(missing)
		await expect(page.locator('.cm-qn-embed')).toHaveCount(0)
		await page.getByRole('button', { name: 'Preview', exact: true }).click()
		await expect(page.locator('.note-preview')).toContainText(missing)
		await expect(page.locator('.note-preview .note-embed')).toHaveCount(0)
	} finally {
		await api.delete(`notes/${host.id}`)
		await api.dispose()
	}
})
