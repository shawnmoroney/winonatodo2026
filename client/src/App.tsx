import { useEffect, useState } from 'react'
import { Col, Container, Row } from 'react-bootstrap'
import './App.css'
import { TaskEditor } from './components/TaskEditor'
import { TaskList, type Todo } from './components/TaskList'

const userId = 'demo-user'

function App() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [selectedTodoId, setSelectedTodoId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    async function loadTodos() {
      try {
        const response = await fetch(
          `/api/tasks?userId=${encodeURIComponent(userId)}`,
          { signal: controller.signal },
        )
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`)
        }

        const loadedTodos: Todo[] = await response.json()
        setTodos(loadedTodos)
        setSelectedTodoId(loadedTodos[0]?.id ?? '')
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        setLoadError(
          error instanceof Error ? error.message : 'An unknown error occurred',
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadTodos()
    return () => controller.abort()
  }, [])

  const selectedTodo = todos.find((todo) => todo.id === selectedTodoId)

  function updateSelectedTodo(field: 'title' | 'details', value: string) {
    setTodos((currentTodos) =>
      currentTodos.map((todo) =>
        todo.id === selectedTodoId ? { ...todo, [field]: value } : todo,
      ),
    )
  }

  function addTodo() {
    const newTodo: Todo = {
      id: crypto.randomUUID(),
      title: 'New task',
      details: '',
    }

    setTodos((currentTodos) => [...currentTodos, newTodo])
    setSelectedTodoId(newTodo.id)
  }

  function reorderTodos(
    draggedId: string,
    targetId: string,
    position: 'before' | 'after',
  ) {
    setTodos((currentTodos) => {
      const fromIndex = currentTodos.findIndex((todo) => todo.id === draggedId)
      const targetIndex = currentTodos.findIndex((todo) => todo.id === targetId)

      if (
        fromIndex === -1 ||
        targetIndex === -1 ||
        fromIndex === targetIndex
      ) {
        return currentTodos
      }

      const reorderedTodos = [...currentTodos]
      const [movedTodo] = reorderedTodos.splice(fromIndex, 1)

      if (!movedTodo) {
        return currentTodos
      }

      const updatedTargetIndex = reorderedTodos.findIndex(
        (todo) => todo.id === targetId,
      )
      const insertionIndex =
        updatedTargetIndex + (position === 'after' ? 1 : 0)

      reorderedTodos.splice(insertionIndex, 0, movedTodo)
      return reorderedTodos
    })
  }

  return (
    <Container fluid className="task-app">
      <Row className="g-0 min-vh-100">
        <Col xs={12} md={3} lg={2} className="task-sidebar">
          <TaskList
            todos={todos}
            selectedTodoId={selectedTodoId}
            onAddTodo={addTodo}
            onSelectTodo={setSelectedTodoId}
            onReorderTodos={reorderTodos}
          />
          {isLoading && <p role="status">Loading tasks...</p>}
          {loadError && <p role="alert">Unable to load tasks: {loadError}</p>}
        </Col>

        <Col xs={12} md={9} lg={10} className="task-editor">
          <TaskEditor
            selectedTodo={selectedTodo}
            onUpdateTodo={updateSelectedTodo}
            onAddTodo={addTodo}
          />
        </Col>
      </Row>
    </Container>
  )
}

export default App
