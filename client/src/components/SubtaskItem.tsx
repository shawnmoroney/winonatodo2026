import { useEffect, useState } from 'react'
import type { DragEvent } from 'react'
import { Button, Form } from 'react-bootstrap'
import { InlineTitle } from './InlineTitle'
import type { Todo } from './TaskList'

type UpdateSubtaskTodo = (
  subtaskTodoId: string,
  field: 'title' | 'details',
  value: string,
) => void

type SubtaskItemProps = {
  subtaskTodo: Todo
  disabled: boolean
  isDeleting: boolean
  isClosing: boolean
  onUpdate: UpdateSubtaskTodo
  onClose: () => void
  onDelete: () => void
  isDragging: boolean
  dropPosition: 'before' | 'after' | null
  onDragStart: (event: DragEvent<HTMLDivElement>) => void
  onDragEnd: () => void
  onDragOver: (event: DragEvent<HTMLDivElement>) => void
  onDrop: (event: DragEvent<HTMLDivElement>) => void
}

export function SubtaskItem({
  subtaskTodo,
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
}: SubtaskItemProps) {
  const [detailsDraft, setDetailsDraft] = useState(subtaskTodo.details)

  useEffect(() => {
    setDetailsDraft(subtaskTodo.details)
  }, [subtaskTodo.id])

  return (
    <div
      data-subtask-id={subtaskTodo.id}
      draggable
      className={[
        'subtask-todo-item',
        isDragging ? 'is-dragging' : '',
        dropPosition ? `drop-${dropPosition}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="subtask-drag-handle" aria-hidden="true">
        {Array.from({ length: 12 }, (_, index) => (
          <span className="subtask-drag-dot" key={index} />
        ))}
      </div>
      <input
        className="task-close-checkbox subtask-close-checkbox"
        type="checkbox"
        aria-label={`Close ${subtaskTodo.title || 'Untitled subtask'}`}
        checked={isClosing}
        disabled={disabled || isDeleting || isClosing}
        draggable={false}
        onChange={onClose}
        onDragStart={(event) => event.stopPropagation()}
      />
      <div className="subtask-item-heading">
        <h3 className="subtask-item-title">
          <InlineTitle
            value={subtaskTodo.title}
            disabled={disabled || isDeleting}
            displayClassName="subtask-title-display"
            inputClassName="title-input subtask-title-input"
            placeholder="Untitled subtask"
            editLabel="subtask title"
            onSave={(value) => onUpdate(subtaskTodo.id, 'title', value)}
          />
        </h3>
        <Button
          type="button"
          variant="link"
          className="delete-subtask-button"
          aria-label={`Delete subtask ${subtaskTodo.title || 'Untitled subtask'}`}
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
      <Form.Group controlId={`subtask-todo-details-${subtaskTodo.id}`}>
        <Form.Control
          as="textarea"
          className="details-input subtask-details-input"
          rows={2}
          draggable={false}
          value={detailsDraft}
          disabled={disabled || isDeleting}
          aria-label="Subtask details"
          onDragStart={(event) => event.stopPropagation()}
          onChange={(event) => setDetailsDraft(event.target.value)}
          onBlur={() => {
            if (detailsDraft !== subtaskTodo.details) {
              onUpdate(subtaskTodo.id, 'details', detailsDraft)
            }
          }}
          placeholder="Add subtask details..."
        />
      </Form.Group>
    </div>
  )
}
