<script lang="ts">
  // Éditeur de code de l'atelier (R-015) : CodeMirror 6, langue `.weave`
  // (TOML puis Rhai), complétion de l'API et des paramètres, erreurs du
  // moteur soulignées à leur ligne. Couleurs : jetons du thème seulement.
  import { onMount } from 'svelte';
  import { EditorState } from '@codemirror/state';
  import { Decoration, EditorView, MatchDecorator, ViewPlugin, WidgetType, keymap, lineNumbers, highlightActiveLine, drawSelection, type DecorationSet, type ViewUpdate } from '@codemirror/view';
  import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
  import { HighlightStyle, syntaxHighlighting, bracketMatching, indentOnInput } from '@codemirror/language';
  import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
  import { linter, lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
  import { searchKeymap } from '@codemirror/search';
  import { tags } from '@lezer/highlight';
  import { weaveCompletion, weaveLanguage } from '../lib/workshop/weave-lang';

  export type Mark = { line: number; column?: number; message: string; severity: 'error' | 'warning' };

  let { value, onchange, marks = [], readonly = false }: { value: string; onchange: (text: string) => void; marks?: Mark[]; readonly?: boolean } = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;

  const highlight = HighlightStyle.define([
    { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword], color: 'var(--accent-text)' },
    { tag: [tags.string, tags.special(tags.string)], color: 'var(--success)' },
    { tag: [tags.number, tags.bool, tags.atom], color: 'var(--warning)' },
    { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--text-muted)', fontStyle: 'italic' },
    { tag: [tags.heading, tags.meta, tags.propertyName], color: 'var(--text-primary)', fontWeight: '600' },
    { tag: [tags.variableName, tags.function(tags.variableName)], color: 'var(--text-primary)' },
  ]);

  const theme = EditorView.theme({
    '&': { height: '100%', color: 'var(--text-primary)', backgroundColor: 'var(--bg-control)', fontSize: 'var(--fs-sm)' },
    '.cm-content': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', caretColor: 'var(--accent)' },
    '.cm-gutters': { backgroundColor: 'var(--bg-panel)', color: 'var(--text-muted)', border: 'none', borderRight: '1px solid var(--border)' },
    '.cm-activeLine': { backgroundColor: 'var(--accent-tint)' },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--accent-tint) !important' },
    '.cm-tooltip': { backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border)' },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--accent)', color: 'var(--on-accent)' },
    '.cm-graph-fold': { padding: '0 4px', borderRadius: '3px', backgroundColor: 'var(--neutral-tint)', color: 'var(--text-muted)' },
    '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--danger)' },
    '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline wavy var(--warning)' },
  });

  /** Graphe encodé de l'en-tête (`# fabweave.graph …`) : replié en « ⋯ ». */
  class Folded extends WidgetType {
    toDOM() {
      const el = document.createElement('span');
      el.className = 'cm-graph-fold';
      el.textContent = '⋯';
      return el;
    }
  }
  const graphFold = new MatchDecorator({ regexp: /(?<=^# fabweave\.graph )\S+/g, decoration: () => Decoration.replace({ widget: new Folded() }) });
  const foldGraph = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = graphFold.createDeco(view);
      }
      update(u: ViewUpdate) {
        this.decorations = graphFold.updateDeco(u, this.decorations);
      }
    },
    { decorations: (v) => v.decorations, provide: (p) => EditorView.atomicRanges.of((view) => view.plugin(p)?.decorations ?? Decoration.none) },
  );

  /** Diagnostics de CodeMirror d'après les messages du moteur (lignes à partir de 1). */
  function diagnostics(state: EditorState): Diagnostic[] {
    return marks
      .filter((m) => m.line >= 1 && m.line <= state.doc.lines)
      .map((m) => {
        const line = state.doc.line(m.line);
        const from = Math.min(line.to, line.from + Math.max(0, (m.column ?? 1) - 1));
        return { from, to: Math.max(from + 1, line.to), severity: m.severity, message: m.message };
      });
  }

  onMount(() => {
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          history(),
          drawSelection(),
          highlightActiveLine(),
          bracketMatching(),
          closeBrackets(),
          indentOnInput(),
          weaveLanguage,
          syntaxHighlighting(highlight),
          autocompletion({ override: [weaveCompletion] }),
          lintGutter(),
          linter(null),
          keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, ...searchKeymap, indentWithTab]),
          EditorView.lineWrapping,
          foldGraph,
          EditorState.readOnly.of(readonly),
          theme,
          EditorView.updateListener.of((u) => {
            if (u.docChanged) onchange(u.state.doc.toString());
          }),
        ],
      }),
    });
    return () => view?.destroy();
  });

  // Texte remplacé de l'extérieur (graphe, autre modèle) : sans toucher au curseur sinon.
  $effect(() => {
    const v = value;
    if (view && v !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } });
  });

  $effect(() => {
    void marks;
    if (view) view.dispatch(setDiagnostics(view.state, diagnostics(view.state)));
  });
</script>

<div class="code" bind:this={host}></div>

<style>
  .code {
    height: 100%;
    min-height: 0;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }

  .code :global(.cm-editor) {
    height: 100%;
  }

  .code :global(.cm-editor.cm-focused) {
    outline: none;
  }
</style>
