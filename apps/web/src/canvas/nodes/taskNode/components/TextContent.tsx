import React from 'react'
import { PanelCard } from '../../../../ui/PanelCard'

type TextContentProps = {
  html: string
  selected: boolean
  textEditorFocused: boolean
  textBackgroundTint: string
  textColor: string
  textFontSize: number
  textFontWeight: React.CSSProperties['fontWeight']
  editorRef: React.RefObject<HTMLDivElement>
  onFocus: React.FocusEventHandler<HTMLDivElement>
  onInput: React.FormEventHandler<HTMLDivElement>
  onCompositionStart: React.CompositionEventHandler<HTMLDivElement>
  onCompositionEnd: React.CompositionEventHandler<HTMLDivElement>
  onBlur: React.FocusEventHandler<HTMLDivElement>
  readOnly?: boolean
}

type TextContentPreviewProps = {
  html: string
  textBackgroundTint: string
  textColor: string
  textFontSize: number
  textFontWeight: React.CSSProperties['fontWeight']
}

const textContentPanelStyle = (textBackgroundTint: string): React.CSSProperties => ({
  width: '100%',
  backgroundColor: textBackgroundTint,
  display: 'flex',
  flex: 1,
  minHeight: 0,
})

const textContentBodyStyle = (
  textColor: string,
  textFontSize: number,
  textFontWeight: React.CSSProperties['fontWeight'],
): React.CSSProperties => ({
  flex: 1,
  minHeight: 0,
  height: '100%',
  outline: 'none',
  border: 'none',
  background: 'transparent',
  color: textColor,
  fontSize: textFontSize,
  fontWeight: textFontWeight,
  lineHeight: 1.5,
  padding: 0,
  overflowY: 'auto',
  paddingRight: 4,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
})

function TextContent({
  html,
  selected,
  textEditorFocused,
  textBackgroundTint,
  textColor,
  textFontSize,
  textFontWeight,
  editorRef,
  onFocus,
  onInput,
  onCompositionStart,
  onCompositionEnd,
  onBlur,
  readOnly = false,
}: TextContentProps) {
  const editable = selected && !readOnly

  // The lazy editor can mount after its parent's effects have already run.
  // Own DOM synchronization here so the first painted editor contains its text.
  React.useLayoutEffect(() => {
    const editor = editorRef.current
    if (!editor || document.activeElement === editor) return
    if (editor.innerHTML !== html) editor.innerHTML = html
  }, [editorRef, html, textEditorFocused])

  const editorClassName = [
    'tc-task-node__text-editor-input',
    'nodrag nopan',
    readOnly ? 'tc-task-node__text-editor-input--readonly' : '',
  ].filter(Boolean).join(' ')

  return (
    <PanelCard
      className="tc-task-node__text-editor-panel nowheel"
      padding="compact"
      style={textContentPanelStyle(textBackgroundTint)}
    >
      <div
        ref={editorRef}
        className={editorClassName}
        data-canvas-text-selection
        contentEditable={editable}
        suppressContentEditableWarning
        onFocus={onFocus}
        onInput={onInput}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={onCompositionEnd}
        onBlur={onBlur}
        tabIndex={0}
        style={textContentBodyStyle(textColor, textFontSize, textFontWeight)}
      />
    </PanelCard>
  )
}

const LARGE_HTML_PREVIEW_THRESHOLD = 4000
const LARGE_HTML_PREVIEW_SCAN_LIMIT = 24000
const LARGE_HTML_PREVIEW_TEXT_LIMIT = 1600

export function extractLargeHtmlPreviewText(html: string, maxChars = LARGE_HTML_PREVIEW_TEXT_LIMIT): string {
  const sample = html.length > LARGE_HTML_PREVIEW_SCAN_LIMIT ? html.slice(0, LARGE_HTML_PREVIEW_SCAN_LIMIT) : html
  const plain = sample
    .replace(/<(?:br\s*\/?|\/(?:p|div|li|h[1-6]|blockquote|tr))>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (plain.length <= maxChars && html.length <= LARGE_HTML_PREVIEW_SCAN_LIMIT) return plain
  return `${plain.slice(0, maxChars).trimEnd()}\n…`
}

function TextContentPreview({
  html,
  textBackgroundTint,
  textColor,
  textFontSize,
  textFontWeight,
}: TextContentPreviewProps) {
  const isLargeHtml = html.length > LARGE_HTML_PREVIEW_THRESHOLD
  const largePreviewText = React.useMemo(
    () => (isLargeHtml ? extractLargeHtmlPreviewText(html) : ''),
    [html, isLargeHtml],
  )
  return (
    <PanelCard
      className="tc-task-node__text-editor-panel tc-task-node__text-editor-panel--preview nowheel"
      padding="compact"
      style={textContentPanelStyle(textBackgroundTint)}
    >
      {isLargeHtml ? (
        <div
          className="tc-task-node__text-editor-input tc-task-node__text-editor-input--readonly"
          style={textContentBodyStyle(textColor, textFontSize, textFontWeight)}
        >
          {largePreviewText}
        </div>
      ) : (
        <div
          className="tc-task-node__text-editor-input tc-task-node__text-editor-input--readonly"
          style={textContentBodyStyle(textColor, textFontSize, textFontWeight)}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
    </PanelCard>
  )
}

const _TextContent = React.memo(TextContent)
export { _TextContent as TextContent }
const _TextContentPreview = React.memo(TextContentPreview)
export { _TextContentPreview as TextContentPreview }
