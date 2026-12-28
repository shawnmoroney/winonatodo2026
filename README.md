# WinnoaTodo

A task-management app with a React client and an ASP.NET Core API.

## Product assumptions

This is an opinionated to-do list: completed tasks and subtasks cannot be
reopened or returned to the editor. Closed items are shown by title only.

Note - Thespecification did not define whether completed work should be
revisitable, sotreating completion as final is an implementation
assumption, not a stated requirement... (But it isn't that much of a reach)

## Development approach

Since it was noted as a vital piece of business, I attempted to make small, atomic
commits in as much as an MVP oriented process as possible.

Driving toward this limits scope creep that was noted as being one of the items
of importance at Winona and it also allows one to utilize the stress-reducing
resultancy of one(ish) feature at a time, and moving onto the next.

## Features

- Parent and child task lists (only one ancestor level)
- Delete or mark complete parent and child tasks
- Deadline dates which are highlighted red when their date passes

## Extra "Bonus" Features

- Since it was mentioned on the initial interview, I wanted also to include some
  offline capability of the application.
  Whenever the app is taken offline, user actions are "queued" and are synced
  with the server when the application comes back online.
- I included drag and drop capability to reorder both parent tasks and child tasks.
- The parent task list shows each parent's completed-subtask count out of the
  total, making it easy to see how much work remains.

### Didn't Include, But Considered

- Prepare for multi-user concurrency (some, but it's not foolproof)
- Add Markdown support for task details.
- Client or server unit tests.
- Playwright-based acceptance tests.

## Run locally

The API targets .NET 10. Run the server and client in separate terminals from the
repository root.

Start the API:

```powershell
dotnet run --project api
```

The API listens on `http://localhost:5281`.

Start the client:

```powershell
cd client
npm install
npm run dev
```

Open the Vite URL shown in the terminal (typically `http://localhost:5173`).
The development server proxies API requests to the local API at port `5281`.
