import { useState } from 'react'
import { Col, Container, Row } from 'react-bootstrap'
import './App.css'
import { TaskEditor } from './components/TaskEditor'
import { TaskList, type Todo } from './components/TaskList'

const initialTodos: Todo[] = [
  { id: 'todo-1', title: 'Review project requirements', details: '' },
  { id: 'todo-2', title: 'Prepare a first draft', details: '' },
  { id: 'todo-3', title: 'Plan the next steps', details: '' },
]

function App() {
  const [todos, setTodos] = useState(initialTodos)
  const [selectedTodoId, setSelectedTodoId] = useState(initialTodos[0].id)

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
