using System.Collections.Concurrent;

namespace Api.Services;

public sealed record ChildTaskItem(string Id, string Title, string Details);

public sealed record TaskItem(
    string Id,
    string Title,
    string Details,
    IReadOnlyList<ChildTaskItem> Children
);

public class InMemoryTaskStore
{
    private sealed record TaskLists(TaskItem[] Active, TaskItem[] Closed);

    private readonly ConcurrentDictionary<string, TaskLists> _tasks = new(
        StringComparer.OrdinalIgnoreCase
    )
    {
        ["demo-user"] = new(
            [
                new(
                    "todo-1",
                    "Review project requirements",
                    "",
                    [
                        new("todo-1-child-1", "Identify project goals", "List the outcomes this project needs to achieve."),
                        new("todo-1-child-2", "Confirm project scope", "Note what is included and what is out of scope."),
                        new("todo-1-child-3", "Review acceptance criteria", "Check how completion and success will be measured.")
                    ]
                ),
                new(
                    "todo-2",
                    "Prepare a first draft",
                    "",
                    [
                        new("todo-2-child-1", "Outline the draft", "Organize the main sections and ideas."),
                        new("todo-2-child-2", "Write the first version", "Turn the outline into a complete initial draft."),
                        new("todo-2-child-3", "Review the draft", "Check clarity, completeness, and consistency.")
                    ]
                ),
                new(
                    "todo-3",
                    "Plan the next steps",
                    "",
                    [
                        new("todo-3-child-1", "List follow-up tasks", "Capture the work needed to move forward."),
                        new("todo-3-child-2", "Assign owners and dates", "Identify who will handle each task and when."),
                        new("todo-3-child-3", "Schedule a check-in", "Choose a time to review progress and adjust the plan.")
                    ]
                )
            ],
            []
        )
    };

    public IReadOnlyList<TaskItem> GetTasks(string userId) =>
        _tasks.TryGetValue(userId, out var tasks) ? tasks.Active : [];

    public IReadOnlyList<TaskItem> GetClosedTasks(string userId) =>
        _tasks.TryGetValue(userId, out var tasks) ? tasks.Closed : [];

    public TaskItem CreateBlankTask(string userId)
    {
        var task = new TaskItem($"todo-{Guid.NewGuid():N}", string.Empty, string.Empty, []);
        _tasks.AddOrUpdate(
            userId,
            new TaskLists([task], []),
            (_, tasks) => tasks with { Active = [.. tasks.Active, task] });
        return task;
    }

    public TaskItem? UpdateTask(string userId, string taskId, string title, string details)
    {
        while (_tasks.TryGetValue(userId, out var taskLists))
        {
            var taskIndex = Array.FindIndex(
                taskLists.Active,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal)
            );
            
            if (taskIndex < 0)
                return null;

            var updatedTask = taskLists.Active[taskIndex] with { Title = title, Details = details };
            var updatedTasks = (TaskItem[])taskLists.Active.Clone();
            updatedTasks[taskIndex] = updatedTask;
            var updatedTaskLists = taskLists with { Active = updatedTasks };

            if (_tasks.TryUpdate(userId, updatedTaskLists, taskLists))
                return updatedTask;
        }

        return null;
    }

    public IReadOnlyList<ChildTaskItem>? GetChildTasks(string userId, string parentId) =>
        FindActiveTask(userId, parentId)?.Children;

    public ChildTaskItem? GetChildTask(string userId, string parentId, string childId) =>
        FindActiveTask(userId, parentId)?.Children.FirstOrDefault(
          child => string.Equals(child.Id, childId, StringComparison.Ordinal)
    );

    public ChildTaskItem? CreateChildTask(string userId, string parentId)
    {
        while (_tasks.TryGetValue(userId, out var taskLists))
        {
            var parentIndex = Array.FindIndex(
                taskLists.Active,
                task => string.Equals(task.Id, parentId, StringComparison.Ordinal));
            if (parentIndex < 0)
                return null;

            var child = new ChildTaskItem($"todo-{Guid.NewGuid():N}", string.Empty, string.Empty);
            var updatedParent = taskLists.Active[parentIndex] with
            {
                Children = [.. taskLists.Active[parentIndex].Children, child]
            };
            var updatedActiveTasks = (TaskItem[])taskLists.Active.Clone();
            updatedActiveTasks[parentIndex] = updatedParent;

            if (_tasks.TryUpdate(
                    userId,
                    taskLists with { Active = updatedActiveTasks },
                    taskLists))
                return child;
        }

        return null;
    }

    public ChildTaskItem? UpdateChildTask(
        string userId,
        string parentId,
        string childId,
        string title,
        string details
    )
    {
        while (_tasks.TryGetValue(userId, out var taskLists))
        {
            var parentIndex = Array.FindIndex(
                taskLists.Active,
                task => string.Equals(task.Id, parentId, StringComparison.Ordinal));
            if (parentIndex < 0)
                return null;

            var parent = taskLists.Active[parentIndex];
            var childIndex = Array.FindIndex(
                parent.Children.ToArray(),
                child => string.Equals(child.Id, childId, StringComparison.Ordinal));
            if (childIndex < 0)
                return null;

            var updatedChild = parent.Children[childIndex] with { Title = title, Details = details };
            var updatedChildren = parent.Children.ToArray();
            updatedChildren[childIndex] = updatedChild;
            var updatedParent = parent with { Children = updatedChildren };
            var updatedActiveTasks = (TaskItem[])taskLists.Active.Clone();
            updatedActiveTasks[parentIndex] = updatedParent;

            if (_tasks.TryUpdate(
                    userId,
                    taskLists with { Active = updatedActiveTasks },
                    taskLists))
                return updatedChild;
        }

        return null;
    }

    public bool DeleteChildTask(string userId, string parentId, string childId)
    {
        while (_tasks.TryGetValue(userId, out var taskLists))
        {
            var parentIndex = Array.FindIndex(
                taskLists.Active,
                task => string.Equals(task.Id, parentId, StringComparison.Ordinal));
            if (parentIndex < 0)
                return false;

            var parent = taskLists.Active[parentIndex];
            var childIndex = Array.FindIndex(
                parent.Children.ToArray(),
                child => string.Equals(child.Id, childId, StringComparison.Ordinal));
            if (childIndex < 0)
                return false;

            var updatedParent = parent with
            {
                Children = parent.Children.Where((_, index) => index != childIndex).ToArray()
            };
            var updatedActiveTasks = (TaskItem[])taskLists.Active.Clone();
            updatedActiveTasks[parentIndex] = updatedParent;

            if (_tasks.TryUpdate(
                    userId,
                    taskLists with { Active = updatedActiveTasks },
                    taskLists))
                return true;
        }

        return false;
    }

    private TaskItem? FindActiveTask(string userId, string taskId) =>
        _tasks.TryGetValue(userId, out var taskLists)
            ? taskLists.Active.FirstOrDefault(
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal))
            : null;

    public TaskItem? CloseTask(string userId, string taskId)
    {
        while (_tasks.TryGetValue(userId, out var taskLists))
        {
            var taskIndex = Array.FindIndex(
                taskLists.Active,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal)
            );

            if (taskIndex < 0)
                return null;

            var task = taskLists.Active[taskIndex];
            var updatedActiveTasks = taskLists.Active
                .Where((_, index) => index != taskIndex)
                .ToArray();

            var updatedTaskLists = new TaskLists(
                updatedActiveTasks,
                [task, .. taskLists.Closed]);

            if (_tasks.TryUpdate(userId, updatedTaskLists, taskLists))
                return task;
        }

        return null;
    }

    public bool DeleteTask(string userId, string taskId)
    {
        while (_tasks.TryGetValue(userId, out var taskLists))
        {
            var taskIndex = Array.FindIndex(
                taskLists.Active,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal));
            if (taskIndex >= 0)
            {
                var updatedActiveTasks = taskLists.Active
                    .Where((_, index) => index != taskIndex)
                    .ToArray();
                var updatedTaskLists = taskLists with { Active = updatedActiveTasks };

                if (_tasks.TryUpdate(userId, updatedTaskLists, taskLists))
                    return true;

                continue;
            }

            var closedTaskIndex = Array.FindIndex(
                taskLists.Closed,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal)
            );

            if (closedTaskIndex < 0)
                return false;

            var updatedClosedTasks = taskLists.Closed
                .Where((_, index) => index != closedTaskIndex)
                .ToArray();

            var updatedClosedTaskLists = taskLists with { Closed = updatedClosedTasks };

            if (_tasks.TryUpdate(userId, updatedClosedTaskLists, taskLists))
                return true;
        }

        return false;
    }
}
