using System.Collections.Concurrent;

namespace Api.Services;

public record TaskItem(string Id, string Title, string Details);

public class InMemoryTaskStore
{
    private sealed record TaskLists(TaskItem[] Active, TaskItem[] Closed);

    private readonly ConcurrentDictionary<string, TaskLists> _tasks = new(
        StringComparer.OrdinalIgnoreCase
    )
    {
        ["demo-user"] = new(
            [
                new("todo-1", "Review project requirements", ""),
                new("todo-2", "Prepare a first draft", ""),
                new("todo-3", "Plan the next steps", "")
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
        var task = new TaskItem($"todo-{Guid.NewGuid():N}", string.Empty, string.Empty);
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

            var updatedTask = new TaskItem(taskId, title, details);
            var updatedTasks = (TaskItem[])taskLists.Active.Clone();
            updatedTasks[taskIndex] = updatedTask;
            var updatedTaskLists = taskLists with { Active = updatedTasks };

            if (_tasks.TryUpdate(userId, updatedTaskLists, taskLists))
                return updatedTask;
        }

        return null;
    }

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
