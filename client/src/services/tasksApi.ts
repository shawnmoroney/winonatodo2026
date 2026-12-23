import type { ChildTodo, Todo } from '../components/TaskList'

const userId = 'demo-user'

export async function createTask(): Promise<Todo> {
  const response = await fetch(
    `/api/tasks?userId=${encodeURIComponent(userId)}`,
    { method: 'POST' },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return response.json()
}

export async function closeTask(taskId: string): Promise<Todo> {
  const response = await fetch(
    `/api/tasks/${encodeURIComponent(taskId)}/close?userId=${encodeURIComponent(userId)}`,
    { method: 'POST' },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return response.json()
}

export async function closeChildTask(
  parentId: string,
  childId: string,
): Promise<ChildTodo> {
  const response = await fetch(
    `/api/tasks/${encodeURIComponent(parentId)}/children/${encodeURIComponent(childId)}/close?userId=${encodeURIComponent(userId)}`,
    { method: 'POST' },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return response.json()
}

export async function deleteTask(taskId: string): Promise<void> {
  const response = await fetch(
    `/api/tasks/${encodeURIComponent(taskId)}?userId=${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }
}

export async function  updateTask(todo: Todo): Promise<Todo> {
  const response = await fetch(
    `/api/tasks/${encodeURIComponent(todo.id)}?userId=${encodeURIComponent(userId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: todo.title,
        details: todo.details,
      }),
    },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return response.json()
}

export async function updateChildTask(
  parentId: string,
  childTodo: ChildTodo,
): Promise<ChildTodo> {
  const response = await fetch(
    `/api/tasks/${encodeURIComponent(parentId)}/children/${encodeURIComponent(childTodo.id)}?userId=${encodeURIComponent(userId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: childTodo.title,
        details: childTodo.details,
      }),
    },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return response.json()
}

export async function deleteChildTask(
  parentId: string,
  childId: string,
): Promise<void> {
  const response = await fetch(
    `/api/tasks/${encodeURIComponent(parentId)}/children/${encodeURIComponent(childId)}?userId=${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }
}

export async function createChildTask(
  parentId: string,
): Promise<ChildTodo> {
  const response = await fetch(
    `/api/tasks/${encodeURIComponent(parentId)}/children?userId=${encodeURIComponent(userId)}`,
    { method: 'POST' },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return response.json()
}

export async function reorderChildTasks(
  parentId: string,
  childIds: string[],
): Promise<Todo> {
  const response = await fetch(
    `/api/tasks/${encodeURIComponent(parentId)}/children/reorder?userId=${encodeURIComponent(userId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ childIds }),
    },
  )

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return response.json()
}
