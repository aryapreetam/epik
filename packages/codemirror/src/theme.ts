import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import type { Extension } from '@codemirror/state';

/* ── IntelliJ Darcula Theme (Dark) ───────────────────────────────────────── */

export const intellijDarkHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: '#CF8E6D', fontWeight: 'bold' },
  { tag: [t.definitionKeyword, t.modifier], color: '#CF8E6D', fontWeight: 'bold' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#56A8F5' },
  { tag: [t.typeName, t.className, t.namespace], color: '#6CD8C9' },
  { tag: [t.string, t.special(t.string), t.character], color: '#6AAB73' },
  { tag: [t.number, t.integer, t.float], color: '#2AACB8' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#7A7E85', fontStyle: 'italic' },
  { tag: [t.operator, t.punctuation], color: '#BCBEC4' },
  { tag: [t.variableName, t.name], color: '#BCBEC4' },
  { tag: t.propertyName, color: '#C77DBB' },
  { tag: [t.annotation, t.meta], color: '#BBB529' },
  { tag: t.bool, color: '#CF8E6D', fontWeight: 'bold' },
  { tag: t.null, color: '#CF8E6D', fontWeight: 'bold' },
]);

export const intellijDarkTheme = EditorView.theme(
  {
    '&': {
      color: '#BCBEC4',
      backgroundColor: '#1E1F22',
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '14px',
      lineHeight: '1.6',
    },
    '.cm-content': {
      caretColor: '#DFE1E5',
      fontFamily: '"JetBrains Mono", monospace',
      padding: '12px 0',
    },
    '&.cm-focused .cm-cursor': {
      borderLeftColor: '#DFE1E5',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: '#214283 !important',
    },
    '.cm-selectionMatch': {
      backgroundColor: '#32593D',
    },
    '.cm-activeLine': {
      backgroundColor: '#26282E',
    },
    '.cm-gutters': {
      backgroundColor: '#1E1F22',
      color: '#5A5D63',
      border: 'none',
      paddingRight: '8px',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#26282E',
      color: '#A1A3AB',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 8px 0 16px',
      minWidth: '40px',
      textAlign: 'right',
    },
    '.cm-tooltip': {
      backgroundColor: '#2B2D30',
      border: '1px solid #393B40',
      borderRadius: '6px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
      overflow: 'visible',
    },
    '.cm-tooltip-autocomplete': {
      overflow: 'visible',
      '& > ul': {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '12.5px',
        maxHeight: '260px',
        overflowY: 'auto',
        overflowX: 'hidden',
        padding: '4px 0',
      },
      '& > ul > li': {
        padding: '4px 10px',
        color: '#DFE1E5',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
      },
      '& > ul > li[aria-selected]': {
        backgroundColor: '#3574F0',
        color: '#FFFFFF',
      },
      '& > ul > li[aria-selected] .cm-completionDetail': {
        color: 'rgba(255, 255, 255, 0.85)',
      },
      '& > ul > li[aria-selected] .cm-completionMatchedText': {
        color: '#FFDE59',
        fontWeight: 'bold',
      },
    },
    '.cm-completionLabel': {
      fontWeight: '500',
    },
    '.cm-completionDetail': {
      fontStyle: 'normal',
      color: '#868A91',
      fontSize: '11.5px',
      marginLeft: 'auto',
    },
    '.cm-completionMatchedText': {
      textDecoration: 'none',
      color: '#56A8F5',
      fontWeight: '600',
    },
    '.cm-completionIcon': {
      width: '18px',
      textAlign: 'center',
      fontSize: '10px',
      fontWeight: 'bold',
      padding: '1px 3px',
      borderRadius: '3px',
      marginRight: '2px',
      opacity: '0.9',
    },
    '.cm-completionIcon-function': {
      backgroundColor: 'rgba(86, 168, 245, 0.18)',
      color: '#56A8F5',
      '&:after': { content: '"m"' },
    },
    '.cm-completionIcon-extension': {
      backgroundColor: 'rgba(170, 59, 255, 0.18)',
      color: '#C084FC',
      '&:after': { content: '"ext"' },
    },
    '.cm-completionIcon-property': {
      backgroundColor: 'rgba(207, 142, 109, 0.18)',
      color: '#CF8E6D',
      '&:after': { content: '"p"' },
    },
    '.cm-completionIcon-variable': {
      backgroundColor: 'rgba(134, 138, 145, 0.18)',
      color: '#BCBEC4',
      '&:after': { content: '"v"' },
    },
    '.cm-completionIcon-class': {
      backgroundColor: 'rgba(108, 216, 201, 0.18)',
      color: '#6CD8C9',
      '&:after': { content: '"c"' },
    },
    '.cm-completionIcon-keyword': {
      backgroundColor: 'rgba(207, 142, 109, 0.18)',
      color: '#CF8E6D',
      '&:after': { content: '"k"' },
    },
    '.cm-tooltip.cm-completionInfo': {
      backgroundColor: '#26282B',
      border: '1px solid #393B40',
      borderRadius: '6px',
      padding: '10px 14px',
      fontSize: '12px',
      color: '#DFE1E5',
      maxWidth: '380px',
      minWidth: '240px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
      lineHeight: '1.45',
      marginLeft: '4px',
      zIndex: '100',
    },
    '.cm-completionInfo-right': {
      left: '100% !important',
      marginLeft: '4px !important',
    },
    '.cm-intellij-doc': {
      display: 'flex',
      flexDirection: 'column',
      gap: '6px',
    },
    '.cm-intellij-doc-header': {
      display: 'flex',
      alignItems: 'flex-start',
      gap: '8px',
    },
    '.cm-intellij-doc-badge': {
      fontSize: '9.5px',
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: '0.5px',
      padding: '2px 5px',
      borderRadius: '3px',
      flexShrink: '0',
      lineHeight: '1.2',
    },
    '.cm-intellij-doc-badge-ext': {
      backgroundColor: 'rgba(192, 132, 252, 0.2)',
      color: '#C084FC',
    },
    '.cm-intellij-doc-badge-fun, .cm-intellij-doc-badge-f, .cm-intellij-doc-badge-m': {
      backgroundColor: 'rgba(86, 168, 245, 0.2)',
      color: '#56A8F5',
    },
    '.cm-intellij-doc-badge-p': {
      backgroundColor: 'rgba(207, 142, 109, 0.2)',
      color: '#CF8E6D',
    },
    '.cm-intellij-doc-badge-c': {
      backgroundColor: 'rgba(108, 216, 201, 0.2)',
      color: '#6CD8C9',
    },
    '.cm-intellij-doc-sig': {
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '12px',
      lineHeight: '1.35',
      wordBreak: 'break-word',
    },
    '.cm-intellij-doc-name': {
      color: '#56A8F5',
      fontWeight: '600',
    },
    '.cm-intellij-doc-params': {
      color: '#BCBEC4',
    },
    '.cm-intellij-doc-ret': {
      color: '#6CD8C9',
      fontWeight: '500',
    },
    '.cm-intellij-doc-divider': {
      height: '1px',
      backgroundColor: '#393B40',
      margin: '2px 0',
    },
    '.cm-intellij-doc-body': {
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      fontSize: '11.5px',
      color: '#BCBEC4',
      lineHeight: '1.45',
      whiteSpace: 'normal',
    },
  },
  { dark: true }
);

/* ── IntelliJ Light Theme ───────────────────────────────────────────────── */

export const intellijLightHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: '#0033B3', fontWeight: 'bold' },
  { tag: [t.definitionKeyword, t.modifier], color: '#0033B3', fontWeight: 'bold' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#00627A' },
  { tag: [t.typeName, t.className, t.namespace], color: '#174AD4' },
  { tag: [t.string, t.special(t.string), t.character], color: '#067D17' },
  { tag: [t.number, t.integer, t.float], color: '#1750EB' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#8C8C8C', fontStyle: 'italic' },
  { tag: [t.operator, t.punctuation], color: '#080808' },
  { tag: [t.variableName, t.name], color: '#080808' },
  { tag: t.propertyName, color: '#871094' },
  { tag: [t.annotation, t.meta], color: '#9E880D' },
  { tag: t.bool, color: '#0033B3', fontWeight: 'bold' },
  { tag: t.null, color: '#0033B3', fontWeight: 'bold' },
]);

export const intellijLightTheme = EditorView.theme(
  {
    '&': {
      color: '#080808',
      backgroundColor: '#FFFFFF',
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '14px',
      lineHeight: '1.6',
    },
    '.cm-content': {
      caretColor: '#000000',
      fontFamily: '"JetBrains Mono", monospace',
      padding: '12px 0',
    },
    '&.cm-focused .cm-cursor': {
      borderLeftColor: '#000000',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: '#A6D2FF !important',
    },
    '.cm-selectionMatch': {
      backgroundColor: '#B4E7B4',
    },
    '.cm-activeLine': {
      backgroundColor: '#F5F8FE',
    },
    '.cm-gutters': {
      backgroundColor: '#FFFFFF',
      color: '#8C8C8C',
      border: 'none',
      paddingRight: '8px',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#F5F8FE',
      color: '#262626',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 8px 0 16px',
      minWidth: '40px',
      textAlign: 'right',
    },
    '.cm-tooltip': {
      backgroundColor: '#FFFFFF',
      border: '1px solid #D5D8DF',
      borderRadius: '6px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
      overflow: 'visible',
    },
    '.cm-tooltip-autocomplete': {
      overflow: 'visible',
      '& > ul': {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '12.5px',
        maxHeight: '260px',
        overflowY: 'auto',
        overflowX: 'hidden',
        padding: '4px 0',
      },
      '& > ul > li': {
        padding: '4px 10px',
        color: '#1C1C1C',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
      },
      '& > ul > li[aria-selected]': {
        backgroundColor: '#3574F0',
        color: '#FFFFFF',
      },
      '& > ul > li[aria-selected] .cm-completionDetail': {
        color: 'rgba(255, 255, 255, 0.85)',
      },
      '& > ul > li[aria-selected] .cm-completionMatchedText': {
        color: '#FFFFFF',
        fontWeight: 'bold',
      },
    },
    '.cm-completionLabel': {
      fontWeight: '500',
    },
    '.cm-completionDetail': {
      fontStyle: 'normal',
      color: '#707070',
      fontSize: '11.5px',
      marginLeft: 'auto',
    },
    '.cm-completionMatchedText': {
      textDecoration: 'none',
      color: '#00627A',
      fontWeight: '600',
    },
    '.cm-tooltip.cm-completionInfo': {
      backgroundColor: '#F7F8FA',
      border: '1px solid #D5D8DF',
      borderRadius: '6px',
      padding: '10px 14px',
      fontSize: '12px',
      color: '#1C1C1C',
      maxWidth: '380px',
      minWidth: '240px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
      lineHeight: '1.45',
      marginLeft: '4px',
      zIndex: '100',
    },
    '.cm-completionInfo-right': {
      left: '100% !important',
      marginLeft: '4px !important',
    },
    '.cm-intellij-doc': {
      display: 'flex',
      flexDirection: 'column',
      gap: '6px',
    },
    '.cm-intellij-doc-header': {
      display: 'flex',
      alignItems: 'flex-start',
      gap: '8px',
    },
    '.cm-intellij-doc-badge': {
      fontSize: '9.5px',
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: '0.5px',
      padding: '2px 5px',
      borderRadius: '3px',
      flexShrink: '0',
      lineHeight: '1.2',
    },
    '.cm-intellij-doc-badge-ext': {
      backgroundColor: 'rgba(128, 0, 255, 0.12)',
      color: '#7B1FA2',
    },
    '.cm-intellij-doc-badge-fun, .cm-intellij-doc-badge-f, .cm-intellij-doc-badge-m': {
      backgroundColor: 'rgba(0, 98, 122, 0.12)',
      color: '#00627A',
    },
    '.cm-intellij-doc-badge-p': {
      backgroundColor: 'rgba(135, 16, 148, 0.12)',
      color: '#871094',
    },
    '.cm-intellij-doc-badge-c': {
      backgroundColor: 'rgba(23, 74, 212, 0.12)',
      color: '#174AD4',
    },
    '.cm-intellij-doc-sig': {
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '12px',
      lineHeight: '1.35',
      wordBreak: 'break-word',
    },
    '.cm-intellij-doc-name': {
      color: '#00627A',
      fontWeight: '600',
    },
    '.cm-intellij-doc-params': {
      color: '#4A4A4A',
    },
    '.cm-intellij-doc-ret': {
      color: '#174AD4',
      fontWeight: '500',
    },
    '.cm-intellij-doc-divider': {
      height: '1px',
      backgroundColor: '#E0E0E0',
      margin: '2px 0',
    },
    '.cm-intellij-doc-body': {
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      fontSize: '11.5px',
      color: '#4A4A4A',
      lineHeight: '1.45',
      whiteSpace: 'normal',
    },
  },
  { dark: false }
);

export function getIntelliJTheme(isDark = true): Extension {
  return [
    isDark ? intellijDarkTheme : intellijLightTheme,
    syntaxHighlighting(isDark ? intellijDarkHighlightStyle : intellijLightHighlightStyle),
  ];
}
