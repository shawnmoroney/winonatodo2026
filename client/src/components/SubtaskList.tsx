import { useEffect, useRef, useState } from 'react'
import { Button, ListGroup, Modal } from 'react-bootstrap'
import { SubtaskItem } from './SubtaskItem'
import type { Todo } from './TaskList'
import {
  closeTask,
  createTask,
  deleteTask,
  reorderTasks,
  updateTask,
} from '../services/tasksApi'

type SubtaskListProps = {
  todo: Todo
  disabled: boolean
  isParentClosing: boolean
  onUpdateParentTodo: (todo: Todo) => void
  onCloseParentTodo: (todo: Todo, message: string) => void
  queueSave: (todoId: string, save: () => Promise<unknown>) => void
  waitForPendingSaves: () => Promise<void>
  onTaskError: (error: string | null) => void
}

type SubtaskDeleteConfirmation = {
  subtaskTodoId: string
  title: string
}

export function SubtaskList({
  todo,
  disabled,
  isParentClosing,
  onUpdateParentTodo,
  onCloseParentTodo,
  queueSave,
  waitForPendingSaves,
  onTaskError,
}: SubtaskListProps) {
  const [addingSubtaskTodoIds, setAddingSubtaskTodoIds] = useState<Set<string>>(
    new Set(),
  )
  const [deletingSubtaskTodoIds, setDeletingSubtaskTodoIds] = useState<Set<string>>(
    new Set(),
  )
  const [closingSubtaskTodoIds, setClosingSubtaskTodoIds] = useState<Set<string>>(
    new Set(),
  )
  const [deleteConfirmation, setDeleteConfirmation] =
    useState<SubtaskDeleteConfirmation | null>(null)
  const [isDeletingConfirmation, setIsDeletingConfirmation] = useState(false)
  const [draggedSubtaskTodoId, setDraggedSubtaskTodoId] = useState<string | null>(
    null,
  )
  const [subtaskDropTarget, setSubtaskDropTarget] = useState<{
    id: string
    position: 'before' | 'after'
  } | null>(null)
  const addingSubtaskTodoIdsRef = useRef(new Set<string>())
  const deletingSubtaskTodoIdsRef = useRef(new Set<string>())
  const closingSubtaskTodoIdsRef = useRef(new Set<string>())

  useEffect(() => {
    setDraggedSubtaskTodoId(null)
    setSubtaskDropTarget(null)
  }, [todo.id])

  function getSubtaskDropPosition(
    clientY: number,
    bounds: DOMRect,
  ): 'before' | 'after' {
    return clientY < bounds.top + bounds.height / 2 ? 'before' : 'after'
  }

  function getSubtaskListDropTarget(
    clientY: number,
    items: HTMLElement[],
  ): { id: string; position: 'before' | 'after' } | null {
    for (const item of items) {
      const bounds = item.getBoundingClientRect()
      if (clientY < bounds.top) {
        const subtaskTodoId = item.dataset.subtaskId
        return subtaskTodoId
          ? { id: subtaskTodoId, position: 'before' }
          : null
      }
    }

    const lastSubtaskTodoId = items[items.length - 1]?.dataset.subtaskId
    return lastSubtaskTodoId
      ? { id: lastSubtaskTodoId, position: 'after' }
      : null
  }

  function reorderSubtasks(
    draggedId: string,
    targetId: string,
    position: 'before' | 'after',
  ) {
    const openSubtasks = todo.children.filter((subtask) => !subtask.isClosed)
    const closedSubtasks = todo.children.filter((subtask) => subtask.isClosed)
    const fromIndex = openSubtasks.findIndex((subtask) => subtask.id === draggedId)
    const targetIndex = openSubtasks.findIndex((subtask) => subtask.id === targetId)
    if (fromIndex === -1 || targetIndex === -1 || fromIndex === targetIndex) {
      return
    }

    const reorderedSubtasks = [...openSubtasks]
    const [movedSubtask] = reorderedSubtasks.splice(fromIndex, 1)
    if (!movedSubtask) {
      return
    }

    const updatedTargetIndex = reorderedSubtasks.findIndex(
      (subtask) => subtask.id === targetId,
    )
    const insertionIndex =
      updatedTargetIndex + (position === 'after' ? 1 : 0)
    reorderedSubtasks.splice(insertionIndex, 0, movedSubtask)
    const orderedSubtasks = [...reorderedSubtasks, ...closedSubtasks]
    onUpdateParentTodo({ ...todo, children: orderedSubtasks })
    onTaskError(null)
    queueSave(todo.id, () =>
      reorderTasks(
        todo.id,
        reorderedSubtasks.map((subtask) => subtask.id),
      ),
    )
  }

  function updateSubtaskTodo(
    subtaskTodoId: string,
    field: 'title' | 'details',
    value: string,
  ) {
    const subtaskTodo = todo.children.find((subtask) => subtask.id === subtaskTodoId)
    if (!subtaskTodo) {
      return
    }

    const nextSubtaskTodo = { ...subtaskTodo, [field]: value }
    const nextParentTodo = {
      ...todo,
      children: todo.children.map((subtask) =>
        subtask.id === subtaskTodoId ? nextSubtaskTodo : subtask,
      ),
    }
    onUpdateParentTodo(nextParentTodo)
    queueSave(todo.id, () => updateTask(nextSubtaskTodo, todo.id))
  }

  async function addSubtask() {
    if (addingSubtaskTodoIdsRef.current.has(todo.id)) {
      return
    }

    addingSubtaskTodoIdsRef.current.add(todo.id)
    setAddingSubtaskTodoIds(new Set(addingSubtaskTodoIdsRef.current))
    onTaskError(null)

    try {
      const createdSubtaskTodo = await createTask(todo.id)
      onUpdateParentTodo({
        ...todo,
        children: [createdSubtaskTodo, ...todo.children],
      })
    } catch (error) {
      onTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      addingSubtaskTodoIdsRef.current.delete(todo.id)
      setAddingSubtaskTodoIds(new Set(addingSubtaskTodoIdsRef.current))
    }
  }

  function removeSubtask(subtaskTodoId: string) {
    if (
      disabled ||
      isParentClosing ||
      deletingSubtaskTodoIdsRef.current.has(subtaskTodoId) ||
      closingSubtaskTodoIdsRef.current.has(subtaskTodoId)
    ) {
      return
    }

    const subtaskTodo = todo.children.find(
      (subtask) => subtask.id === subtaskTodoId && !subtask.isClosed,
    )
    if (!subtaskTodo) {
      return
    }

    setDeleteConfirmation({
      subtaskTodoId,
      title: subtaskTodo.title || 'Untitled subtask',
    })
  }

  async function confirmDeleteSubtask() {
    if (!deleteConfirmation || isDeletingConfirmation) {
      return
    }

    const { subtaskTodoId } = deleteConfirmation
    if (
      deletingSubtaskTodoIdsRef.current.has(subtaskTodoId) ||
      closingSubtaskTodoIdsRef.current.has(subtaskTodoId) ||
      disabled ||
      isParentClosing
    ) {
      setDeleteConfirmation(null)
      return
    }

    deletingSubtaskTodoIdsRef.current.add(subtaskTodoId)
    setDeletingSubtaskTodoIds(new Set(deletingSubtaskTodoIdsRef.current))
    setIsDeletingConfirmation(true)
    onTaskError(null)

    try {
      await waitForPendingSaves()
      await deleteTask(subtaskTodoId, todo.id)
      onUpdateParentTodo({
        ...todo,
        children: todo.children.filter((subtask) => subtask.id !== subtaskTodoId),
      })
    } catch (error) {
      onTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      deletingSubtaskTodoIdsRef.current.delete(subtaskTodoId)
      setDeletingSubtaskTodoIds(new Set(deletingSubtaskTodoIdsRef.current))
      setDeleteConfirmation(null)
      setIsDeletingConfirmation(false)
    }
  }

  function cancelDeleteSubtask() {
    if (!isDeletingConfirmation) {
      setDeleteConfirmation(null)
    }
  }

  async function closeSubtask(subtaskTodoId: string) {
    if (
      disabled ||
      isParentClosing ||
      closingSubtaskTodoIdsRef.current.has(subtaskTodoId) ||
      deletingSubtaskTodoIdsRef.current.has(subtaskTodoId)
    ) {
      return
    }

    const subtaskTodo = todo.children.find(
      (subtask) => subtask.id === subtaskTodoId && !subtask.isClosed,
    )
    if (!subtaskTodo) {
      return
    }

    closingSubtaskTodoIdsRef.current.add(subtaskTodoId)
    setClosingSubtaskTodoIds(new Set(closingSubtaskTodoIdsRef.current))
    onTaskError(null)

    try {
      await waitForPendingSaves()
      const closedSubtaskTodo = await closeTask(subtaskTodo, todo.id)
      const children = [
        ...todo.children.filter(
          (subtask) => !subtask.isClosed && subtask.id !== subtaskTodoId,
        ),
        closedSubtaskTodo,
        ...todo.children.filter((subtask) => subtask.isClosed),
      ]
      const updatedParentTodo: Todo = {
        ...todo,
        children,
        isClosed:
          children.length > 0 && children.every((subtask) => subtask.isClosed),
      }

      if (updatedParentTodo.isClosed) {
        onCloseParentTodo(
          updatedParentTodo,
          `"${todo.title || 'Untitled task'}" was closed because all subtasks are complete.`,
        )
      } else {
        onUpdateParentTodo(updatedParentTodo)
      }
    } catch (error) {
      onTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      closingSubtaskTodoIdsRef.current.delete(subtaskTodoId)
      setClosingSubtaskTodoIds(new Set(closingSubtaskTodoIdsRef.current))
    }
  }

  return (
    <>
      <section className="subtask-todos" aria-labelledby="subtasks-heading">
      <div className="subtask-todos-header">
        <h2 id="subtasks-heading" className="subtask-todos-heading">
          Subtasks
        </h2>
        <Button
          type="button"
          size="sm"
          variant="outline-primary"
          className="add-subtask-button"
          disabled={disabled || addingSubtaskTodoIds.has(todo.id)}
          onClick={() => void addSubtask()}
        >
          {addingSubtaskTodoIds.has(todo.id) ? 'Adding...' : 'Add Subtask'}
        </Button>
      </div>
      {todo.children.some((subtaskTodo) => !subtaskTodo.isClosed) && (
        <div
          className="subtask-todo-list"
          onDragOver={(event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            const items = Array.from(
              event.currentTarget.querySelectorAll<HTMLElement>(
                '[data-subtask-id]',
              ),
            )
            setSubtaskDropTarget(
              getSubtaskListDropTarget(event.clientY, items),
            )
          }}
          onDrop={(event) => {
            event.preventDefault()
            const draggedId =
              draggedSubtaskTodoId || event.dataTransfer.getData('text/plain')
            const items = Array.from(
              event.currentTarget.querySelectorAll<HTMLElement>(
                '[data-subtask-id]',
              ),
            )
            const target = getSubtaskListDropTarget(event.clientY, items)
            if (draggedId && target) {
              reorderSubtasks(draggedId, target.id, target.position)
            }
            setDraggedSubtaskTodoId(null)
            setSubtaskDropTarget(null)
          }}
        >
          {todo.children
            .filter((subtaskTodo) => !subtaskTodo.isClosed)
            .map((subtaskTodo) => (
              <SubtaskItem
                key={subtaskTodo.id}
                subtaskTodo={subtaskTodo}
                disabled={disabled}
                isDeleting={deletingSubtaskTodoIds.has(subtaskTodo.id)}
                isClosing={closingSubtaskTodoIds.has(subtaskTodo.id)}
                onUpdate={updateSubtaskTodo}
                onClose={() => void closeSubtask(subtaskTodo.id)}
                onDelete={() => removeSubtask(subtaskTodo.id)}
                isDragging={draggedSubtaskTodoId === subtaskTodo.id}
                dropPosition={
                  subtaskDropTarget?.id === subtaskTodo.id
                    ? subtaskDropTarget.position
                    : null
                }
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', subtaskTodo.id)
                  setDraggedSubtaskTodoId(subtaskTodo.id)
                }}
                onDragEnd={() => {
                  setDraggedSubtaskTodoId(null)
                  setSubtaskDropTarget(null)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  const draggedId =
                    draggedSubtaskTodoId ||
                    event.dataTransfer.getData('text/plain')
                  const bounds = event.currentTarget.getBoundingClientRect()
                  const position = getSubtaskDropPosition(
                    event.clientY,
                    bounds,
                  )
                  if (draggedId) {
                    reorderSubtasks(draggedId, subtaskTodo.id, position)
                  }
                  setDraggedSubtaskTodoId(null)
                  setSubtaskDropTarget(null)
                }}
                onDragOver={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  event.dataTransfer.dropEffect = 'move'
                  const bounds = event.currentTarget.getBoundingClientRect()
                  setSubtaskDropTarget({
                    id: subtaskTodo.id,
                    position: getSubtaskDropPosition(event.clientY, bounds),
                  })
                }}
              />
            ))}
        </div>
      )}
      {todo.children.length === 0 && (
        <p className="empty-subtask-todos">No subtasks yet.</p>
      )}
      {todo.children.some((subtaskTodo) => subtaskTodo.isClosed) && (
        <div className="closed-subtasks">
          <h3 className="closed-subtasks-heading">
            Closed
            <span className="closed-task-count">
              {todo.children.filter((subtaskTodo) => subtaskTodo.isClosed).length}
            </span>
          </h3>
          <ListGroup
            className="closed-subtasks-list"
            aria-label="Closed subtasks"
          >
            {todo.children
              .filter((subtaskTodo) => subtaskTodo.isClosed)
              .map((subtaskTodo) => (
                <ListGroup.Item
                  className="closed-task-item"
                  key={subtaskTodo.id}
                >
                  <span className="closed-item-dash" aria-hidden="true">
                    -
                  </span>
                  <span className="closed-item-title">
                    {subtaskTodo.title || 'Untitled subtask'}
                  </span>
                </ListGroup.Item>
              ))}
          </ListGroup>
        </div>
      )}
      </section>
      {deleteConfirmation && (
        <Modal
          show
          onHide={cancelDeleteSubtask}
          centered
          backdrop={isDeletingConfirmation ? 'static' : true}
          keyboard={!isDeletingConfirmation}
          className="delete-confirmation-modal"
          aria-labelledby="delete-subtask-confirmation-title"
        >
          <Modal.Header closeButton={!isDeletingConfirmation}>
            <Modal.Title id="delete-subtask-confirmation-title">
              Delete subtask?
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <p className="mb-0">
              Delete "{deleteConfirmation.title}"? This action cannot be undone.
            </p>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="outline-secondary"
              disabled={isDeletingConfirmation}
              onClick={cancelDeleteSubtask}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={isDeletingConfirmation}
              onClick={() => void confirmDeleteSubtask()}
            >
              {isDeletingConfirmation ? 'Deleting...' : 'Delete'}
            </Button>
          </Modal.Footer>
        </Modal>
      )}
    </>
  )
}

