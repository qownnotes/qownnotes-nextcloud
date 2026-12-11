/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { expect, test } from '@playwright/test'
import { apiClient, APP_PATH, login, navigationEntry, uniqueName } from './helpers.js'

test('renders LaTeX with local fonts and remembers showing the source instead', async ({ page, baseURL }) => {
	const api = await apiClient(baseURL)
	const title = uniqueName('E2E math')
	const content = `# ${title}\n\nInline $x^2$.\n\n$$\n\\frac{1}{2}\n$$`
	const note = await api.post('notes', { title, content })
	try {
		await login(page)
		await page.goto(`${APP_PATH}/note/${note.id}`)
		const command = page.locator('.cm-content span').getByText('\\frac', { exact: true })
		await expect(command).toBeVisible()
		await page.getByRole('button', { name: 'Preview', exact: true }).click()
		const preview = page.locator('.note-preview')
		await expect(preview.locator('.katex')).toHaveCount(2)
		await expect(preview.locator('.katex-display .katex-html')).toBeVisible()
		await expect(preview.locator('.katex-display')).toHaveCSS('text-align', 'center')
		await expect.poll(() => page.evaluate(async () => {
			const faces = await document.fonts.load('1em KaTeX_Main')
			return faces.some(({ status }) => status === 'loaded')
		})).toBe(true)

		await navigationEntry(page, 'Settings').click()
		const settings = page.getByRole('dialog', { name: 'QOwnNotes settings' })
		await settings.getByText('Render LaTeX math in the preview', { exact: true }).click()
		await settings.getByRole('button', { name: 'Save', exact: true }).click()
		await expect(settings).not.toBeVisible()
		await expect(preview.locator('.katex')).toHaveCount(0)
		await page.reload()
		await expect(preview).toContainText('$x^2$')
		await expect(preview).toContainText('\\frac{1}{2}')
		await expect(preview.locator('.katex')).toHaveCount(0)
		expect((await api.get(`notes/${note.id}`)).content).toBe(content)
	} finally {
		await api.delete(`notes/${note.id}`)
		await api.dispose()
	}
})
