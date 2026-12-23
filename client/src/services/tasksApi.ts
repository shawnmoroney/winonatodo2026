import type { Todo } from '../components/TaskList'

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
