import { useEffect, useState } from 'react'
import { Button, Card, Form } from 'react-bootstrap'
import type { Todo } from './TaskList'

type TaskEditorProps = {
  selectedTodo: Todo | undefined
  onUpdateTodo: (field: 'title' | 'details', value: string) => void
  onDeleteTodo: (todoId: string) => void
  isSaving: boolean
  isDeleting: boolean
  taskError: string | null
}

export function TaskEditor({
  selectedTodo,
  onUpdateTodo,
  onDeleteTodo,
  isSaving,
  isDeleting,
  taskError,
}: TaskEditorProps) {
  const [titleDraft, setTitleDraft] = useState(selectedTodo?.title ?? '')
  const [detailsDraft, setDetailsDraft] = useState(selectedTodo?.details ?? '')

  useEffect(() => {
    setTitleDraft(selectedTodo?.title ?? '')
    setDetailsDraft(selectedTodo?.details ?? '')
  }, [selectedTodo?.id])

  return (
    <>
      {selectedTodo ? (
        <Card className="task-details-card">
          <Card.Body>
            <div className="task-details-heading">
              <Button
                variant="outline-danger"
                disabled={isDeleting}
                onClick={() => onDeleteTodo(selectedTodo.id)}
              >
                {isDeleting ? 'Deleting...' : 'Delete task'}
              </Button>
            </div>
            <Form onSubmit={(event) => event.preventDefault()}>
              <Form.Group className="mb-4" controlId="todo-title">
                <Form.Label className="field-label">Title</Form.Label>
                <Form.Control
                  className="title-input"
                  type="text"
                  value={titleDraft}
                  disabled={isDeleting}
                  onChange={(event) => setTitleDraft(event.target.value)}
                  onBlur={() => onUpdateTodo('title', titleDraft)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      event.currentTarget.blur()
                    }
                  }}
                  placeholder="Give this task a title"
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
          </Card.Body>
        </Card>
      ) : (
        null
      )}
    </>
  )
}
