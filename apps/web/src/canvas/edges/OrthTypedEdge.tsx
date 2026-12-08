import React from 'react'
import {
  BaseEdge,
  getStraightPath,
  useStore,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import { useEdgeVisuals } from './useEdgeVisuals'
import { CanvasLODContext } from '../CanvasLODContext'
import {
  computeOrthAvoidPath,
  EMPTY_OBSTACLE_QUERY,
  queryOrthEdgeObstacles,
} from './obstacleSpatialGrid'
import {
  isWorkflowCanvasEdge,
  WorkflowEdgeDirectionMarker,
  workflowEdgeMarkerId,
} from './WorkflowEdgeDirectionMarker'
import {
  resolveWorkflowEdgeExecutionState,
  resolveWorkflowEdgeVisualStyle,
  workflowNodeExecutionState,
} from './workflowEdgeVisuals'
import { WORKFLOW_EDGE_ROUTE_OFFSET } from '../workflowNodeGeometry'
import { useWorkflowEdgeRoute } from './useWorkflowEdgeRoute'
import { memoizeCanvasGraphSelector } from './memoizeCanvasGraphSelector'
import { SelectedEdgeDeleteAction } from './SelectedEdgeDeleteAction'
import {
  resolveWorkflowReferenceEdgeStyle,
  resolveWorkflowReferenceVisualState,
  type WorkflowReferenceState,
} from './workflowReferenceEdgeVisuals'

function inferType(sourceHandle?: string | null, targetHandle?: string | null) {
  if (sourceHandle && sourceHandle.startsWith('out-')) return sourceHandle.slice(4)
  if (targetHandle && targetHandle.startsWith('in-')) return targetHandle.slice(3)
  return 'any'
}

type OrthTypedCanvasEdge = Edge<Record<string, unknown>, 'orth'>

const OrthTypedEdge = React.memo(function OrthTypedEdge(props: EdgeProps<OrthTypedCanvasEdge>) {
  const explicitEdgeType = typeof props.data?.edgeType === 'string' ? props.data.edgeType : null
  const referenceKind = props.data?.relationKind === 'agent_skill_reference'
    ? 'skill'
    : props.data?.relationKind === 'agent_knowledge_reference'
      ? 'knowledge'
      : null
  const isReferenceEdge = props.data?.executionRole === 'reference_only' && referenceKind !== null
  const referenceActualReadCount = typeof props.data?.referenceActualReadCount === 'number'
    ? props.data.referenceActualReadCount
    : 0
  const referenceState: WorkflowReferenceState = 'available'
  const isWorkflowEdge = isWorkflowCanvasEdge(props.sourceHandleId, props.targetHandleId)
  const selectExecutionState = React.useMemo(
    () =>
      memoizeCanvasGraphSelector((state) => {
        if (!isWorkflowEdge) return 'idle'
        const source = state.nodeLookup?.get(props.source)
        const target = state.nodeLookup?.get(props.target)
        return resolveWorkflowEdgeExecutionState(source?.data, target?.data)
      }),
    [isWorkflowEdge, props.source, props.target],
  )
  const executionState = useStore(selectExecutionState)
  const selectTargetExecutionState = React.useMemo(
    () =>
      memoizeCanvasGraphSelector((state) => {
        if (!isReferenceEdge) return 'idle'
        const target = state.nodeLookup?.get(props.target)
        return workflowNodeExecutionState(target?.data)
      }),
    [isReferenceEdge, props.target],
  )
  const targetExecutionState = useStore(selectTargetExecutionState)
  const referenceVisualState = resolveWorkflowReferenceVisualState({
    actualReadCount: referenceActualReadCount,
    referenceState,
    targetExecutionState,
  })
  const t = explicitEdgeType || inferType(props.sourceHandleId, props.targetHandleId)
  const { edgeStyle, isLight } = useEdgeVisuals(t)
  const degraded = React.useContext(CanvasLODContext)
  const needsObstacles = !degraded && !isReferenceEdge && !isWorkflowEdge
  const selectNearbyObstacles = React.useMemo(
    () =>
      memoizeCanvasGraphSelector((s) => {
        if (!needsObstacles) return EMPTY_OBSTACLE_QUERY
        return queryOrthEdgeObstacles(
          s.nodes,
          props.sourceX,
          props.sourceY,
          props.targetX,
          props.targetY,
        )
      }),
    [needsObstacles, props.sourceX, props.sourceY, props.targetX, props.targetY],
  )
  const nearbyObstacles = useStore(
    selectNearbyObstacles,
    (a, b) => a.signature === b.signature,
  )
  // 重画布降级：拉远到 overview 尺度时，跳过逐边的障碍物避让路径计算（最贵的一段），
  // 退化为直线并跳过删除按钮 label 子树。
  // Skill / Knowledge edges express an attachment relationship, not execution
  // direction. Keep arrows exclusively on executable workflow edges.
  const workflowMarkerId = isWorkflowEdge && !isReferenceEdge ? workflowEdgeMarkerId(props.id) : null
  const referenceStyle = referenceKind
    ? resolveWorkflowReferenceEdgeStyle({
        kind: referenceKind,
        referenceState,
        visualState: referenceVisualState,
      })
    : null
  const renderedEdgeStyle = isReferenceEdge
    ? {
        ...edgeStyle,
        ...referenceStyle,
      }
    : isWorkflowEdge
      ? {
          ...edgeStyle,
          ...resolveWorkflowEdgeVisualStyle({
            isLight,
            active: Boolean(props.selected),
            executionState,
          }),
        }
      : edgeStyle
  const markerColor = typeof renderedEdgeStyle.stroke === 'string' ? renderedEdgeStyle.stroke : 'currentColor'
  const workflowRoute = useWorkflowEdgeRoute({
    enabled: isWorkflowEdge,
    edgeId: props.id,
    sourceId: props.source,
    targetId: props.target,
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
    routeOffset: WORKFLOW_EDGE_ROUTE_OFFSET,
  })

  const orthAvoidResult = React.useMemo(() => {
    if (!needsObstacles) return null
    return computeOrthAvoidPath({
      sourceId: props.source,
      targetId: props.target,
      sourceX: props.sourceX,
      sourceY: props.sourceY,
      targetX: props.targetX,
      targetY: props.targetY,
      obstacles: nearbyObstacles.obstacles,
    })
  }, [
    needsObstacles,
    props.source,
    props.target,
    props.sourceX,
    props.sourceY,
    props.targetX,
    props.targetY,
    nearbyObstacles.signature,
  ])

  let edgePath: string
  let labelX: number
  let labelY: number
  if (isReferenceEdge) {
    ;[edgePath, labelX, labelY] = getStraightPath({
      sourceX: props.sourceX, sourceY: props.sourceY,
      targetX: props.targetX, targetY: props.targetY,
    })
  } else if (workflowRoute) {
    edgePath = workflowRoute.path
    labelX = workflowRoute.labelX
    labelY = workflowRoute.labelY
  } else if (degraded || !orthAvoidResult) {
    ;[edgePath, labelX, labelY] = getStraightPath({
      sourceX: props.sourceX, sourceY: props.sourceY,
      targetX: props.targetX, targetY: props.targetY,
    })
  } else {
    ;[edgePath, labelX, labelY] = orthAvoidResult
  }

  return (
    <>
      {workflowMarkerId ? (
        <WorkflowEdgeDirectionMarker markerId={workflowMarkerId} color={markerColor} />
      ) : null}
      <BaseEdge
        className={`orth-typed-edge-path${isWorkflowEdge ? ` orth-typed-edge-path--workflow orth-typed-edge-path--${executionState}` : ''}${isReferenceEdge ? ` orth-typed-edge-path--reference orth-typed-edge-path--reference-${referenceVisualState}` : ''}`}
        id={props.id}
        path={edgePath}
        style={isWorkflowEdge || isReferenceEdge
          ? { ...(props.style || {}), ...renderedEdgeStyle, strokeWidth: renderedEdgeStyle.strokeWidth }
          : { ...renderedEdgeStyle, ...(props.style || {}) }}
        markerEnd={isReferenceEdge ? undefined : props.markerEnd ?? (workflowMarkerId ? `url(#${workflowMarkerId})` : undefined)}
        markerStart={isReferenceEdge ? undefined : props.markerStart}
        interactionWidth={props.interactionWidth}
      />
      {Boolean(props.selected) && !degraded && !isReferenceEdge ? (
        <SelectedEdgeDeleteAction
          edgeId={props.id}
          labelX={labelX}
          labelY={labelY}
          labelClassName="orth-typed-edge-label"
          buttonClassName="orth-typed-edge-delete"
          iconClassName="orth-typed-edge-delete-icon"
        />
      ) : null}
    </>
  )
})

export default OrthTypedEdge
