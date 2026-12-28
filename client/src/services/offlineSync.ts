import type { Todo } from '../components/TaskList'

type PendingRequest = {
  id: string
  url: string
  method: string
  headers?: Record<string, string>
  body?: string
}

type OfflineState = {
  id: 'current'
  todos: Todo[] | null
  requests: PendingRequest[]
}

export type SyncStatus = {
  online: boolean
  syncing: boolean
  pendingCount: number
  error: string | null
}

const databaseName = 'winnoa-todo-offline'
const objectStoreName = 'state'
const stateKey = 'current'
const listeners = new Set<(status: SyncStatus) => void>()

let syncStatus: SyncStatus = {
  online: typeof navigator === 'undefined' || navigator.onLine,
  syncing: false,
  pendingCount: 0,
  error: null,
}
let syncPromise: Promise<void> | null = null

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)

    request.onupgradeneeded = () => {
      request.result.createObjectStore(objectStoreName, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to open local task storage.'))
  })
}

function updateState(
  update: (state: OfflineState) => OfflineState,
): Promise<OfflineState> {
  return openDatabase().then(
    (database) =>
      new Promise((resolve, reject) => {
        const transaction = database.transaction(objectStoreName, 'readwrite')
        const store = transaction.objectStore(objectStoreName)
        const request = store.get(stateKey)
        let nextState: OfflineState = {
          id: stateKey,
          todos: null,
          requests: [],
        }

        request.onsuccess = () => {
          const currentState: OfflineState = request.result ?? nextState
          Reflect.deleteProperty(currentState, 'failedRequests')
          nextState = update(currentState)
          store.put(nextState)
        }
        transaction.oncomplete = () => {
          database.close()
          resolve(nextState)
        }
        transaction.onerror = () => {
          database.close()
          reject(
            transaction.error ??
              new Error('Unable to update local task storage.'),
          )
        }
        transaction.onabort = () => {
          database.close()
          reject(
            transaction.error ??
              new Error('Local task storage transaction was aborted.'),
          )
        }
      }),
  )
}

function readState(): Promise<OfflineState> {
  return openDatabase().then(
    (database) =>
      new Promise((resolve, reject) => {
        const transaction = database.transaction(objectStoreName, 'readwrite')
        const store = transaction.objectStore(objectStoreName)
        const request = store.get(stateKey)

        request.onsuccess = () => {
          const state: OfflineState = request.result ?? {
            id: stateKey,
            todos: null,
            requests: [],
          }
          if (Reflect.has(state, 'failedRequests')) {
            const migratedState = { ...state }
            Reflect.deleteProperty(migratedState, 'failedRequests')
            store.put(migratedState)
            resolve(migratedState)
          } else {
            resolve(state)
          }
        }
        request.onerror = () =>
          reject(request.error ?? new Error('Unable to read local task storage.'))
        transaction.oncomplete = () => database.close()
        transaction.onerror = () => {
          database.close()
          reject(
            transaction.error ??
              new Error('Unable to read local task storage.'),
          )
        }
      }),
  )
}

function publishStatus(nextStatus: Partial<SyncStatus>) {
  syncStatus = {
    ...syncStatus,
    ...nextStatus,
    online: typeof navigator === 'undefined' || navigator.onLine,
  }
  for (const listener of listeners) {
    listener(syncStatus)
  }
}

export function getSyncStatus(): SyncStatus {
  return syncStatus
}

export function subscribeToSyncStatus(
  listener: (status: SyncStatus) => void,
): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function refreshSyncStatus(): Promise<SyncStatus> {
  const state = await readState()
  publishStatus({ pendingCount: state.requests.length })
  return syncStatus
}

export async function loadTaskSnapshot(): Promise<Todo[] | null> {
  return (await readState()).todos
}

export async function saveTaskSnapshot(todos: Todo[]): Promise<void> {
  await updateState((state) => ({ ...state, todos }))
}

export async function getPendingRequestCount(): Promise<number> {
  return (await readState()).requests.length
}

export async function enqueueRequest(request: Omit<PendingRequest, 'id'>) {
  const pendingRequest: PendingRequest = {
    ...request,
    id: crypto.randomUUID(),
  }
  const state = await updateState((current) => ({
    ...current,
    requests: [...current.requests, pendingRequest],
  }))
  publishStatus({ pendingCount: state.requests.length, error: null })
  if (typeof navigator === 'undefined' || navigator.onLine) {
    void syncPendingRequests()
  }
}

function migrateLegacyTaskRequest(request: PendingRequest): PendingRequest {
  const url = new URL(request.url, window.location.origin)
  let body = request.body
  let match = url.pathname.match(/^\/api\/tasks\/([^/]+)\/children\/reorder$/)

  if (match) {
    url.pathname = '/api/tasks/reorder'
    url.searchParams.set('parentId', decodeURIComponent(match[1]!))
    const reorderRequest = JSON.parse(body ?? '{}') as {
      childIds?: string[]
      taskIds?: string[]
    }
    body = JSON.stringify({
      taskIds: reorderRequest.taskIds ?? reorderRequest.childIds,
    })
  } else {
    match = url.pathname.match(
      /^\/api\/tasks\/([^/]+)\/children\/([^/]+)\/close$/,
    )
    if (match) {
      url.pathname = `/api/tasks/${match[2]}/close`
      url.searchParams.set('parentId', decodeURIComponent(match[1]!))
    } else {
      match = url.pathname.match(/^\/api\/tasks\/([^/]+)\/children\/([^/]+)$/)
      if (match) {
        url.pathname = `/api/tasks/${match[2]}`
        url.searchParams.set('parentId', decodeURIComponent(match[1]!))
      } else {
        match = url.pathname.match(/^\/api\/tasks\/([^/]+)\/children$/)
        if (match) {
          url.pathname = '/api/tasks'
          url.searchParams.set('parentId', decodeURIComponent(match[1]!))
          const childId = url.searchParams.get('childId')
          if (childId !== null) {
            url.searchParams.delete('childId')
            url.searchParams.set('taskId', childId)
          }
        } else {
          return request
        }
      }
    }
  }

  return {
    ...request,
    url: `${url.pathname}${url.search}`,
    body,
  }
}

export function syncPendingRequests(): Promise<void> {
  if (syncPromise) {
    return syncPromise
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    publishStatus({ online: false })
    return Promise.resolve()
  }

  publishStatus({ syncing: true, error: null })
  syncPromise = (async () => {
    let discardedNotFoundCount = 0
    try {
      while (typeof navigator === 'undefined' || navigator.onLine) {
        const state = await readState()
        const queuedRequest = state.requests[0]
        if (!queuedRequest) {
          publishStatus({ pendingCount: 0 })
          return
        }

        const pending = migrateLegacyTaskRequest(queuedRequest)
        if (pending.url !== queuedRequest.url || pending.body !== queuedRequest.body) {
          await updateState((current) => ({
            ...current,
            requests: current.requests.map((request) =>
              request.id === pending.id ? pending : request,
            ),
          }))
        }

        let response: Response
        try {
          response = await fetch(pending.url, {
            method: pending.method,
            headers: pending.headers,
            body: pending.body,
          })
        } catch (error) {
          publishStatus({
            error:
              error instanceof Error
                ? error.message
                : 'Unable to reach the server while syncing.',
          })
          return
        }

        const alreadyDeleted =
          response.status === 404 && pending.method === 'DELETE'
        if (response.status === 404 && !alreadyDeleted) {
          const nextState = await updateState((current) => ({
            ...current,
            requests: current.requests.filter(
              (request) => request.id !== pending.id,
            ),
          }))
          discardedNotFoundCount += 1
          publishStatus({
            pendingCount: nextState.requests.length,
            error: `${discardedNotFoundCount} ${
              discardedNotFoundCount === 1 ? 'change was' : 'changes were'
            } discarded because the task was not found.`,
          })
          continue
        }
        if (!response.ok && !alreadyDeleted) {
          publishStatus({
            error: `Sync failed with status ${response.status}. Pending changes were kept.`,
          })
          return
        }

        const nextState = await updateState((current) => ({
          ...current,
          requests: current.requests.filter(
            (request) => request.id !== pending.id,
          ),
        }))
        publishStatus({ pendingCount: nextState.requests.length })
      }
    } catch (error) {
      publishStatus({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to sync pending changes.',
      })
    } finally {
      const shouldResume =
        syncStatus.pendingCount > 0 &&
        syncStatus.error === null &&
        (typeof navigator === 'undefined' || navigator.onLine)
      syncPromise = null
      publishStatus({ syncing: false })
      if (shouldResume) {
        void syncPendingRequests()
      }
    }
  })()
  return syncPromise
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    publishStatus({ online: true })
    void syncPendingRequests()
  })
  window.addEventListener('offline', () => publishStatus({ online: false }))
}
