import { useEffect, useState } from 'react'
import { Button, Card, Form } from 'react-bootstrap'
import type { ChildTodo, Todo } from './TaskList'

type TaskEditorProps = {
  selectedTodo: Todo | undefined
  onUpdateTodo: (field: 'title' | 'details', value: string) => void
  onUpdateChildTodo: (
    childTodoId: string,
    field: 'title' | 'details',
    value: string,
  ) => void
  onDeleteTodo: (todoId: string) => void
  isSaving: boolean
  isDeleting: boolean
  taskError: string | null
}

export function TaskEditor({
  selectedTodo,
  onUpdateTodo,
  onUpdateChildTodo,
  onDeleteTodo,
  isSaving,
  isDeleting,
  taskError,
}: TaskEditorProps) {
  const [detailsDraft, setDetailsDraft] = useState(selectedTodo?.details ?? '')

  useEffect(() => {
    setDetailsDraft(selectedTodo?.details ?? '')
  }, [selectedTodo?.id])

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
                {isDeleting ? 'Deleting...' : 'Delete task'}
              </Button>
            </div>
            <div className="task-editor-content">
              <Form onSubmit={(event) => event.preventDefault()}>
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
                <h2 id="subtasks-heading" className="child-todos-heading">
                  Subtasks
                </h2>
                {selectedTodo.children.length > 0 ? (
                  <div className="child-todo-list">
                    {selectedTodo.children.map((childTodo) => (
                      <ChildTodoFields
                        key={childTodo.id}
                        childTodo={childTodo}
                        disabled={isDeleting}
                        onUpdate={onUpdateChildTodo}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="empty-child-todos">No subtasks yet.</p>
                )}
              </section>
            </div>
          </Card.Body>
        </Card>
      ) : (
        null
      )}
    </>
  )
}

type ChildTodoFieldsProps = {
  childTodo: ChildTodo
  disabled: boolean
  onUpdate: TaskEditorProps['onUpdateChildTodo']
}

function ChildTodoFields({
  childTodo,
  disabled,
  onUpdate,
}: ChildTodoFieldsProps) {
  const [detailsDraft, setDetailsDraft] = useState(childTodo.details)

  useEffect(() => {
    setDetailsDraft(childTodo.details)
  }, [childTodo.id])

  return (
    <div className="child-todo-item">
      <h3 className="child-item-title">
        <InlineTitle
          value={childTodo.title}
          disabled={disabled}
          displayClassName="child-title-display"
          inputClassName="title-input child-title-input"
          placeholder="Untitled subtask"
          editLabel="subtask title"
          onSave={(value) => onUpdate(childTodo.id, 'title', value)}
        />
      </h3>
      <Form.Group controlId={`child-todo-details-${childTodo.id}`}>
        <Form.Control
          as="textarea"
          className="details-input child-details-input"
          rows={3}
          value={detailsDraft}
          disabled={disabled}
          aria-label="Subtask details"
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
        disabled={disabled}
        aria-label={`${value || placeholder} (edit ${editLabel})`}
        onClick={() => setIsEditing(true)}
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
      disabled={disabled}
      aria-label={editLabel}
      placeholder={placeholder}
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
