/**
 * SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { Tag, tags } from '@lezer/highlight'
import { matchMath } from './mathSyntax.js'

export const mathCommand = Tag.define()
export const mathNumber = Tag.define()
export const mathOperator = Tag.define()

const MATH_STYLES = {
	MathMark: tags.processingInstruction,
	MathCommand: mathCommand,
	MathNumber: mathNumber,
	MathOperator: mathOperator,
}

export const markdownEditorMath = {
	defineNodes: ['MathSpan', ...Object.entries(MATH_STYLES).map(([name, style]) => ({ name, style }))],
	parseInline: [{
		name: 'MathSpan',
		after: 'InlineCode',
		parse(cx, next, pos) {
			if (next !== 36 /* $ */) {
				return -1
			}
			const match = matchMath(cx.text, pos - cx.offset)
			if (!match) {
				return -1
			}
			const from = cx.offset + match.from
			const to = cx.offset + match.to
			const end = cx.offset + match.end
			const marks = [cx.elt('MathMark', pos, from)]
			for (const { 0: text, index, groups } of cx.slice(from, to).matchAll(/(?<command>\\(?:[A-Za-z]+|[^\n]))|(?<number>\d+(?:\.\d+)?)|(?<operator>[-+*/=^_&<>])/gu)) {
				const name = groups.command ? 'MathCommand' : groups.number ? 'MathNumber' : 'MathOperator'
				marks.push(cx.elt(name, from + index, from + index + text.length))
			}
			marks.push(cx.elt('MathMark', to, end))
			return cx.addElement(cx.elt('MathSpan', pos, end, marks))
		},
	}],
}
