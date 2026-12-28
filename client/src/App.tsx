import { useEffect, useRef, useState } from 'react'
import { Button, Col, Container, Modal, Row } from 'react-bootstrap'
import './App.css'
import { TaskEditor } from './components/TaskEditor'
import { TaskList, type Todo } from './components/TaskList'
import {
  getPendingRequestCount,
  getSyncStatus,
  loadTaskSnapshot,
  refreshSyncStatus,
  saveTaskSnapshot,
  subscribeToSyncStatus,
  syncPendingRequests,
  type SyncStatus,
} from './services/offlineSync'
import {
  closeTask,
  createTask,
  deleteTask,
  loadTasks,
  updateTask,
} from './services/tasksApi'

type DeleteConfirmation = { todoId: string; title: string }

function normalizeTodos(todos: Todo[]): Todo[] {
  return todos.map((todo) => ({
    ...todo,
    deadlineDate: todo.deadlineDate ?? null,
    children: (todo.children ?? []).map((subtask) => ({
      ...subtask,
      deadlineDate: subtask.deadlineDate ?? null,
      children: subtask.children ?? [],
      isClosed: subtask.isClosed ?? false,
    })),
  }))
}

function getLocalDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function App() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [currentTime, setCurrentTime] = useState(() => new Date())
  const today = getLocalDateString(currentTime)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(getSyncStatus())
  const [syncToast, setSyncToast] = useState<{
    kind: 'online' | 'offline'
    message: string
  } | null>(null)
  const [selectedTodoId, setSelectedTodoId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [savingTodoIds, setSavingTodoIds] = useState<Set<string>>(new Set())
  const [taskError, setTaskError] = useState<string | null>(null)
  const [closedTaskMessage, setClosedTaskMessage] = useState<string | null>(null)
  const [deleteConfirmation, setDeleteConfirmation] =
    useState<DeleteConfirmation | null>(null)
  const [isDeletingConfirmation, setIsDeletingConfirmation] = useState(false)
  const [deletingTodoIds, setDeletingTodoIds] = useState<Set<string>>(new Set())
  const [closingTodoIds, setClosingTodoIds] = useState<Set<string>>(new Set())
  const deletingTodoIdsRef = useRef(new Set<string>())
  const closingTodoIdsRef = useRef(new Set<string>())
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())
  const hasHydratedRef = useRef(false)
  const syncToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const previousSyncStatusRef = useRef<SyncStatus | null>(null)

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setCurrentTime(new Date())
    }, 60_000)

    return () => window.clearInterval(timerId)
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    async function loadTodos() {
      let hasLocalSnapshot = false
      try {
        const localTodos = await loadTaskSnapshot()
        hasHydratedRef.current = true
        if (localTodos) {
          hasLocalSnapshot = true
          const hydratedTodos = normalizeTodos(localTodos)
          setTodos(hydratedTodos)
          setSelectedTodoId(
            hydratedTodos.find((todo) => !todo.isClosed)?.id ?? '',
          )
        }

        await refreshSyncStatus()
        if (navigator.onLine) {
          await syncPendingRequests()
          if ((await getPendingRequestCount()) === 0) {
            const responseTodos = await loadTasks(controller.signal)
            const loadedTodos = normalizeTodos(responseTodos)
            setTodos(loadedTodos)
            setSelectedTodoId(
              loadedTodos.find((todo) => !todo.isClosed)?.id ?? '',
            )
          }
        } else if (!hasLocalSnapshot) {
          setLoadError('No saved tasks are available while offline.')
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        if (!hasLocalSnapshot) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'An unknown error occurred',
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadTodos()
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeToSyncStatus(setSyncStatus)
    void refreshSyncStatus().catch((error: unknown) => {
      setTaskError(
        error instanceof Error ? error.message : 'Unable to read sync status.',
      )
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const previousStatus = previousSyncStatusRef.current
    previousSyncStatusRef.current = syncStatus

    if (!previousStatus || previousStatus.online === syncStatus.online) {
      return
    }

    if (syncToastTimerRef.current) {
      clearTimeout(syncToastTimerRef.current)
    }

    const toast = syncStatus.online
      ? { kind: 'online' as const, message: 'Back online.' }
      : {
          kind: 'offline' as const,
          message: 'Offline - changes are saved on this device.',
        }
    setSyncToast(toast)
    syncToastTimerRef.current = setTimeout(() => {
      setSyncToast(null)
      syncToastTimerRef.current = null
    }, 4000)
  }, [syncStatus])

  useEffect(() => {
    return () => {
      if (syncToastTimerRef.current) {
        clearTimeout(syncToastTimerRef.current)
        syncToastTimerRef.current = null
      }
    }
  }, [syncStatus])

  useEffect(() => {
    if (!hasHydratedRef.current) {
      return
    }

    void saveTaskSnapshot(todos).catch((error: unknown) => {
      setTaskError(
        error instanceof Error ? error.message : 'Unable to save local tasks.',
      )
    })
  }, [todos])

  const selectedTodo = todos.find(
    (todo) => todo.id === selectedTodoId && !todo.isClosed,
  )

  function updateSelectedTodo(
    field: 'title' | 'details' | 'deadlineDate',
    value: string | null,
  ) {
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
      setClosedTaskMessage(null)
      setSelectedTodoId(newTodo.id)
      setTaskError(null)

      queueTaskSave(newTodo)
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    }
  }

  function removeTodo(todoId: string) {
    if (
      deletingTodoIdsRef.current.has(todoId) ||
      closingTodoIdsRef.current.has(todoId)
    ) {
      return
    }

    const todo = todos.find((item) => item.id === todoId)
    if (!todo || todo.isClosed) {
      return
    }

    setDeleteConfirmation({
      todoId,
      title: todo.title || 'Untitled task',
    })
  }

  async function confirmDelete() {
    if (!deleteConfirmation || isDeletingConfirmation) {
      return
    }

    const confirmation = deleteConfirmation
    if (
      deletingTodoIdsRef.current.has(confirmation.todoId) ||
      closingTodoIdsRef.current.has(confirmation.todoId)
    ) {
      setDeleteConfirmation(null)
      return
    }

    deletingTodoIdsRef.current.add(confirmation.todoId)
    setDeletingTodoIds(new Set(deletingTodoIdsRef.current))
    setIsDeletingConfirmation(true)
    setTaskError(null)

    try {
      await saveQueueRef.current
      await deleteTask(confirmation.todoId)

      const deletedIndex = todos.findIndex(
        (todo) => todo.id === confirmation.todoId,
      )
      const remainingTodos = todos.filter(
        (todo) => todo.id !== confirmation.todoId,
      )
      const fallbackTodoId =
        remainingTodos[
          Math.min(deletedIndex, remainingTodos.length - 1)
        ]?.id ?? ''

      setTodos((currentTodos) =>
        currentTodos.filter((todo) => todo.id !== confirmation.todoId),
      )
      setSelectedTodoId((currentId) =>
        currentId === confirmation.todoId ? fallbackTodoId : currentId,
      )
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      deletingTodoIdsRef.current.delete(confirmation.todoId)
      setDeletingTodoIds(new Set(deletingTodoIdsRef.current))
      setDeleteConfirmation(null)
      setIsDeletingConfirmation(false)
    }
  }

  function cancelDelete() {
    if (!isDeletingConfirmation) {
      setDeleteConfirmation(null)
    }
  }

  async function closeTodo(todoId: string) {
    if (
      closingTodoIdsRef.current.has(todoId) ||
      deletingTodoIdsRef.current.has(todoId)
    ) {
      return
    }

    const todoToClose = todos.find(
      (todo) => todo.id === todoId && !todo.isClosed,
    )
    if (!todoToClose) {
      return
    }

    closingTodoIdsRef.current.add(todoId)
    setClosingTodoIds(new Set(closingTodoIdsRef.current))
    setTaskError(null)

    try {
      await saveQueueRef.current
      const closedTodo = await closeTask(todoToClose)

      const openTodos = todos.filter((todo) => !todo.isClosed)
      const closedIndex = openTodos.findIndex((todo) => todo.id === todoId)
      const remainingTodos = openTodos.filter((todo) => todo.id !== todoId)
      const fallbackTodoId =
        remainingTodos[Math.min(closedIndex, remainingTodos.length - 1)]?.id ??
        ''

      setTodos((currentTodos) => [
        ...currentTodos.filter(
          (todo) => todo.id !== todoId && !todo.isClosed,
        ),
        closedTodo,
        ...currentTodos.filter((todo) => todo.isClosed),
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

  function selectTodo(todoId: string) {
    setClosedTaskMessage(null)
    setSelectedTodoId(todoId)
  }

  function reorderTodos(
    draggedId: string,
    targetId: string,
    position: 'before' | 'after',
  ) {
    setTodos((currentTodos) => {
      const openTodos = currentTodos.filter((todo) => !todo.isClosed)
      const closedTodos = currentTodos.filter((todo) => todo.isClosed)
      const fromIndex = openTodos.findIndex((todo) => todo.id === draggedId)
      const targetIndex = openTodos.findIndex((todo) => todo.id === targetId)

      if (
        fromIndex === -1 ||
        targetIndex === -1 ||
        fromIndex === targetIndex
      ) {
        return currentTodos
      }

      const reorderedTodos = [...openTodos]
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
      return [...reorderedTodos, ...closedTodos]
    })
  }

  function updateSubtasksParent(updatedParentTodo: Todo) {
    setTodos((currentTodos) =>
      currentTodos.map((todo) =>
        todo.id === updatedParentTodo.id
          ? updatedParentTodo
          : todo,
      ),
    )
  }

  function closeSubtasksParent(updatedParentTodo: Todo, message: string) {
    setTodos((currentTodos) => [
      ...currentTodos.filter(
        (todo) => todo.id !== updatedParentTodo.id && !todo.isClosed,
      ),
      updatedParentTodo,
      ...currentTodos.filter(
        (todo) => todo.id !== updatedParentTodo.id && todo.isClosed,
      ),
    ])
    setClosedTaskMessage(message)
  }

  function waitForPendingSaves() {
    return saveQueueRef.current
  }

  return (
    <Container fluid className="task-app">
      <Row className="g-0 min-vh-100">
        <Col xs={12} md={3} lg={2} className="task-sidebar">
          <TaskList
            todos={todos}
            today={today}
            selectedTodoId={selectedTodoId}
            onAddTodo={addTodo}
            onSelectTodo={selectTodo}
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
            today={today}
            closedTaskMessage={closedTaskMessage}
            onUpdateTodo={updateSelectedTodo}
            onUpdateParentTodo={updateSubtasksParent}
            onCloseParentTodo={closeSubtasksParent}
            queueSave={queueSave}
            waitForPendingSaves={waitForPendingSaves}
            onTaskError={setTaskError}
            onDeleteTodo={removeTodo}
            isSaving={selectedTodo ? savingTodoIds.has(selectedTodo.id) : false}
            isDeleting={
              selectedTodo ? deletingTodoIds.has(selectedTodo.id) : false
            }
            isParentClosing={
              selectedTodo ? closingTodoIds.has(selectedTodo.id) : false
            }
            taskError={taskError}
          />
        </Col>
      </Row>
      {syncToast && (
        <div
          className={`sync-toast sync-toast-${syncToast.kind}`}
          role="status"
          aria-live="polite"
        >
          {syncToast.message}
        </div>
      )}
      {deleteConfirmation && (
        <Modal
          show
          onHide={cancelDelete}
          centered
          backdrop={isDeletingConfirmation ? 'static' : true}
          keyboard={!isDeletingConfirmation}
          className="delete-confirmation-modal"
          aria-labelledby="delete-confirmation-title"
        >
          <Modal.Header closeButton={!isDeletingConfirmation}>
            <Modal.Title id="delete-confirmation-title">
              Delete task?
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
              onClick={cancelDelete}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={isDeletingConfirmation}
              onClick={confirmDelete}
            >
              {isDeletingConfirmation ? 'Deleting...' : 'Delete'}
            </Button>
          </Modal.Footer>
        </Modal>
      )}
    </Container>
  )
}

export default App
