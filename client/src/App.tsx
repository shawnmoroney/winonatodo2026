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
  reorderTasks,
  updateTask,
} from './services/tasksApi'

type DeleteConfirmation =
  | { kind: 'task'; todoId: string; title: string }
  | {
      kind: 'subtask'
      parentTodoId: string
      childTodoId: string
      title: string
    }

function normalizeTodos(todos: Todo[]): Todo[] {
  return todos.map((todo) => ({
    ...todo,
    deadlineDate: todo.deadlineDate ?? null,
    children: (todo.children ?? []).map((child) => ({
      ...child,
      deadlineDate: child.deadlineDate ?? null,
      children: child.children ?? [],
      isClosed: child.isClosed ?? false,
    })),
  }))
}

function App() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(getSyncStatus())
  const [syncToast, setSyncToast] = useState<{
    kind: 'error' | 'offline' | 'syncing' | 'success'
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
  const [deletingChildTodoIds, setDeletingChildTodoIds] = useState<Set<string>>(
    new Set(),
  )
  const [closingTodoIds, setClosingTodoIds] = useState<Set<string>>(new Set())
  const [closingChildTodoIds, setClosingChildTodoIds] = useState<Set<string>>(
    new Set(),
  )
  const [addingSubtaskTodoIds, setAddingSubtaskTodoIds] = useState<Set<string>>(
    new Set(),
  )
  const deletingTodoIdsRef = useRef(new Set<string>())
  const deletingChildTodoIdsRef = useRef(new Set<string>())
  const closingTodoIdsRef = useRef(new Set<string>())
  const closingChildTodoIdsRef = useRef(new Set<string>())
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())
  const hasHydratedRef = useRef(false)
  const syncToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const previousSyncStatusRef = useRef<SyncStatus | null>(null)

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

    let toast: {
      kind: 'error' | 'offline' | 'syncing' | 'success'
      message: string
    } | null = null

    if (syncStatus.error) {
      toast = {
        kind: 'error',
        message: `Sync issue: ${syncStatus.error}`,
      }
    } else if (!syncStatus.online) {
      toast = {
        kind: 'offline',
        message: 'Offline - changes are saved on this device.',
      }
    } else if (syncStatus.syncing) {
      toast = {
        kind: 'syncing',
        message: `Syncing ${syncStatus.pendingCount} pending ${
          syncStatus.pendingCount === 1 ? 'change' : 'changes'
        }...`,
      }
    } else if (syncStatus.pendingCount > 0) {
      toast = {
        kind: 'offline',
        message: `${syncStatus.pendingCount} ${
          syncStatus.pendingCount === 1 ? 'change' : 'changes'
        } waiting to sync.`,
      }
    } else if (
      previousStatus &&
      (previousStatus.syncing ||
        previousStatus.pendingCount > 0 ||
        previousStatus.error ||
        !previousStatus.online)
    ) {
      toast = {
        kind: 'success',
        message: 'All changes synced.',
      }
    }

    if (syncToastTimerRef.current) {
      clearTimeout(syncToastTimerRef.current)
    }

    setSyncToast(toast)
    if (toast) {
      syncToastTimerRef.current = setTimeout(() => {
        setSyncToast(null)
        syncToastTimerRef.current = null
      }, toast.kind === 'error' ? 6000 : 4000)
    }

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
    queueSave(parentTodo.id, () => updateTask(nextChildTodo, parentTodo.id))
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

  async function addSubtask(todoId: string) {
    if (addingSubtaskTodoIds.has(todoId)) {
      return
    }

    setAddingSubtaskTodoIds((currentIds) =>
      new Set(currentIds).add(todoId),
    )
    setTaskError(null)

    try {
      const createdChildTodo = await createTask(todoId)
      setTodos((currentTodos) =>
        currentTodos.map((todo) =>
          todo.id === todoId
            ? { ...todo, children: [createdChildTodo, ...todo.children] }
            : todo,
        ),
      )
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      setAddingSubtaskTodoIds((currentIds) => {
        const nextIds = new Set(currentIds)
        nextIds.delete(todoId)
        return nextIds
      })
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
      kind: 'task',
      todoId,
      title: todo.title || 'Untitled task',
    })
  }

  function removeSubtask(parentTodoId: string, childTodoId: string) {
    if (
      deletingChildTodoIdsRef.current.has(childTodoId) ||
      closingChildTodoIdsRef.current.has(childTodoId) ||
      deletingTodoIdsRef.current.has(parentTodoId)
    ) {
      return
    }

    const parentTodo = todos.find((todo) => todo.id === parentTodoId)
    const childTodo = parentTodo?.children.find(
      (child) => child.id === childTodoId,
    )
    if (!parentTodo || parentTodo.isClosed || !childTodo || childTodo.isClosed) {
      return
    }

    setDeleteConfirmation({
      kind: 'subtask',
      parentTodoId,
      childTodoId,
      title: childTodo.title || 'Untitled subtask',
    })
  }

  async function confirmDelete() {
    if (!deleteConfirmation || isDeletingConfirmation) {
      return
    }

    const confirmation = deleteConfirmation
    if (confirmation.kind === 'task') {
      if (
        deletingTodoIdsRef.current.has(confirmation.todoId) ||
        closingTodoIdsRef.current.has(confirmation.todoId)
      ) {
        setDeleteConfirmation(null)
        return
      }

      deletingTodoIdsRef.current.add(confirmation.todoId)
      setDeletingTodoIds(new Set(deletingTodoIdsRef.current))
    } else {
      if (
        deletingChildTodoIdsRef.current.has(confirmation.childTodoId) ||
        closingChildTodoIdsRef.current.has(confirmation.childTodoId) ||
        deletingTodoIdsRef.current.has(confirmation.parentTodoId) ||
        closingTodoIdsRef.current.has(confirmation.parentTodoId)
      ) {
        setDeleteConfirmation(null)
        return
      }

      deletingChildTodoIdsRef.current.add(confirmation.childTodoId)
      setDeletingChildTodoIds(new Set(deletingChildTodoIdsRef.current))
    }

    setIsDeletingConfirmation(true)
    setTaskError(null)

    try {
      await saveQueueRef.current

      if (confirmation.kind === 'task') {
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
      } else {
        await deleteTask(confirmation.childTodoId, confirmation.parentTodoId)
        setTodos((currentTodos) =>
          currentTodos.map((todo) =>
            todo.id === confirmation.parentTodoId
              ? {
                  ...todo,
                  children: todo.children.filter(
                    (child) => child.id !== confirmation.childTodoId,
                  ),
                }
              : todo,
          ),
        )
      }
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      if (confirmation.kind === 'task') {
        deletingTodoIdsRef.current.delete(confirmation.todoId)
        setDeletingTodoIds(new Set(deletingTodoIdsRef.current))
      } else {
        deletingChildTodoIdsRef.current.delete(confirmation.childTodoId)
        setDeletingChildTodoIds(new Set(deletingChildTodoIdsRef.current))
      }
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

  async function closeSubtask(parentTodoId: string, childTodoId: string) {
    if (
      closingChildTodoIdsRef.current.has(childTodoId) ||
      deletingChildTodoIdsRef.current.has(childTodoId) ||
      deletingTodoIdsRef.current.has(parentTodoId) ||
      closingTodoIdsRef.current.has(parentTodoId)
    ) {
      return
    }

    const parentTodo = todos.find((todo) => todo.id === parentTodoId)
    const childTodo = parentTodo?.children.find(
      (child) => child.id === childTodoId && !child.isClosed,
    )
    if (!parentTodo || parentTodo.isClosed || !childTodo) {
      return
    }

    closingChildTodoIdsRef.current.add(childTodoId)
    setClosingChildTodoIds(new Set(closingChildTodoIdsRef.current))
    setTaskError(null)

    try {
      await saveQueueRef.current
      const closedChildTodo = await closeTask(childTodo, parentTodoId)
      const children = [
        ...parentTodo.children.filter(
          (child) => !child.isClosed && child.id !== childTodoId,
        ),
        closedChildTodo,
        ...parentTodo.children.filter((child) => child.isClosed),
      ]
      const updatedParentTodo: Todo = {
        ...parentTodo,
        children,
        isClosed:
          parentTodo.isClosed ||
          (children.length > 0 && children.every((child) => child.isClosed)),
      }

      setTodos((currentTodos) => {
        if (!updatedParentTodo.isClosed) {
          return currentTodos.map((todo) =>
            todo.id === parentTodoId ? updatedParentTodo : todo,
          )
        }

        return [
          ...currentTodos.filter(
            (todo) => todo.id !== parentTodoId && !todo.isClosed,
          ),
          updatedParentTodo,
          ...currentTodos.filter(
            (todo) => todo.id !== parentTodoId && todo.isClosed,
          ),
        ]
      })

      if (updatedParentTodo.isClosed) {
        setClosedTaskMessage(
          `"${parentTodo.title || 'Untitled task'}" was closed because all subtasks are complete.`,
        )
      }
    } catch (error) {
      setTaskError(
        error instanceof Error ? error.message : 'An unknown error occurred',
      )
    } finally {
      closingChildTodoIdsRef.current.delete(childTodoId)
      setClosingChildTodoIds(new Set(closingChildTodoIdsRef.current))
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

  function reorderSubtasks(
    parentTodoId: string,
    draggedId: string,
    targetId: string,
    position: 'before' | 'after',
  ) {
    const parentTodo = todos.find((todo) => todo.id === parentTodoId)
    if (!parentTodo) {
      return
    }

    const openChildren = parentTodo.children.filter((child) => !child.isClosed)
    const closedChildren = parentTodo.children.filter((child) => child.isClosed)
    const fromIndex = openChildren.findIndex(
      (child) => child.id === draggedId,
    )
    const targetIndex = openChildren.findIndex(
      (child) => child.id === targetId,
    )
    if (fromIndex === -1 || targetIndex === -1 || fromIndex === targetIndex) {
      return
    }

    const reorderedChildren = [...openChildren]
    const [movedChild] = reorderedChildren.splice(fromIndex, 1)
    if (!movedChild) {
      return
    }

    const updatedTargetIndex = reorderedChildren.findIndex(
      (child) => child.id === targetId,
    )
    const insertionIndex =
      updatedTargetIndex + (position === 'after' ? 1 : 0)
    reorderedChildren.splice(insertionIndex, 0, movedChild)

    setTodos((currentTodos) =>
      currentTodos.map((todo) =>
        todo.id === parentTodoId
          ? { ...todo, children: [...reorderedChildren, ...closedChildren] }
          : todo,
      ),
    )
    setTaskError(null)
    queueSave(parentTodoId, () =>
      reorderTasks(parentTodoId, reorderedChildren.map((child) => child.id)),
    )
  }

  return (
    <Container fluid className="task-app">
      <Row className="g-0 min-vh-100">
        <Col xs={12} md={3} lg={2} className="task-sidebar">
          <TaskList
            todos={todos}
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
            closedTaskMessage={closedTaskMessage}
            onUpdateTodo={updateSelectedTodo}
            onUpdateChildTodo={updateChildTodo}
            onDeleteSubtask={removeSubtask}
            onCloseSubtask={closeSubtask}
            onAddSubtask={addSubtask}
            onReorderSubtasks={reorderSubtasks}
            onDeleteTodo={removeTodo}
            deletingChildTodoIds={deletingChildTodoIds}
            closingChildTodoIds={closingChildTodoIds}
            isSaving={selectedTodo ? savingTodoIds.has(selectedTodo.id) : false}
            isDeleting={
              selectedTodo ? deletingTodoIds.has(selectedTodo.id) : false
            }
            isAddingSubtask={
              selectedTodo
                ? addingSubtaskTodoIds.has(selectedTodo.id)
                : false
            }
            taskError={taskError}
          />
        </Col>
      </Row>
      {syncToast && (
        <div
          className={`sync-toast sync-toast-${syncToast.kind}`}
          role={syncToast.kind === 'error' ? 'alert' : 'status'}
          aria-live={syncToast.kind === 'error' ? 'assertive' : 'polite'}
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
              Delete {deleteConfirmation.kind === 'subtask' ? 'subtask' : 'task'}?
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
