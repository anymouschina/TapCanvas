import React from 'react'
import {
  BaseEdge,
  getBezierPath,
  useStore,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import { useEdgeVisuals } from './useEdgeVisuals'
import { CanvasLODContext } from '../CanvasLODContext'
import {
  isWorkflowCanvasEdge,
  WorkflowEdgeDirectionMarker,
  workflowEdgeMarkerId,
} from './WorkflowEdgeDirectionMarker'
import {
  resolveWorkflowEdgeExecutionState,
  resolveWorkflowEdgeVisualStyle,
} from './workflowEdgeVisuals'
import { WORKFLOW_EDGE_ROUTE_OFFSET } from '../workflowNodeGeometry'
import { useWorkflowEdgeRoute } from './useWorkflowEdgeRoute'
import { memoizeCanvasGraphSelector } from './memoizeCanvasGraphSelector'
import { SelectedEdgeDeleteAction } from './SelectedEdgeDeleteAction'

function inferType(sourceHandle?: string | null, targetHandle?: string | null) {
  if (sourceHandle && sourceHandle.startsWith('out-')) return sourceHandle.slice(4)
  if (targetHandle && targetHandle.startsWith('in-')) return targetHandle.slice(3)
  return 'any'
}

type TypedCanvasEdge = Edge<Record<string, unknown>, 'typed'>

const TypedEdge = React.memo(function TypedEdge(props: EdgeProps<TypedCanvasEdge>) {
  const explicitEdgeType = typeof props.data?.edgeType === 'string' ? props.data.edgeType : null
  const t = explicitEdgeType || inferType(props.sourceHandleId, props.targetHandleId)
  const { edgeStyle, isLight } = useEdgeVisuals(t)
  // 重画布降级：拉远到 overview 尺度时，仅跳过删除按钮的 label 子树——这个尺度下
  // 既看不清也点不中。连线始终走贝塞尔曲线（曲线计算本身廉价，不参与降级）。
  const degraded = React.useContext(CanvasLODContext)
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
  const workflowMarkerId = isWorkflowEdge ? workflowEdgeMarkerId(props.id) : null
  const renderedEdgeStyle = isWorkflowEdge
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

  const [edgePath, labelX, labelY] = workflowRoute
    ? [workflowRoute.path, workflowRoute.labelX, workflowRoute.labelY]
    : getBezierPath({
        sourceX: props.sourceX,
        sourceY: props.sourceY,
        sourcePosition: props.sourcePosition,
        targetX: props.targetX,
        targetY: props.targetY,
        targetPosition: props.targetPosition,
        curvature: 0.4,
      })

  const hasActiveStroke = typeof props.style?.stroke === 'string' && props.style.stroke.length > 0
  const strokeWidth = isWorkflowEdge
    ? renderedEdgeStyle.strokeWidth
    : (props.selected || hasActiveStroke ? 2 : renderedEdgeStyle.strokeWidth)

  return (
    <>
      {workflowMarkerId ? (
        <WorkflowEdgeDirectionMarker markerId={workflowMarkerId} color={markerColor} />
      ) : null}
      <BaseEdge
        className={`typed-edge-path${isWorkflowEdge ? ` typed-edge-path--workflow typed-edge-path--${executionState}` : ''}`}
        id={props.id}
        path={edgePath}
        style={{ ...renderedEdgeStyle, ...(props.style || {}), strokeWidth }}
        markerEnd={props.markerEnd ?? (workflowMarkerId ? `url(#${workflowMarkerId})` : undefined)}
        markerStart={props.markerStart}
        interactionWidth={props.interactionWidth}
      />
      {Boolean(props.selected) && !degraded ? (
        <SelectedEdgeDeleteAction
          edgeId={props.id}
          labelX={labelX}
          labelY={labelY}
          labelClassName="typed-edge-label"
          buttonClassName="typed-edge-delete"
          iconClassName="typed-edge-delete-icon"
        />
      ) : null}
    </>
  )
})

export default TypedEdge
