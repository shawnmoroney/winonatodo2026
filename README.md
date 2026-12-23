# WinnoaTodo

A task-management app with a React client and an ASP.NET Core API.

## Product assumptions

This is an opinionated to-do list: completed tasks and subtasks cannot be
reopened or returned to the editor. Closed items are shown by title only. The
specification did not define whether completed work should be revisitable, so
treating completion as final is an implementation assumption, not a stated
requirement; confirm it if a reversible workflow is needed.

## Follow-up notes

### Not done yet

- Prepare for multi-user concurrency.
- Add Markdown support for task details.
- Add unit tests for the client.
- Add unit tests for the server.
