/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createAppConfig } from '@nextcloud/vite-config'
import { join } from 'node:path'

// Builds js/qownnotes-main.mjs (web interface) and js/qownnotes-files.mjs (Files app action); the styles are
// bundled into the scripts
export default createAppConfig(
	{
		main: join(import.meta.dirname, 'src', 'main.js'),
		files: join(import.meta.dirname, 'src', 'files.js'),
	},
	{
		inlineCSS: {
			cssAssetsFilterFunction: ({ fileName }) => !fileName.startsWith('css/katex.min-'),
		},
		config: {
			build: {
				// Keep KaTeX fonts same-origin, including small fonts that Vite would make data URLs.
				assetsInlineLimit: (filePath) => /[/\\]katex[/\\]dist[/\\]fonts[/\\]/u.test(filePath) ? false : undefined,
			},
			test: {
				environment: 'jsdom',
				include: ['tests/js/**/*.test.js'],
			},
		},
	},
)
