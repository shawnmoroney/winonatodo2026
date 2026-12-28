import { useEffect, useState } from 'react'
import { Button, Card, Form } from 'react-bootstrap'
import { SubtaskList } from './SubtaskList'
import { InlineTitle } from './InlineTitle'
import type { Todo } from './TaskList'

type TaskEditorProps = {
  selectedTodo: Todo | undefined
  today: string
  closedTaskMessage: string | null
  onUpdateTodo: (
    field: 'title' | 'details' | 'deadlineDate',
    value: string | null,
  ) => void
  onUpdateParentTodo: (todo: Todo) => void
  onCloseParentTodo: (todo: Todo, message: string) => void
  queueSave: (todoId: string, save: () => Promise<unknown>) => void
  waitForPendingSaves: () => Promise<void>
  onTaskError: (error: string | null) => void
  onDeleteTodo: (todoId: string) => void
  isSaving: boolean
  isDeleting: boolean
  isParentClosing: boolean
  taskError: string | null
}
export function TaskEditor({
  selectedTodo,
  today,
  closedTaskMessage,
  onUpdateTodo,
  onUpdateParentTodo,
  onCloseParentTodo,
  queueSave,
  waitForPendingSaves,
  onTaskError,
  onDeleteTodo,
  isSaving,
  isDeleting,
  isParentClosing,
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
              <SubtaskList
                key={selectedTodo.id}
                todo={selectedTodo}
                disabled={isDeleting || isParentClosing}
                isParentClosing={isParentClosing}
                onUpdateParentTodo={onUpdateParentTodo}
                onCloseParentTodo={onCloseParentTodo}
                queueSave={queueSave}
                waitForPendingSaves={waitForPendingSaves}
                onTaskError={onTaskError}
              />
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
