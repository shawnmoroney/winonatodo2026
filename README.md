# WinnoaTodo

A task-management app with a React client and an ASP.NET Core API.

## Product assumptions

This is an opinionated to-do list: completed tasks and subtasks cannot be
reopened or returned to the editor. Closed items are shown by title only. The
specification did not define whether completed work should be revisitable, so
treating completion as final is an implementation assumption, not a stated
requirement; confirm it if a reversible workflow is needed.

## Offline behavior

The client saves the task snapshot and pending API mutations in IndexedDB. Task
and subtask changes can be made offline, survive a refresh, and are replayed in
order when the browser reconnects. A non-blocking status message shows
connectivity and sync errors. In production, a service worker caches the app
shell and built assets so the client can reopen without a network connection.

Offline data is local to the current browser. The API still uses an in-memory
store, so server data is not durable across API restarts; this change does not
add multi-device synchronization or conflict resolution.

## Follow-up notes

### Not done yet

- Prepare for multi-user concurrency.
- Add Markdown support for task details.
- Add unit tests for the client.
- Add unit tests for the server.
