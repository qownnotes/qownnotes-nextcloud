/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import katex from 'katex'
import { matchMath } from './mathSyntax.js'

/**
 * Register math with the existing Markdown parser, before its inline formatting rules.
 *
 * @param {import('markdown-it').default} markdownIt the preview parser
 */
export function markdownMath(markdownIt) {
	markdownIt.inline.ruler.after('backticks', 'latex_math', (state, silent) => {
		const match = matchMath(state.src, state.pos, state.posMax)
		if (!match) {
			return false
		}
		if (!silent) {
			const token = state.push('latex_math', '', 0)
			token.content = state.src.slice(state.pos, match.end)
			token.meta = { display: match.display, latex: state.src.slice(match.from, match.to) }
		}
		state.pos = match.end
		return true
	})

	// Markdown-it's plain-text serializer otherwise drops custom tokens from image descriptions.
	const renderInlineAsText = markdownIt.renderer.renderInlineAsText
	markdownIt.renderer.renderInlineAsText = function(tokens, options, env) {
		return renderInlineAsText.call(this, tokens.map((token) => token.type === 'latex_math'
			? { type: 'text', content: token.content }
			: token), options, env)
	}

	markdownIt.renderer.rules.latex_math = (tokens, index, options, env) => {
		const { content, meta: { display, latex } } = tokens[index]
		if (env.renderLatexMath && latex.length <= 2048 && env.mathBudget.remaining-- > 0) {
			try {
				// Use fresh options for each expression so definitions cannot leak between formulas or notes.
				return katex.renderToString(latex.trim(), {
					displayMode: display,
					trust: false,
					maxExpand: 100,
					maxSize: 20,
					strict: 'error',
				})
			} catch {
				// Unsupported or incomplete math should stay readable as source.
			}
		}
		const source = markdownIt.utils.escapeHtml(content)
		return display ? `<span class="qn-math-source">${source}</span>` : source
	}
}
