<!--
  - SPDX-FileCopyrightText: 2026 Patrizio Bekerle <patrizio@bekerle.com>
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<div ref="container" class="markdown-editor" />
</template>

<script>
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import { drawSelection, EditorView, highlightActiveLine, keymap, placeholder } from '@codemirror/view'
import { insertCodeBlock, insertNoteEmbed, insertTaskAbove, linkClicking, markdownEditorHighlighting, noteEmbedAt, noteEmbedHighlighting, openLinkAtCursor, toggleTaskCheckbox, toggleTaskList } from '../utils/markdownEditor.js'
import { createSearchPanel, searchPanelTheme } from '../utils/searchPanel.js'

const theme = EditorView.theme({
	'&': {
		height: '100%',
		fontSize: 'var(--default-font-size)',
		backgroundColor: 'var(--color-main-background)',
		color: 'var(--color-main-text)',
	},
	'.cm-scroller': {
		fontFamily: 'var(--font-face)',
		lineHeight: '1.6',
	},
	'.cm-content': {
		padding: '16px 0',
		caretColor: 'var(--color-main-text)',
	},
	// drawSelection renders its own cursor instead of the native caret
	'.cm-cursor, .cm-dropCursor': {
		borderLeftColor: 'var(--color-main-text)',
	},
	'.cm-line': {
		padding: '0 4px',
	},
	'&.cm-focused': {
		outline: 'none',
	},
	// Line backgrounds are drawn above the selection layer, so they must be translucent to keep the selection visible
	'.cm-activeLine': {
		backgroundColor: 'color-mix(in srgb, var(--color-main-text) 4%, transparent)',
	},
	'&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
		backgroundColor: 'color-mix(in srgb, var(--color-primary-element) 35%, transparent) !important',
	},
	'.cm-line.cm-qn-code-block': {
		padding: '0 8px',
		fontFamily: 'var(--font-face-monospace, monospace)',
		backgroundColor: 'color-mix(in srgb, var(--color-main-text) 6%, transparent)',
	},
	'.cm-line.cm-qn-code-block.cm-activeLine': {
		backgroundColor: 'color-mix(in srgb, var(--color-main-text) 10%, transparent)',
	},
	'.cm-qn-code-block-first': {
		borderStartStartRadius: 'var(--border-radius)',
		borderStartEndRadius: 'var(--border-radius)',
	},
	'.cm-qn-code-block-last': {
		borderEndStartRadius: 'var(--border-radius)',
		borderEndEndRadius: 'var(--border-radius)',
	},
	'.cm-panels': {
		backgroundColor: 'var(--color-main-background)',
		color: 'var(--color-main-text)',
	},
})

export default {
	name: 'MarkdownEditor',

	props: {
		modelValue: {
			type: String,
			required: true,
		},

		readonly: {
			type: Boolean,
			default: false,
		},

		placeholder: {
			type: String,
			default: '',
		},

		resolveNoteEmbed: {
			type: Function,
			default: null,
		},
	},

	emits: ['update:modelValue', 'scroll', 'openLink', 'openEmbed', 'insertLink'],

	watch: {
		modelValue(value) {
			// Changes from outside, e.g. when the newer text of another client is taken over
			if (this.view && value !== this.view.state.doc.toString()) {
				this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: value } })
			}
		},

		readonly(value) {
			this.view?.dispatch({ effects: this.readonlyCompartment.reconfigure(this.readonlyExtensions(value)) })
		},

		resolveNoteEmbed(resolveEmbed) {
			this.view?.dispatch({ effects: this.embedCompartment.reconfigure(resolveEmbed ? noteEmbedHighlighting(resolveEmbed) : []) })
		},
	},

	created() {
		// Not reactive: CodeMirror manages its own state
		this.view = null
		this.readonlyCompartment = new Compartment()
		this.embedCompartment = new Compartment()
		// The scroll position set by scrollToLine, its scroll event is not passed on
		this.expectedScrollTop = null
	},

	mounted() {
		const openLink = (href) => this.$emit('openLink', href)
		this.view = new EditorView({
			parent: this.$refs.container,
			state: EditorState.create({
				doc: this.modelValue,
				extensions: [
					history(),
					drawSelection(),
					highlightActiveLine(),
					highlightSelectionMatches(),
					search({ top: true, createPanel: createSearchPanel }),
					searchPanelTheme,
					Prec.highest(keymap.of([{ key: 'Enter', run: insertTaskAbove }])),
					keymap.of([
						{ key: 'Alt-l', run: toggleTaskList, preventDefault: true },
						{ key: 'Mod-Shift-c', run: insertCodeBlock, preventDefault: true },
						{ key: 'Mod-l', run: () => this.openLinkDialog(), preventDefault: true },
						{ key: 'Mod-Shift-l', run: () => this.openLinkDialog('note'), preventDefault: true },
						// Like in QOwnNotes Desktop, Ctrl+Space toggles a checkbox or follows the link at the cursor
						{ key: 'Ctrl-Space', run: (view) => toggleTaskCheckbox(view) || this.openEmbedAt(view.state, view.state.selection.main.head) || openLinkAtCursor(view, openLink), preventDefault: true },
						...defaultKeymap,
						...historyKeymap,
						...searchKeymap,
						indentWithTab,
					]),
					markdownEditorHighlighting(),
					linkClicking(openLink, this.openEmbedAt),
					this.embedCompartment.of(this.resolveNoteEmbed ? noteEmbedHighlighting(this.resolveNoteEmbed) : []),
					EditorView.lineWrapping,
					placeholder(this.placeholder),
					theme,
					this.readonlyCompartment.of(this.readonlyExtensions(this.readonly)),
					EditorView.updateListener.of((update) => {
						if (update.docChanged) {
							this.$emit('update:modelValue', update.state.doc.toString())
						}
					}),
				],
			}),
		})
		this.view.scrollDOM.addEventListener('scroll', this.onScroll, { passive: true })
	},

	beforeUnmount() {
		this.view?.destroy()
	},

	methods: {
		toggleTaskList() {
			if (this.view && toggleTaskList(this.view)) {
				this.view.focus()
			}
		},

		insertCode() {
			if (this.view && insertCodeBlock(this.view)) {
				this.view.focus()
			}
		},

		insertEmbed(markup) {
			if (this.view && insertNoteEmbed(this.view, markup)) {
				this.view.focus()
			}
		},

		openEmbedAt(state, pos, newTab = false) {
			const embed = this.resolveNoteEmbed && noteEmbedAt(state, pos)
			if (!embed) {
				return false
			}
			const note = this.resolveNoteEmbed(embed.path)
			if (note) {
				this.$emit('openEmbed', note.id, embed.heading, newTab)
			}
			return true
		},

		openLinkDialog(tab = 'web') {
			if (this.view.state.readOnly) {
				return false
			}
			const { from, to } = this.view.state.selection.main
			this.$emit('insertLink', this.view.state.sliceDoc(from, to), tab)
			return true
		},

		selectedText() {
			if (!this.view) {
				return ''
			}
			const { from, to } = this.view.state.selection.main
			return this.view.state.sliceDoc(from, to)
		},

		readonlyExtensions(readonly) {
			return [EditorState.readOnly.of(readonly), EditorView.editable.of(!readonly)]
		},

		focus() {
			this.view?.focus()
		},

		/**
		 * The line at the top of the editor
		 *
		 * @return {number} the line (0-based, with the fraction of the line that is scrolled out of view)
		 */
		scrollLine() {
			const { scrollDOM, state } = this.view
			const { scrollTop, scrollHeight, clientHeight } = scrollDOM
			if (scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1) {
				return state.doc.lines
			}
			const height = scrollDOM.getBoundingClientRect().top - this.view.documentTop
			const block = this.view.lineBlockAtHeight(height)
			const line = state.doc.lineAt(block.from).number - 1
			const lines = state.doc.lineAt(block.to).number - line
			return line + Math.min(1, Math.max(0, (height - block.top) / (block.height || 1))) * lines
		},

		/**
		 * Scrolls a line to the top of the editor
		 *
		 * @param {number} line the line (0-based, with a fraction), see scrollLine
		 */
		scrollToLine(line) {
			if (!this.view) {
				return
			}
			const { scrollDOM, state } = this.view
			if (line >= state.doc.lines) {
				scrollDOM.scrollTop = scrollDOM.scrollHeight
			} else {
				const number = Math.max(0, Math.floor(line))
				const block = this.view.lineBlockAt(state.doc.line(number + 1).from)
				const lines = state.doc.lineAt(block.to).number - state.doc.lineAt(block.from).number + 1
				const top = block.top + (line - number) / lines * block.height
				// documentTop is the position of the first line on the screen
				scrollDOM.scrollTop = top + this.view.documentTop - scrollDOM.getBoundingClientRect().top + scrollDOM.scrollTop
			}
			this.expectedScrollTop = scrollDOM.scrollTop
		},

		/**
		 * Moves the cursor to the start of a line and scrolls it to the top, e.g. to jump to a heading
		 *
		 * @param {number} line the line (0-based)
		 */
		jumpToLine(line) {
			// A new editor measures its lines first
			window.requestAnimationFrame(() => {
				if (!this.view) {
					return
				}
				const { from } = this.view.state.doc.line(Math.min(Math.max(1, line + 1), this.view.state.doc.lines))
				this.view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: 'start' }) })
				this.view.focus()
			})
		},

		/**
		 * Scrolls a line to the top of a new editor, whose lines are not measured yet
		 *
		 * @param {number} line the line (0-based, with a fraction), see scrollLine
		 */
		revealLine(line) {
			// The heights of the lines that come into view are estimated until CodeMirror measured them
			window.requestAnimationFrame(() => {
				this.scrollToLine(line)
				window.requestAnimationFrame(() => this.scrollToLine(line))
			})
		},

		onScroll() {
			const expected = this.expectedScrollTop
			this.expectedScrollTop = null
			if (expected === null || Math.abs(this.view.scrollDOM.scrollTop - expected) > 1) {
				this.$emit('scroll', this.scrollLine())
			}
		},

		/**
		 * Inserts text at the cursor, replacing the selection
		 *
		 * @param {string} text the text
		 */
		insertText(text) {
			if (!this.view || this.view.state.readOnly) {
				return
			}
			this.view.dispatch(this.view.state.replaceSelection(text))
			this.view.focus()
		},
	},
}
</script>

<style scoped>
.markdown-editor {
	height: 100%;
}

/* Nextcloud styles contenteditable elements like input fields.
   The content fills the editor, so clicks below the text of short notes also place the cursor (Firefox only focuses the scroller there) */
.markdown-editor :deep(.cm-content) {
	width: auto;
	min-height: 100%;
	margin: 0;
	border: none;
	border-radius: 0;
	box-shadow: none;
	background-color: transparent;
}
</style>
