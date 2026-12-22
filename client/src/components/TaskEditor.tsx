import { useEffect, useState } from 'react'
import { Button, Card, Form } from 'react-bootstrap'
import type { Todo } from './TaskList'

type TaskEditorProps = {
  selectedTodo: Todo | undefined
  onUpdateTodo: (field: 'title' | 'details', value: string) => void
  onAddTodo: () => void
}

export function TaskEditor({
  selectedTodo,
  onUpdateTodo,
  onAddTodo,
}: TaskEditorProps) {
  const [titleDraft, setTitleDraft] = useState(selectedTodo?.title ?? '')
  const [detailsDraft, setDetailsDraft] = useState(selectedTodo?.details ?? '')

  useEffect(() => {
    setTitleDraft(selectedTodo?.title ?? '')
    setDetailsDraft(selectedTodo?.details ?? '')
  }, [selectedTodo?.id])

  return (
    <>
      <header className="workspace-header">
        <div>
          <p className="eyebrow">TASK WORKSPACE</p>
          <h2>Make room for what matters.</h2>
          <p className="workspace-subtitle">
            Select a task to update its title and details.
          </p>
        </div>
      </header>

      {selectedTodo ? (
        <Card className="task-details-card">
          <Card.Body>
            <p className="eyebrow">TASK DETAILS</p>
            <Form onSubmit={(event) => event.preventDefault()}>
              <Form.Group className="mb-4" controlId="todo-title">
                <Form.Label className="field-label">Title</Form.Label>
                <Form.Control
                  className="title-input"
                  type="text"
                  value={titleDraft}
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
                  onChange={(event) => setDetailsDraft(event.target.value)}
                  onBlur={() => onUpdateTodo('details', detailsDraft)}
                  placeholder="Add notes, steps, or anything else you want to remember..."
                />
                <Form.Text className="details-hint">
                  Add any context or next steps for this task.
                </Form.Text>
              </Form.Group>
            </Form>
          </Card.Body>
        </Card>
      ) : (
        <div className="empty-selection">
          <h3>No task selected</h3>
          <p>Add a task or select one from the list to get started.</p>
          <Button className="add-task-button" onClick={onAddTodo}>
            Add your first task
          </Button>
        </div>
      )}
    </>
  )
}
