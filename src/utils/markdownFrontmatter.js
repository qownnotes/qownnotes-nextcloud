/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { yamlFrontmatter } from '@codemirror/lang-yaml'
import { Language, languageDataProp, LanguageSupport } from '@codemirror/language'
import { Parser } from '@lezer/common'

/**
 * @param {import('@lezer/common').Input} input the parser input
 * @return {boolean} whether the note starts with a closed front matter block
 */
function hasFrontmatter(input) {
	if (input.length < 7 || input.read(0, 4) !== '---\n') {
		return false
	}
	if (!input.lineChunks) {
		return /(?:^|\n)---(?:\n|$)/u.test(input.read(4, input.length))
	}
	// CodeMirror provides one line or line break per chunk. Stop at the closing
	// delimiter rather than copying the entire note into a string.
	for (let pos = 4; pos < input.length;) {
		const chunk = input.chunk(pos)
		if (chunk === '---') {
			return true
		}
		pos += chunk.length
	}
	return false
}

/**
 * Keep ordinary Markdown parsing when an opening `---` has no closing delimiter.
 *
 * @param {LanguageSupport} markdown the Markdown language support
 * @return {LanguageSupport} Markdown with optional YAML front matter
 */
export function withFrontmatter(markdown) {
	const frontmatter = yamlFrontmatter({ content: markdown })
	const parser = new (class extends Parser {
		createParse(input, fragments, ranges) {
			const { language } = ranges[0].from === 0 && hasFrontmatter(input) ? frontmatter : markdown
			// Adding or removing a delimiter can switch the entire document's parse.
			const reusable = fragments.filter(({ tree }) => tree.prop(languageDataProp) === language.data)
			return language.parser.startParse(input, reusable, ranges)
		}
	})()
	return new LanguageSupport(new Language(frontmatter.language.data, parser, [], frontmatter.language.name), markdown.support)
}
