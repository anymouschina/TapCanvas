import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('viewport-moving handle geometry', () => {
  it('leaves handles alone during viewport motion so their measured boxes never collapse', () => {
    const cssPath = resolve(process.cwd(), 'src/canvas/CanvasInteractionPerformance.css')
    const css = readFileSync(cssPath, 'utf8')

    expect(css).not.toContain("[data-viewport-moving='true'] .react-flow__node:not(.selected) .react-flow__handle")
    expect(css).not.toContain("[data-viewport-moving='true'] .react-flow__node:not(.selected) .tc-handle-layer")
  })

  it('shields node input during viewport motion with one pane overlay instead of restyling every node', () => {
    const cssPath = resolve(process.cwd(), 'src/canvas/CanvasInteractionPerformance.css')
    const css = readFileSync(cssPath, 'utf8')
    const shieldRules = css
      .split('}')
      .filter((rule) => rule.includes(".tc-canvas[data-viewport-moving='true'] .react-flow__renderer::after"))

    expect(shieldRules).toHaveLength(1)
    expect(shieldRules[0]).toContain('inset: 0')
    expect(css).not.toMatch(/\[data-viewport-moving='true'\] \.react-flow__node\s*\{/)
    expect(css).not.toContain("[data-viewport-moving='true'] .react-flow__edge-interaction")
    expect(css).not.toContain("[data-viewport-moving='true'] .react-flow__edgeupdater")
  })

  it('keeps the focused node and its open toolbars visually stable during canvas motion', () => {
    const cssPath = resolve(process.cwd(), 'src/canvas/CanvasInteractionPerformance.css')
    const css = readFileSync(cssPath, 'utf8')

    expect(css).not.toContain("[data-viewport-moving='true'] .react-flow__node-toolbar")
    expect(css).not.toContain("[data-viewport-moving='true'] .top-toolbar")
    expect(css).not.toContain("[data-viewport-moving='true'] .tc-task-node__focus-toolbar")
    expect(css).not.toContain("[data-viewport-moving='true'] .react-flow__node *")
  })

  it('never gives a motion-state rule a universal subject (whole-subtree style recalc per gesture)', () => {
    const files = ['src/canvas/CanvasInteractionPerformance.css', 'src/styles.css', 'src/light.css', 'src/dark.css']
    const offenders = files.flatMap((file) => readFileSync(resolve(process.cwd(), file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('}')
      .flatMap((rule) => (rule.split('{')[0] || '').split(','))
      .map((selector) => selector.trim())
      .filter((selector) => /\[data-(viewport-moving|dragging)=/.test(selector) && /(^|\s)\*$/.test(selector))
      .map((selector) => `${file}: ${selector}`))

    expect(offenders).toEqual([])
  })

  it('freezes screen-space selection overlays during canvas motion', () => {
    const cssPath = resolve(process.cwd(), 'src/canvas/CanvasInteractionPerformance.css')
    const css = readFileSync(cssPath, 'utf8')

    expect(css).toContain(".tc-canvas[data-viewport-moving='true'] .tc-canvas__selection-action-bar")
    expect(css).toContain(".tc-canvas[data-dragging='true'] .tc-canvas__selection-connect-btn")
    expect(css).toContain('pointer-events: none !important')
  })

  it('keeps decoded video frames painted throughout canvas motion', () => {
    const cssPath = resolve(process.cwd(), 'src/canvas/CanvasInteractionPerformance.css')
    const css = readFileSync(cssPath, 'utf8')

    expect(css).not.toContain("[data-viewport-moving='true'] .tc-task-node__video-player")
    expect(css).not.toContain("[data-dragging='true'] .tc-task-node__video-player")
  })

  it('does not permanently promote the canvas-sized viewport layer', () => {
    const cssPath = resolve(process.cwd(), 'src/canvas/CanvasInteractionPerformance.css')
    const css = readFileSync(cssPath, 'utf8')
    const globalCssPath = resolve(process.cwd(), 'src/styles.css')
    const globalCss = readFileSync(globalCssPath, 'utf8')

    expect(css).not.toContain('.tc-canvas__flow .react-flow__viewport')
    expect(globalCss).not.toContain('.tc-canvas__flow .react-flow__viewport')
    const movingNodeRules = css
      .split('}')
      .filter((rule) => rule.includes(".tc-canvas[data-viewport-moving='true'] .react-flow__node"))
    expect(movingNodeRules.every((rule) => !rule.includes('contain:'))).toBe(true)
  })
})

describe('node selection feedback', () => {
  it('paints selection outside node geometry and disables the transition while moving', () => {
    const cssPath = resolve(process.cwd(), 'src/styles.css')
    const css = readFileSync(cssPath, 'utf8')
    expect(css).toContain('.tc-canvas .react-flow__node-taskNode.selected::after')
    expect(css).toContain('border-color: var(--tc-color-border-strong')
    expect(css).toContain('opacity: 1')
    expect(css).toContain(".tc-canvas[data-viewport-moving='true'] .react-flow__node-taskNode::after")
    expect(css).toContain('inset: -3px')
    expect(css).toContain('pointer-events: none')
  })

  it('never animates opacity/filter on SVG edge paths so node clicks do not thrash compositor layers', () => {
    const edgeCssFiles = [
      'src/styles.css',
      'src/dark.css',
      'src/light.css',
      'src/canvas/edges/workflowEdgeVisuals.css',
    ]
    const animatedEdgeRules = edgeCssFiles.flatMap((file) => readFileSync(resolve(process.cwd(), file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('}')
      .filter((rule) => {
        const [selector = '', body = ''] = rule.split('{')
        if (!/(\.react-flow__edge-path|\.typed-edge-path--workflow|\.orth-typed-edge-path--workflow)/.test(selector)) {
          return false
        }
        const match = body.match(/transition\s*:\s*([^;]+)/)
        return Boolean(match && !/^none(\s+!important)?$/.test(match[1].trim()))
      })
      .map((rule) => `${file}: ${rule.trim()}`))

    expect(animatedEdgeRules).toEqual([])
  })
})
