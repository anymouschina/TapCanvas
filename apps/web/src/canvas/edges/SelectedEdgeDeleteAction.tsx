import React from 'react'
import { ActionIcon } from '@mantine/core'
import { IconTrash } from '@tabler/icons-react'
import { EdgeLabelRenderer } from '@xyflow/react'
import { useRFStore } from '../store'
import { useUIStore } from '../../ui/uiStore'
import { useEdgeInteractionContext } from './EdgeInteractionContext'
import { shouldShowEdgeDeleteAction } from './edgeDeleteVisibility'

type SelectedEdgeDeleteActionProps = Readonly<{
  edgeId: string
  labelX: number
  labelY: number
  labelClassName: string
  buttonClassName: string
  iconClassName: string
}>

export const SelectedEdgeDeleteAction = React.memo(function SelectedEdgeDeleteAction(
  props: SelectedEdgeDeleteActionProps,
): React.JSX.Element | null {
  const deleteEdge = useRFStore((s) => s.deleteEdge)
  const viewOnly = useUIStore((s) => s.viewOnly)
  const { isBoxSelecting, selectedEdgeCount, selectedNodeCount } = useEdgeInteractionContext()
  const showDelete = shouldShowEdgeDeleteAction({
    edgeSelected: true,
    selectedNodeCount,
    selectedEdgeCount,
    isBoxSelecting,
  })

  if (viewOnly || !showDelete) return null

  return (
    <EdgeLabelRenderer>
      <div
        className={props.labelClassName}
        style={{
          position: 'absolute',
          transform: `translate(-50%, -50%) translate(${props.labelX}px, ${props.labelY}px)`,
          pointerEvents: 'auto',
        }}
      >
        <ActionIcon
          className={props.buttonClassName}
          size="sm"
          radius="md"
          variant="light"
          color="red"
          aria-label="删除连线"
          onPointerDown={(e) => {
            e.preventDefault()
            e.stopPropagation()
          }}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            deleteEdge(props.edgeId)
          }}
        >
          <IconTrash className={props.iconClassName} size={14} />
        </ActionIcon>
      </div>
    </EdgeLabelRenderer>
  )
})
