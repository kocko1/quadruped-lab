import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const labTheme = EditorView.theme({
  '&': {
    backgroundColor: '#090d14',
    color: '#e2e8f0',
    fontSize: '12px',
    fontFamily: '"JetBrains Mono", monospace',
    height: '100%'
  },
  '.cm-content': {
    caretColor: '#38bdf8',
    padding: '8px 0'
  },
  '.cm-scroller': {
    overflow: 'auto',
    maxHeight: '320px'
  },
  '.cm-gutters': {
    backgroundColor: '#0f172a',
    color: '#64748b',
    borderRight: '1px solid #1e293b'
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(56, 189, 248, 0.07)'
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#131b2b',
    color: '#38bdf8'
  },
  '&.cm-focused': {
    outline: 'none'
  },
  '.cm-selectionBackground, ::selection': {
    backgroundColor: 'rgba(56, 189, 248, 0.25) !important'
  }
}, { dark: true });

const labHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.keyword, color: '#38bdf8', fontWeight: '600' },
  { tag: tags.typeName, color: '#34d399' },
  { tag: tags.number, color: '#fbbf24' },
  { tag: tags.string, color: '#a7f3d0' },
  { tag: tags.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: tags.function(tags.variableName), color: '#7dd3fc' },
  { tag: tags.definition(tags.variableName), color: '#f8fafc' },
  { tag: tags.macroName, color: '#fb7185' }
]));

export function createCppEditor(containerEl, opts = {}) {
  if (!containerEl) throw new Error('Missing CodeMirror container');
  containerEl.innerHTML = '';

  const startState = EditorState.create({
    doc: String(opts.doc || ''),
    extensions: [
      lineNumbers(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      cpp(),
      labTheme,
      labHighlight,
      EditorView.updateListener.of((u) => {
        if (u.docChanged && typeof opts.onChange === 'function') {
          opts.onChange(u.state.doc.toString());
        }
      })
    ]
  });

  const view = new EditorView({
    state: startState,
    parent: containerEl
  });

  return {
    getValue: () => view.state.doc.toString(),
    setValue: (text) => {
      const next = String(text ?? '');
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: next }
      });
    },
    dispose: () => view.destroy()
  };
}
