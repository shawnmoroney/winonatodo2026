import { useEffect, useRef, useState } from 'react'
import { Button, ListGroup } from 'react-bootstrap'

export type Todo = {
  id: string
  title: string
  details: string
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
  selectedTodoId: string
  onAddTodo: () => void
  onSelectTodo: (todoId: string) => void
  onReorderTodos: (
    draggedId: string,
    targetId: string,
    position: 'before' | 'after',
  ) => void
  onDeleteTodo: (todoId: string) => void
  deletingTodoIds: Set<string>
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
  selectedTodoId,
  onAddTodo,
  onSelectTodo,
  onReorderTodos,
  onDeleteTodo,
  deletingTodoIds,
}: TaskListProps) {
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
            as="button"
            type="button"
            action
            active={todo.id === selectedTodoId}
            draggable
            aria-label={`${todo.title || 'Untitled task'}, select or drag to reorder`}
            className={[
              'task-list-item',
              draggedTodoId === todo.id ? 'is-dragging' : '',
              dropTarget?.id === todo.id
                ? `drop-${dropTarget.position}`
                : '',
            ].filter(Boolean).join(' ')}
            onClick={() => {
              if (suppressClickAfterDrag.current) {
                suppressClickAfterDrag.current = false
                return
              }
              onSelectTodo(todo.id)
            }}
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
            <span className="task-list-title">
              {todo.title || 'Untitled task'}
            </span>
          </ListGroup.Item>
        ))}
      </ListGroup>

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
            disabled={deletingTodoIds.has(contextMenu.todoId)}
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

      <p className="sidebar-hint">Drag a task to change its position.</p>
    </>
  )
}
