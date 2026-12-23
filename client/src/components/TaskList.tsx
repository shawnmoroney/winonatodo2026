import { useEffect, useRef, useState } from 'react'
import { Button, ListGroup } from 'react-bootstrap'

export type ChildTodo = {
  id: string
  title: string
  details: string
}

export type Todo = {
  id: string
  title: string
  details: string
  children: ChildTodo[]
}

type DropTarget = {
  id: string
  position: 'before' | 'after'
}

type ContextMenu = {
  todoId: string
  left: number
  top: number
}

type TaskListProps = {
  todos: Todo[]
  closedTodos: Todo[]
  closedTodosError: string | null
  selectedTodoId: string
  onAddTodo: () => void
  onSelectTodo: (todoId: string) => void
  onReorderTodos: (
    draggedId: string,
    targetId: string,
    position: 'before' | 'after',
  ) => void
  onCloseTodo: (todoId: string) => void
  onDeleteTodo: (todoId: string) => void
  deletingTodoIds: Set<string>
  closingTodoIds: Set<string>
}

function getDropPosition(clientY: number, bounds: DOMRect) {
  const edgeSize = bounds.height / 8
  if (clientY < bounds.top + edgeSize) {
    return 'before'
  }
  if (clientY > bounds.bottom - edgeSize) {
    return 'after'
  }
  return null
}

function getListDropTarget(
  clientY: number,
  items: HTMLElement[],
): DropTarget | null {
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    if (!item) {
      continue
    }

    const bounds = item.getBoundingClientRect()
    if (clientY < bounds.top) {
      const todoId = item.dataset.todoId
      return todoId ? { id: todoId, position: 'before' } : null
    }
  }

  const lastTodoId = items[items.length - 1]?.dataset.todoId
  return lastTodoId ? { id: lastTodoId, position: 'after' } : null
}

export function TaskList({
  todos,
  closedTodos,
  closedTodosError,
  selectedTodoId,
  onAddTodo,
  onSelectTodo,
  onReorderTodos,
  onCloseTodo,
  onDeleteTodo,
  deletingTodoIds,
  closingTodoIds,
}: TaskListProps) {
  const [isClosedExpanded, setIsClosedExpanded] = useState(false)
  const [draggedTodoId, setDraggedTodoId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null)
  const contextMenuRef = useRef<HTMLDivElement>(null)
  const suppressClickAfterDrag = useRef(false)

  useEffect(() => {
    if (!contextMenu) {
      return
    }

    function dismissContextMenu(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !contextMenuRef.current?.contains(event.target)
      ) {
        setContextMenu(null)
      }
    }

    function handleContextMenuKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setContextMenu(null)
      }
    }

    window.addEventListener('pointerdown', dismissContextMenu)
    window.addEventListener('keydown', handleContextMenuKey)
    return () => {
      window.removeEventListener('pointerdown', dismissContextMenu)
      window.removeEventListener('keydown', handleContextMenuKey)
    }
  }, [contextMenu])

  return (
    <>
      <div className="sidebar-heading">
        <p className="eyebrow">YOUR WORKSPACE</p>
        <h1>My tasks</h1>
        <p className="task-count">
          {todos.length} {todos.length === 1 ? 'task' : 'tasks'}
        </p>
      </div>

      <Button className="add-task-button" onClick={onAddTodo}>
        <span aria-hidden="true">+</span>
        Add task
      </Button>

      <ListGroup
        className="task-list"
        aria-label="To do items"
        onDragOver={(event) => {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              '[data-todo-id]',
            ),
          )
          setDropTarget(getListDropTarget(event.clientY, items))
        }}
        onDrop={(event) => {
          event.preventDefault()
          const draggedId =
            draggedTodoId || event.dataTransfer.getData('text/plain')
          const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              '[data-todo-id]',
            ),
          )
          const target = getListDropTarget(event.clientY, items)

          if (draggedId && target) {
            onReorderTodos(draggedId, target.id, target.position)
          }
          setDraggedTodoId(null)
          setDropTarget(null)
        }}
      >
        {todos.map((todo) => (
          <ListGroup.Item
            key={todo.id}
            data-todo-id={todo.id}
            active={todo.id === selectedTodoId}
            draggable
            className={[
              'task-list-item',
              draggedTodoId === todo.id ? 'is-dragging' : '',
              dropTarget?.id === todo.id
                ? `drop-${dropTarget.position}`
                : '',
            ].filter(Boolean).join(' ')}
            onContextMenu={(event) => {
              event.preventDefault()
              setContextMenu({
                todoId: todo.id,
                left: Math.max(0, Math.min(event.clientX, window.innerWidth - 160)),
                top: Math.max(0, Math.min(event.clientY, window.innerHeight - 48)),
              })
            }}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', todo.id)
              suppressClickAfterDrag.current = true
              setDraggedTodoId(todo.id)
            }}
            onDragOver={(event) => {
              event.preventDefault()
              event.stopPropagation()
              event.dataTransfer.dropEffect = 'move'
              const bounds = event.currentTarget.getBoundingClientRect()
              const position = getDropPosition(event.clientY, bounds)
              setDropTarget(position ? { id: todo.id, position } : null)
            }}
            onDrop={(event) => {
              event.preventDefault()
              event.stopPropagation()
              const draggedId =
                draggedTodoId || event.dataTransfer.getData('text/plain')
              const bounds = event.currentTarget.getBoundingClientRect()
              const position = getDropPosition(event.clientY, bounds)

              if (draggedId && position) {
                onReorderTodos(draggedId, todo.id, position)
              }
              setDraggedTodoId(null)
              setDropTarget(null)
            }}
            onDragEnd={() => {
              setDraggedTodoId(null)
              setDropTarget(null)
              setTimeout(() => {
                suppressClickAfterDrag.current = false
              }, 0)
            }}
          >
            <svg
              className="drag-handle"
              aria-hidden="true"
              viewBox="0 0 12 20"
              fill="currentColor"
            >
              <circle cx="3" cy="3" r="1.25" />
              <circle cx="9" cy="3" r="1.25" />
              <circle cx="3" cy="10" r="1.25" />
              <circle cx="9" cy="10" r="1.25" />
              <circle cx="3" cy="17" r="1.25" />
              <circle cx="9" cy="17" r="1.25" />
            </svg>
            <input
              className="task-close-checkbox"
              type="checkbox"
              aria-label={`Close ${todo.title || 'Untitled task'}`}
              checked={closingTodoIds.has(todo.id)}
              disabled={
                closingTodoIds.has(todo.id) || deletingTodoIds.has(todo.id)
              }
              draggable={false}
              onChange={() => onCloseTodo(todo.id)}
              onDragStart={(event) => event.stopPropagation()}
            />
            <button
              className="task-select-button"
              type="button"
              aria-label={`${todo.title || 'Untitled task'}, select or drag to reorder`}
              aria-pressed={todo.id === selectedTodoId}
              onClick={() => {
                if (suppressClickAfterDrag.current) {
                  suppressClickAfterDrag.current = false
                  return
                }
                onSelectTodo(todo.id)
              }}
            >
              <span className="task-list-title">
                {todo.title || 'Untitled task'}
              </span>
            </button>
          </ListGroup.Item>
        ))}
      </ListGroup>

      <section
        className={`closed-tasks${isClosedExpanded ? ' is-expanded' : ''}`}
      >
        <button
          type="button"
          className="closed-tasks-toggle"
          aria-expanded={isClosedExpanded}
          aria-controls="closed-task-items"
          onClick={() => setIsClosedExpanded((expanded) => !expanded)}
        >
          <span aria-hidden="true">{isClosedExpanded ? '−' : '+'}</span>
          <span>Closed</span>
          <span className="closed-task-count">{closedTodos.length}</span>
        </button>
        <div
          id="closed-task-items"
          className="closed-tasks-content"
          hidden={!isClosedExpanded}
        >
          {closedTodosError ? (
            <p className="closed-task-error" role="alert">
              Unable to load closed tasks: {closedTodosError}
            </p>
          ) : closedTodos.length > 0 ? (
            <ListGroup aria-label="Closed tasks">
              {closedTodos.map((todo) => (
                <ListGroup.Item key={todo.id} className="closed-task-item">
                  {todo.title || 'Untitled task'}
                </ListGroup.Item>
              ))}
            </ListGroup>
          ) : (
            <p className="empty-closed-tasks">No closed tasks.</p>
          )}
        </div>
      </section>

      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="task-context-menu"
          role="menu"
          aria-label="Task actions"
          style={{ left: contextMenu.left, top: contextMenu.top }}
        >
          <Button
            variant="link"
            className="task-context-menu-item"
            role="menuitem"
            disabled={
              deletingTodoIds.has(contextMenu.todoId) ||
              closingTodoIds.has(contextMenu.todoId)
            }
            onClick={() => {
              const { todoId } = contextMenu
              setContextMenu(null)
              onDeleteTodo(todoId)
            }}
          >
            Delete
          </Button>
        </div>
      )}

    </>
  )
}
