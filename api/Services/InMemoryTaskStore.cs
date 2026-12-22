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
}
