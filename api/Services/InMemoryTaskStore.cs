using System.Collections.Concurrent;

namespace Api.Services;

public record TaskItem(string Id, string Title, string Details);

public class InMemoryTaskStore
{
    private readonly ConcurrentDictionary<string, TaskItem[]> _tasks = new(
        StringComparer.OrdinalIgnoreCase)
    {
        ["demo-user"] =
        [
            new("todo-1", "Review project requirements", ""),
            new("todo-2", "Prepare a first draft", ""),
            new("todo-3", "Plan the next steps", "")
        ]
    };

    public IReadOnlyList<TaskItem> GetTasks(string userId) =>
        _tasks.GetValueOrDefault(userId, []);

    public TaskItem CreateBlankTask(string userId)
    {
        var task = new TaskItem($"todo-{Guid.NewGuid():N}", string.Empty, string.Empty);
        _tasks.AddOrUpdate(userId, [task], (_, tasks) => [.. tasks, task]);
        return task;
    }

    public TaskItem? UpdateTask(string userId, string taskId, string title, string details)
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var taskIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal));
            if (taskIndex < 0)
                return null;

            var updatedTask = new TaskItem(taskId, title, details);
            var updatedTasks = (TaskItem[])tasks.Clone();
            updatedTasks[taskIndex] = updatedTask;

            if (_tasks.TryUpdate(userId, updatedTasks, tasks))
                return updatedTask;
        }

        return null;
    }

    public bool DeleteTask(string userId, string taskId)
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var taskIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal));
            if (taskIndex < 0)
                return false;

            var updatedTasks = tasks
                .Where((_, index) => index != taskIndex)
                .ToArray();

            if (_tasks.TryUpdate(userId, updatedTasks, tasks))
                return true;
        }

        return false;
    }
}
