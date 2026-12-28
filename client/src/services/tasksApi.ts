import type { Todo } from '../components/TaskList'
import { enqueueRequest } from './offlineSync'

const userId = 'demo-user'

type RequestOptions = {
  method?: string
  headers?: Record<string, string>
  body?: string
  signal?: AbortSignal
}

async function request<T>(
  url: string,
  options: RequestOptions,
  fallback: T,
): Promise<T> {
  const method = options.method ?? 'GET'
  if (!navigator.onLine && method !== 'GET') {
    await enqueueRequest({
      url,
      method,
      headers: options.headers,
      body: options.body,
    })
    return fallback
  }

  let response: Response
  try {
    response = await fetch(url, options)
  } catch (error) {
    if (method !== 'GET' && error instanceof TypeError) {
      await enqueueRequest({
        url,
        method,
        headers: options.headers,
        body: options.body,
      })
      return fallback
    }
    throw error
  }

  if (method !== 'GET' && response.status >= 500) {
    await enqueueRequest({
      url,
      method,
      headers: options.headers,
      body: options.body,
    })
    return fallback
  }
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }
  if (response.status === 204) {
    return fallback
  }

  return response.json() as Promise<T>
}

function createId(): string {
  return `todo-${crypto.randomUUID().replaceAll('-', '')}`
}

function taskQuery(parentId?: string): string {
  const query = new URLSearchParams({ userId })
  if (parentId !== undefined) {
    query.set('parentId', parentId)
  }
  return query.toString()
}

export async function loadTasks(signal?: AbortSignal): Promise<Todo[]> {
  return request<Todo[]>(
    `/api/tasks?${taskQuery()}`,
    { signal },
    [],
  )
}

export async function createTask(parentId?: string): Promise<Todo> {
  const id = createId()
  const fallback: Todo = {
    id,
    title: '',
    details: '',
    deadlineDate: null,
    children: [],
    isClosed: false,
  }
  return request(
    `/api/tasks?${taskQuery(parentId)}&taskId=${encodeURIComponent(id)}`,
    { method: 'POST' },
    fallback,
  )
}

export async function closeTask(
  todo: Todo,
  parentId?: string,
): Promise<Todo> {
  return request(
    `/api/tasks/${encodeURIComponent(todo.id)}/close?${taskQuery(parentId)}`,
    { method: 'POST' },
    { ...todo, isClosed: true },
  )
}

export async function deleteTask(
  taskId: string,
  parentId?: string,
): Promise<void> {
  await request(
    `/api/tasks/${encodeURIComponent(taskId)}?${taskQuery(parentId)}`,
    { method: 'DELETE' },
    undefined,
  )
}

export async function updateTask(
  todo: Todo,
  parentId?: string,
): Promise<Todo> {
  return request(
    `/api/tasks/${encodeURIComponent(todo.id)}?${taskQuery(parentId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: todo.title,
        details: todo.details,
        deadlineDate: todo.deadlineDate,
      }),
    },
    todo,
  )
}

export async function reorderTasks(
  parentId: string,
  taskIds: string[],
): Promise<void> {
  await request(
    `/api/tasks/reorder?${taskQuery(parentId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds }),
    },
    undefined,
  )
}
