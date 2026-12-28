import { useEffect, useState } from 'react'
import type { DragEvent } from 'react'
import { Button, Card, Form, ListGroup } from 'react-bootstrap'
import type { Todo } from './TaskList'

type TaskEditorProps = {
  selectedTodo: Todo | undefined
  today: string
  closedTaskMessage: string | null
  onUpdateTodo: (
    field: 'title' | 'details' | 'deadlineDate',
    value: string | null,
  ) => void
  onUpdateChildTodo: (
    childTodoId: string,
    field: 'title' | 'details',
    value: string,
  ) => void
  onDeleteSubtask: (parentTodoId: string, childTodoId: string) => void
  onCloseSubtask: (parentTodoId: string, childTodoId: string) => void
  onAddSubtask: (todoId: string) => void
  onReorderSubtasks: (
    todoId: string,
    draggedId: string,
    targetId: string,
    position: 'before' | 'after',
  ) => void
  onDeleteTodo: (todoId: string) => void
  deletingChildTodoIds: Set<string>
  closingChildTodoIds: Set<string>
  isSaving: boolean
  isDeleting: boolean
  isAddingSubtask: boolean
  taskError: string | null
}

export function TaskEditor({
  selectedTodo,
  today,
  closedTaskMessage,
  onUpdateTodo,
  onUpdateChildTodo,
  onDeleteSubtask,
  onCloseSubtask,
  onAddSubtask,
  onReorderSubtasks,
  onDeleteTodo,
  deletingChildTodoIds,
  closingChildTodoIds,
  isSaving,
  isDeleting,
  isAddingSubtask,
  taskError,
}: TaskEditorProps) {
  const [detailsDraft, setDetailsDraft] = useState(selectedTodo?.details ?? '')
  const [draggedChildTodoId, setDraggedChildTodoId] = useState<string | null>(null)
  const [childDropTarget, setChildDropTarget] = useState<{
    id: string
    position: 'before' | 'after'
  } | null>(null)

  useEffect(() => {
    setDetailsDraft(selectedTodo?.details ?? '')
  }, [selectedTodo?.id])

  useEffect(() => {
    setDraggedChildTodoId(null)
    setChildDropTarget(null)
  }, [selectedTodo?.id])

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
        const childTodoId = item.dataset.childTodoId
        return childTodoId
          ? { id: childTodoId, position: 'before' }
          : null
      }
    }

    const lastChildTodoId = items[items.length - 1]?.dataset.childTodoId
    return lastChildTodoId
      ? { id: lastChildTodoId, position: 'after' }
      : null
  }

  return (
    <>
      {selectedTodo ? (
        <Card className="task-details-card">
          <Card.Body>
            <div className="task-details-heading">
              <h1 className="task-title-heading">
                <InlineTitle
                  key={selectedTodo.id}
                  value={selectedTodo.title}
                  disabled={isDeleting}
                  displayClassName="task-title-display"
                  inputClassName="title-input task-title-input"
                  placeholder="Untitled task"
                  editLabel="task title"
                  onSave={(value) => onUpdateTodo('title', value)}
                />
              </h1>
              <Button
                variant="outline-danger"
                disabled={isDeleting}
                onClick={() => onDeleteTodo(selectedTodo.id)}
              >
                {isDeleting ? 'Deleting...' : 'Delete Task'}
              </Button>
            </div>
            <div className="task-editor-content">
              <Form onSubmit={(event) => event.preventDefault()}>
                <Form.Group controlId="todo-deadline-date" className="mb-3">
                  <Form.Label className="field-label">
                    Deadline Date
                    {selectedTodo.deadlineDate &&
                      selectedTodo.deadlineDate < today && (
                        <span className="past-due-indicator">Past Due</span>
                      )}
                  </Form.Label>
                  <Form.Control
                    type="date"
                    className="deadline-date-input"
                    value={selectedTodo.deadlineDate ?? ''}
                    disabled={isDeleting}
                    onChange={(event) =>
                      onUpdateTodo('deadlineDate', event.target.value || null)
                    }
                  />
                </Form.Group>
                <Form.Group controlId="todo-details">
                  <Form.Label className="field-label">Details</Form.Label>
                  <Form.Control
                    as="textarea"
                    className="details-input"
                    rows={12}
                    value={detailsDraft}
                    disabled={isDeleting}
                    onChange={(event) => setDetailsDraft(event.target.value)}
                    onBlur={() => onUpdateTodo('details', detailsDraft)}
                    placeholder="Add notes, steps, or anything else you want to remember..."
                  />
                </Form.Group>
                {(isSaving || taskError) && (
                  <p
                    className="mt-3 mb-0"
                    role={taskError ? 'alert' : 'status'}
                  >
                    {taskError
                      ? `Unable to complete task action: ${taskError}`
                      : 'Saving...'}
                  </p>
                )}
              </Form>
              <section className="child-todos" aria-labelledby="subtasks-heading">
                <div className="child-todos-header">
                  <h2 id="subtasks-heading" className="child-todos-heading">
                    Subtasks
                  </h2>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline-primary"
                    className="add-subtask-button"
                    disabled={isDeleting || isAddingSubtask}
                    onClick={() => onAddSubtask(selectedTodo.id)}
                  >
                    {isAddingSubtask ? 'Adding...' : 'Add Subtask'}
                  </Button>
                </div>
                {selectedTodo.children.some(
                  (childTodo) => !childTodo.isClosed,
                ) && (
                  <div
                    className="child-todo-list"
                    onDragOver={(event) => {
                      event.preventDefault()
                      event.dataTransfer.dropEffect = 'move'
                      const items = Array.from(
                        event.currentTarget.querySelectorAll<HTMLElement>(
                          '[data-child-todo-id]',
                        ),
                      )
                      setChildDropTarget(
                        getSubtaskListDropTarget(event.clientY, items),
                      )
                    }}
                    onDrop={(event) => {
                      event.preventDefault()
                      const draggedId =
                        draggedChildTodoId ||
                        event.dataTransfer.getData('text/plain')
                      const items = Array.from(
                        event.currentTarget.querySelectorAll<HTMLElement>(
                          '[data-child-todo-id]',
                        ),
                      )
                      const target = getSubtaskListDropTarget(
                        event.clientY,
                        items,
                      )
                      if (draggedId && target) {
                        onReorderSubtasks(
                          selectedTodo.id,
                          draggedId,
                          target.id,
                          target.position,
                        )
                      }
                      setDraggedChildTodoId(null)
                      setChildDropTarget(null)
                    }}
                  >
                    {selectedTodo.children
                      .filter((childTodo) => !childTodo.isClosed)
                      .map((childTodo) => (
                        <ChildTodoFields
                          key={childTodo.id}
                          childTodo={childTodo}
                          disabled={isDeleting}
                          isDeleting={deletingChildTodoIds.has(childTodo.id)}
                          isClosing={closingChildTodoIds.has(childTodo.id)}
                          onUpdate={onUpdateChildTodo}
                          onClose={() =>
                            onCloseSubtask(selectedTodo.id, childTodo.id)
                          }
                          onDelete={() =>
                            onDeleteSubtask(selectedTodo.id, childTodo.id)
                          }
                          isDragging={draggedChildTodoId === childTodo.id}
                          dropPosition={
                            childDropTarget?.id === childTodo.id
                              ? childDropTarget.position
                              : null
                          }
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = 'move'
                            event.dataTransfer.setData(
                              'text/plain',
                              childTodo.id,
                            )
                            setDraggedChildTodoId(childTodo.id)
                          }}
                          onDragEnd={() => {
                            setDraggedChildTodoId(null)
                            setChildDropTarget(null)
                          }}
                          onDrop={(event) => {
                            event.preventDefault()
                            event.stopPropagation()
                            const draggedId =
                              draggedChildTodoId ||
                              event.dataTransfer.getData('text/plain')
                            const bounds =
                              event.currentTarget.getBoundingClientRect()
                            const position = getSubtaskDropPosition(
                              event.clientY,
                              bounds,
                            )
                            if (draggedId) {
                              onReorderSubtasks(
                                selectedTodo.id,
                                draggedId,
                                childTodo.id,
                                position,
                              )
                            }
                            setDraggedChildTodoId(null)
                            setChildDropTarget(null)
                          }}
                          onDragOver={(event) => {
                            event.preventDefault()
                            event.stopPropagation()
                            event.dataTransfer.dropEffect = 'move'
                            const bounds =
                              event.currentTarget.getBoundingClientRect()
                            setChildDropTarget({
                              id: childTodo.id,
                              position: getSubtaskDropPosition(
                                event.clientY,
                                bounds,
                              ),
                            })
                          }}
                        />
                      ))}
                  </div>
                )}
                {selectedTodo.children.length === 0 && (
                  <p className="empty-child-todos">No subtasks yet.</p>
                )}
                {selectedTodo.children.some(
                  (childTodo) => childTodo.isClosed,
                ) && (
                  <div className="closed-subtasks">
                    <h3 className="closed-subtasks-heading">
                      Closed
                      <span className="closed-task-count">
                        {selectedTodo.children.filter(
                          (childTodo) => childTodo.isClosed,
                        ).length}
                      </span>
                    </h3>
                    <ListGroup
                      className="closed-subtasks-list"
                      aria-label="Closed subtasks"
                    >
                      {selectedTodo.children
                        .filter((childTodo) => childTodo.isClosed)
                        .map((childTodo) => (
                          <ListGroup.Item
                            className="closed-task-item"
                            key={childTodo.id}
                          >
                            <span className="closed-item-dash" aria-hidden="true">
                              -
                            </span>
                            <span className="closed-item-title">
                              {childTodo.title || 'Untitled subtask'}
                            </span>
                          </ListGroup.Item>
                        ))}
                    </ListGroup>
                  </div>
                )}
              </section>
            </div>
          </Card.Body>
        </Card>
      ) : closedTaskMessage ? (
        <div className="task-closed-message" role="status">
          <h1>Task closed</h1>
          <p>{closedTaskMessage}</p>
        </div>
      ) : (
        null
      )}
    </>
  )
}

type ChildTodoFieldsProps = {
  childTodo: Todo
  disabled: boolean
  isDeleting: boolean
  isClosing: boolean
  onUpdate: TaskEditorProps['onUpdateChildTodo']
  onClose: () => void
  onDelete: () => void
  isDragging: boolean
  dropPosition: 'before' | 'after' | null
  onDragStart: (event: DragEvent<HTMLDivElement>) => void
  onDragEnd: () => void
  onDragOver: (event: DragEvent<HTMLDivElement>) => void
  onDrop: (event: DragEvent<HTMLDivElement>) => void
}

function ChildTodoFields({
  childTodo,
  disabled,
  isDeleting,
  isClosing,
  onUpdate,
  onClose,
  onDelete,
  isDragging,
  dropPosition,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: ChildTodoFieldsProps) {
  const [detailsDraft, setDetailsDraft] = useState(childTodo.details)

  useEffect(() => {
    setDetailsDraft(childTodo.details)
  }, [childTodo.id])

  return (
    <div
      data-child-todo-id={childTodo.id}
      draggable
      className={[
        'child-todo-item',
        isDragging ? 'is-dragging' : '',
        dropPosition ? `drop-${dropPosition}` : '',
      ].filter(Boolean).join(' ')}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="child-drag-handle" aria-hidden="true">
        {Array.from({ length: 12 }, (_, index) => (
          <span className="child-drag-dot" key={index} />
        ))}
      </div>
      <input
        className="task-close-checkbox child-close-checkbox"
        type="checkbox"
        aria-label={`Close ${childTodo.title || 'Untitled subtask'}`}
        checked={isClosing}
        disabled={disabled || isDeleting || isClosing}
        draggable={false}
        onChange={onClose}
        onDragStart={(event) => event.stopPropagation()}
      />
      <div className="child-item-heading">
        <h3 className="child-item-title">
          <InlineTitle
            value={childTodo.title}
            disabled={disabled || isDeleting}
            displayClassName="child-title-display"
            inputClassName="title-input child-title-input"
            placeholder="Untitled subtask"
            editLabel="subtask title"
            onSave={(value) => onUpdate(childTodo.id, 'title', value)}
          />
        </h3>
        <Button
          type="button"
          variant="link"
          className="delete-subtask-button"
          aria-label={`Delete subtask ${childTodo.title || 'Untitled subtask'}`}
          disabled={disabled || isDeleting || isClosing}
          onClick={onDelete}
        >
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          >
            <path d="M2.5 4h11M6 4V2.5h4V4m2.5 0-.65 9.5h-7.7L3.5 4m2.75 2.5v4.5m3.5-4.5v4.5" />
          </svg>
        </Button>
      </div>
      <Form.Group controlId={`child-todo-details-${childTodo.id}`}>
        <Form.Control
          as="textarea"
          className="details-input child-details-input"
          rows={2}
          draggable={false}
          value={detailsDraft}
          disabled={disabled || isDeleting}
          aria-label="Subtask details"
          onDragStart={(event) => event.stopPropagation()}
          onChange={(event) => setDetailsDraft(event.target.value)}
          onBlur={() => {
            if (detailsDraft !== childTodo.details) {
              onUpdate(childTodo.id, 'details', detailsDraft)
            }
          }}
          placeholder="Add subtask details..."
        />
      </Form.Group>
    </div>
  )
}

type InlineTitleProps = {
  value: string
  disabled: boolean
  displayClassName: string
  inputClassName: string
  placeholder: string
  editLabel: string
  onSave: (value: string) => void
}

function InlineTitle({
  value,
  disabled,
  displayClassName,
  inputClassName,
  placeholder,
  editLabel,
  onSave,
}: InlineTitleProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  if (!isEditing) {
    return (
      <button
        type="button"
        className={`inline-title-display ${displayClassName}`}
        draggable={false}
        disabled={disabled}
        aria-label={`${value || placeholder} (edit ${editLabel})`}
        onClick={() => setIsEditing(true)}
        onDragStart={(event) => event.stopPropagation()}
      >
        {value || placeholder}
      </button>
    )
  }

  return (
    <Form.Control
      autoFocus
      type="text"
      className={`inline-title-input ${inputClassName}`}
      value={draft}
      draggable={false}
      disabled={disabled}
      aria-label={editLabel}
      placeholder={placeholder}
      onDragStart={(event) => event.stopPropagation()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setIsEditing(false)
        if (draft !== value) {
          onSave(draft)
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
    />
  )
}
