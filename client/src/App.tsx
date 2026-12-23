import { useEffect, useRef, useState } from 'react'
import { Col, Container, Row } from 'react-bootstrap'
import './App.css'
import { TaskEditor } from './components/TaskEditor'
import { TaskList, type Todo } from './components/TaskList'
import {
  closeTask,
  createTask,
  deleteTask,
  getClosedTasks,
  updateChildTask,
  updateTask,
} from './services/tasksApi'

const userId = 'demo-user'

function App() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [closedTodos, setClosedTodos] = useState<Todo[]>([])
  const [closedTodosError, setClosedTodosError] = useState<string | null>(null)
  const [selectedTodoId, setSelectedTodoId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [savingTodoIds, setSavingTodoIds] = useState<Set<string>>(new Set())
  const [taskError, setTaskError] = useState<string | null>(null)
  const [deletingTodoIds, setDeletingTodoIds] = useState<Set<string>>(new Set())
  const [closingTodoIds, setClosingTodoIds] = useState<Set<string>>(new Set())
  const deletingTodoIdsRef = useRef(new Set<string>())
  const closingTodoIdsRef = useRef(new Set<string>())
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())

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

        const responseTodos: Todo[] = await response.json()
        const loadedTodos = responseTodos.map((todo) => ({
          ...todo,
          children: todo.children ?? [],
        }))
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

    async function loadClosedTodos() {
      try {
        setClosedTodos(await getClosedTasks(controller.signal))
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        setClosedTodosError(
          error instanceof Error ? error.message : 'An unknown error occurred',
        )
      }
    }

    void loadTodos()
    void loadClosedTodos()
    return () => controller.abort()
  }, [])

  const selectedTodo = todos.find((todo) => todo.id === selectedTodoId)

  function updateSelectedTodo(field: 'title' | 'details', value: string) {
    const updatedTodo = todos.find((todo) => todo.id === selectedTodoId)
    if (!updatedTodo) {
      return
    }

    const nextTodo = { ...updatedTodo, [field]: value }
    setTodos((currentTodos) =>
      currentTodos.map((todo) =>
        todo.id === selectedTodoId ? nextTodo : todo,
      ),
    )
    queueTaskSave(nextTodo)
  }

  function updateChildTodo(
    childTodoId: string,
    field: 'title' | 'details',
    value: string,
  ) {
    const parentTodo = todos.find((todo) => todo.id === selectedTodoId)
    const childTodo = parentTodo?.children.find(
      (child) => child.id === childTodoId,
    )
    if (!parentTodo || !childTodo) {
      return
    }

    const nextChildTodo = { ...childTodo, [field]: value }
    const nextParentTodo = {
      ...parentTodo,
      children: parentTodo.children.map((child) =>
        child.id === childTodoId ? nextChildTodo : child,
      ),
    }
    setTodos((currentTodos) =>
      currentTodos.map((todo) =>
        todo.id === selectedTodoId ? nextParentTodo : todo,
      ),
    )
    queueSave(parentTodo.id, () => updateChildTask(parentTodo.id, nextChildTodo))
  }

  function queueTaskSave(todo: Todo) {
    queueSave(todo.id, () => updateTask(todo))
  }

  function queueSave(todoId: string, save: () => Promise<unknown>) {
    setSavingTodoIds((currentIds) =>
      new Set(currentIds).add(todoId),
    )
    setTaskError(null)

    saveQueueRef.current = saveQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        try {
          await save()
        } catch (error) {
          setTaskError(
            error instanceof Error ? error.message : 'An unknown error occurred',
          )
        } finally {
          setSavingTodoIds((currentIds) => {
            const nextIds = new Set(currentIds)
            nextIds.delete(todoId)
            return nextIds
          })
        }
      })
  }

  async function addTodo() {
    try {
      const createdTodo = await createTask()
      const newTodo = {
        ...createdTodo,
        title: 'New task',
        children: createdTodo.children ?? [],
      }
      setTodos((currentTodos) => [...currentTodos, newTodo])
      setSelectedTodoId(newTodo.id)
      setTaskError(null)

      queueTaskSave(newTodo)
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    }
  }

  async function removeTodo(todoId: string) {
    if (
      deletingTodoIdsRef.current.has(todoId) ||
      closingTodoIdsRef.current.has(todoId)
    ) {
      return
    }

    const todoTitle =
      todos.find((todo) => todo.id === todoId)?.title || 'Untitled task'
    if (!window.confirm(`Delete "${todoTitle}"? This action cannot be undone.`)) {
      return
    }

    deletingTodoIdsRef.current.add(todoId)
    setDeletingTodoIds(new Set(deletingTodoIdsRef.current))
    setTaskError(null)

    try {
      await saveQueueRef.current
      await deleteTask(todoId)

      const deletedIndex = todos.findIndex((todo) => todo.id === todoId)
      const remainingTodos = todos.filter((todo) => todo.id !== todoId)
      const fallbackTodoId =
        remainingTodos[Math.min(deletedIndex, remainingTodos.length - 1)]?.id ??
        ''

      setTodos((currentTodos) =>
        currentTodos.filter((todo) => todo.id !== todoId),
      )
      setSelectedTodoId((currentId) =>
        currentId === todoId ? fallbackTodoId : currentId,
      )
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      deletingTodoIdsRef.current.delete(todoId)
      setDeletingTodoIds(new Set(deletingTodoIdsRef.current))
    }
  }

  async function closeTodo(todoId: string) {
    if (
      closingTodoIdsRef.current.has(todoId) ||
      deletingTodoIdsRef.current.has(todoId)
    ) {
      return
    }

    const closedTodo = todos.find((todo) => todo.id === todoId)
    if (!closedTodo) {
      return
    }

    closingTodoIdsRef.current.add(todoId)
    setClosingTodoIds(new Set(closingTodoIdsRef.current))
    setTaskError(null)

    try {
      await saveQueueRef.current
      await closeTask(todoId)

      const closedIndex = todos.findIndex((todo) => todo.id === todoId)
      const remainingTodos = todos.filter((todo) => todo.id !== todoId)
      const fallbackTodoId =
        remainingTodos[Math.min(closedIndex, remainingTodos.length - 1)]?.id ??
        ''

      setTodos((currentTodos) =>
        currentTodos.filter((todo) => todo.id !== todoId),
      )
      setClosedTodos((currentTodos) => [
        closedTodo,
        ...currentTodos.filter((todo) => todo.id !== todoId),
      ])
      setSelectedTodoId((currentId) =>
        currentId === todoId ? fallbackTodoId : currentId,
      )
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      closingTodoIdsRef.current.delete(todoId)
      setClosingTodoIds(new Set(closingTodoIdsRef.current))
    }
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
            closedTodos={closedTodos}
            closedTodosError={closedTodosError}
            selectedTodoId={selectedTodoId}
            onAddTodo={addTodo}
            onSelectTodo={setSelectedTodoId}
            onReorderTodos={reorderTodos}
            onCloseTodo={closeTodo}
            onDeleteTodo={removeTodo}
            deletingTodoIds={deletingTodoIds}
            closingTodoIds={closingTodoIds}
          />
          {isLoading && <p role="status">Loading tasks...</p>}
          {loadError && <p role="alert">Unable to load tasks: {loadError}</p>}
        </Col>

        <Col xs={12} md={9} lg={10} className="task-editor">
          <TaskEditor
            selectedTodo={selectedTodo}
            onUpdateTodo={updateSelectedTodo}
            onUpdateChildTodo={updateChildTodo}
            onDeleteTodo={removeTodo}
            isSaving={selectedTodo ? savingTodoIds.has(selectedTodo.id) : false}
            isDeleting={
              selectedTodo ? deletingTodoIds.has(selectedTodo.id) : false
            }
            taskError={taskError}
          />
        </Col>
      </Row>
    </Container>
  )
}

export default App
