import { API_BASE, apiFetch, withAuth, throwApiError } from './server'

export type PreparedMediaScope = Readonly<{ projectId: string; chapterId?: string; flowId?: string }>

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const inFlightNodeReads = new Map<string, Promise<Record<string, unknown>>>()
const inFlightFullFlowReads = new Map<string, Promise<unknown[]>>()

function scopeKey(scope: PreparedMediaScope): string {
  return scope.chapterId ? `chapter:${scope.chapterId}` : `flow:${scope.flowId ?? ''}`
}

function singleNodePath(scope: PreparedMediaScope, nodeId: string): string {
  const encodedNodeId = encodeURIComponent(nodeId)
  return scope.chapterId
    ? `/chapters/${encodeURIComponent(scope.chapterId)}/canvas-nodes/${encodedNodeId}`
    : `/flows/${encodeURIComponent(scope.flowId ?? '')}/nodes/${encodedNodeId}`
}

function fullFlowPath(scope: PreparedMediaScope): string {
  return scope.chapterId
    ? `/chapters/${encodeURIComponent(scope.chapterId)}/canvas-flow`
    : `/flows/${encodeURIComponent(scope.flowId ?? '')}`
}

async function readFullFlowNodesDeduped(scope: PreparedMediaScope): Promise<unknown[]> {
  const key = scopeKey(scope)
  const existing = inFlightFullFlowReads.get(key)
  if (existing) return existing
  const work = (async () => {
    const response = await apiFetch(`${API_BASE}${fullFlowPath(scope)}`, withAuth())
    if (!response.ok) await throwApiError(response, `读取媒体节点失败：${response.status}`)
    const body: unknown = await response.json()
    if (!record(body)) throw new Error('画布回读格式不正确')
    const rawFlow = scope.chapterId ? body.flow : body.data
    const flow: unknown = typeof rawFlow === 'string' ? JSON.parse(rawFlow) : rawFlow
    return record(flow) && Array.isArray(flow.nodes) ? flow.nodes : []
  })().finally(() => {
    inFlightFullFlowReads.delete(key)
  })
  inFlightFullFlowReads.set(key, work)
  return work
}

async function readPreparedMediaNodeViaFullFlow(
  scope: PreparedMediaScope,
  nodeId: string,
): Promise<Record<string, unknown>> {
  const nodes = await readFullFlowNodesDeduped(scope)
  const node = nodes.find((candidate) => record(candidate) && candidate.id === nodeId)
  if (!record(node) || !record(node.data)) throw new Error(`画布中找不到媒体节点 ${nodeId}`)
  return node.data
}

async function fetchPreparedMediaNodeDirect(
  scope: PreparedMediaScope,
  nodeId: string,
): Promise<Record<string, unknown>> {
  const response = await apiFetch(`${API_BASE}${singleNodePath(scope, nodeId)}`, withAuth())
  if (response.ok) {
    const body: unknown = await response.json()
    if (!record(body) || !record(body.data)) throw new Error('媒体节点回读格式不正确')
    return body.data
  }
  if (response.status === 404) {
    const errorBody: unknown = await response.clone().json().catch(() => null)
    if (record(errorBody) && errorBody.code === 'canvas_node_not_found') {
      throw new Error(`画布中找不到媒体节点 ${nodeId}`)
    }
    // Single-node endpoint not mounted on server yet: coalesce concurrent fallbacks into one flow read.
    return readPreparedMediaNodeViaFullFlow(scope, nodeId)
  }
  await throwApiError(response, `读取媒体节点失败：${response.status}`)
  throw new Error(`读取媒体节点失败：${response.status}`)
}

export async function callPreparedMediaTool(
  scope: PreparedMediaScope,
  toolName: string,
  args: Record<string, unknown>,
) {
  const response = await apiFetch(`${API_BASE}/public/agents/tools/execute`, withAuth({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      toolName,
      args,
      canvasProjectId: scope.projectId,
      ...(scope.chapterId ? { chapterId: scope.chapterId } : { canvasFlowId: scope.flowId }),
    }),
  }))
  if (!response.ok) await throwApiError(response, `媒体节点操作失败：${response.status}`)
  const body: unknown = await response.json()
  if (!record(body) || body.ok !== true || typeof body.content !== 'string') {
    throw new Error('媒体节点接口缺少有效回执')
  }
  const result: unknown = JSON.parse(body.content)
  if (!record(result)) throw new Error('媒体节点回执格式不正确')
  if (result.ok === false) {
    throw new Error(typeof result.error === 'string' ? result.error : JSON.stringify(result))
  }
  return result
}

export async function readPreparedMediaNode(
  scope: PreparedMediaScope,
  nodeId: string,
): Promise<Record<string, unknown>> {
  const key = `${scopeKey(scope)}:${nodeId}`
  const existing = inFlightNodeReads.get(key)
  if (existing) return existing
  const work = fetchPreparedMediaNodeDirect(scope, nodeId).finally(() => {
    inFlightNodeReads.delete(key)
  })
  inFlightNodeReads.set(key, work)
  return work
}
