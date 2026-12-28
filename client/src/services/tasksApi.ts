import type { ChildTodo, Todo } from '../components/TaskList'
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

export async function loadTasks(signal?: AbortSignal): Promise<Todo[]> {
  return request<Todo[]>(
    `/api/tasks?userId=${encodeURIComponent(userId)}`,
    { signal },
    [],
  )
}

export async function createTask(): Promise<Todo> {
  const id = createId()
  const fallback: Todo = {
    id,
    title: '',
    details: '',
    children: [],
    isClosed: false,
  }
  return request(
    `/api/tasks?userId=${encodeURIComponent(userId)}&taskId=${encodeURIComponent(id)}`,
    { method: 'POST' },
    fallback,
  )
}

export async function closeTask(todo: Todo): Promise<Todo> {
  return request(
    `/api/tasks/${encodeURIComponent(todo.id)}/close?userId=${encodeURIComponent(userId)}`,
    { method: 'POST' },
    { ...todo, isClosed: true },
  )
}

export async function closeChildTask(
  parent: Todo,
  childId: string,
): Promise<Todo> {
  const child = parent.children.find((item) => item.id === childId)
  if (!child) {
    throw new Error(`Subtask ${childId} was not found in task ${parent.id}.`)
  }

  const closedChild = { ...child, isClosed: true }
  const children = [
    ...parent.children.filter((item) => !item.isClosed && item.id !== childId),
    closedChild,
    ...parent.children.filter((item) => item.isClosed),
  ]
  const fallback: Todo = {
    ...parent,
    children,
    isClosed:
      parent.isClosed ||
      (children.length > 0 && children.every((item) => item.isClosed)),
  }

  return request(
    `/api/tasks/${encodeURIComponent(parent.id)}/children/${encodeURIComponent(childId)}/close?userId=${encodeURIComponent(userId)}`,
    { method: 'POST' },
    fallback,
  )
}

export async function deleteTask(taskId: string): Promise<void> {
  await request(
    `/api/tasks/${encodeURIComponent(taskId)}?userId=${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
    undefined,
  )
}

export async function updateTask(todo: Todo): Promise<Todo> {
  return request(
    `/api/tasks/${encodeURIComponent(todo.id)}?userId=${encodeURIComponent(userId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: todo.title,
        details: todo.details,
      }),
    },
    todo,
  )
}

export async function updateChildTask(
  parentId: string,
  childTodo: ChildTodo,
): Promise<ChildTodo> {
  return request(
    `/api/tasks/${encodeURIComponent(parentId)}/children/${encodeURIComponent(childTodo.id)}?userId=${encodeURIComponent(userId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: childTodo.title,
        details: childTodo.details,
      }),
    },
    childTodo,
  )
}

export async function deleteChildTask(
  parentId: string,
  childId: string,
): Promise<void> {
  await request(
    `/api/tasks/${encodeURIComponent(parentId)}/children/${encodeURIComponent(childId)}?userId=${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
    undefined,
  )
}

export async function createChildTask(
  parentId: string,
): Promise<ChildTodo> {
  const id = createId()
  const fallback: ChildTodo = {
    id,
    title: '',
    details: '',
    isClosed: false,
  }
  return request(
    `/api/tasks/${encodeURIComponent(parentId)}/children?userId=${encodeURIComponent(userId)}&childId=${encodeURIComponent(id)}`,
    { method: 'POST' },
    fallback,
  )
}

export async function reorderChildTasks(
  parentId: string,
  childIds: string[],
): Promise<void> {
  await request(
    `/api/tasks/${encodeURIComponent(parentId)}/children/reorder?userId=${encodeURIComponent(userId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ childIds }),
    },
    undefined,
  )
}
