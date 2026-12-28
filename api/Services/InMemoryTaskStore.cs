using System.Collections.Concurrent;

namespace Api.Services;

public sealed record ChildTaskItem(
    string Id,
    string Title,
    string Details,
    bool IsClosed = false
);

public sealed record TaskItem(
    string Id,
    string Title,
    string Details,
    IReadOnlyList<ChildTaskItem> Children,
    bool IsClosed = false
);

public enum TaskMutationStatus
{
    Success,
    NotFound,
    Conflict
}

public sealed record TaskMutationResult<T>(TaskMutationStatus Status, T? Value)
{
    public static TaskMutationResult<T> Success(T value) =>
        new(TaskMutationStatus.Success, value);

    public static TaskMutationResult<T> NotFound() =>
        new(TaskMutationStatus.NotFound, default);

    public static TaskMutationResult<T> Conflict() =>
        new(TaskMutationStatus.Conflict, default);
}

public class InMemoryTaskStore
{
    private readonly ConcurrentDictionary<string, TaskItem[]> _tasks = new(
        StringComparer.OrdinalIgnoreCase
    )
    {
        ["demo-user"] =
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
    };

    public IReadOnlyList<TaskItem> GetTasks(string userId) =>
        _tasks.TryGetValue(userId, out var tasks) ? tasks : [];

    public IReadOnlyList<TaskItem> GetClosedTasks(string userId) =>
        GetTasks(userId).Where(task => task.IsClosed).ToArray();

    public TaskItem CreateBlankTask(string userId, string? taskId = null)
    {
        var id = string.IsNullOrWhiteSpace(taskId)
            ? $"todo-{Guid.NewGuid():N}"
            : taskId;
        var task = new TaskItem(id, string.Empty, string.Empty, []);

        while (true)
        {
            if (!_tasks.TryGetValue(userId, out var tasks))
            {
                if (_tasks.TryAdd(userId, [task]))
                    return task;

                continue;
            }

            var existingTask = tasks.FirstOrDefault(
                item => string.Equals(item.Id, id, StringComparison.Ordinal));
            if (existingTask is not null)
                return existingTask;

            TaskItem[] updatedTasks =
            [
                .. tasks.Where(existingTask => !existingTask.IsClosed),
                task,
                .. tasks.Where(existingTask => existingTask.IsClosed)
            ];
            if (_tasks.TryUpdate(userId, updatedTasks, tasks))
                return task;
        }
    }

    public TaskMutationResult<TaskItem> UpdateTask(
        string userId,
        string taskId,
        string title,
        string details)
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var taskIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal)
            );

            if (taskIndex < 0)
                return TaskMutationResult<TaskItem>.NotFound();

            if (tasks[taskIndex].IsClosed)
                return TaskMutationResult<TaskItem>.Conflict();

            var updatedTask = tasks[taskIndex] with { Title = title, Details = details };
            var updatedTasks = (TaskItem[])tasks.Clone();
            updatedTasks[taskIndex] = updatedTask;

            if (_tasks.TryUpdate(userId, updatedTasks, tasks))
                return TaskMutationResult<TaskItem>.Success(updatedTask);
        }

        return TaskMutationResult<TaskItem>.NotFound();
    }

    public IReadOnlyList<ChildTaskItem>? GetChildTasks(string userId, string parentId) =>
        FindOpenTask(userId, parentId)?.Children;

    public ChildTaskItem? GetChildTask(string userId, string parentId, string childId) =>
        FindOpenTask(userId, parentId)?.Children.FirstOrDefault(
          child => string.Equals(child.Id, childId, StringComparison.Ordinal)
    );

    public TaskMutationResult<ChildTaskItem> CreateChildTask(
        string userId,
        string parentId,
        string? childId = null)
    {
        var id = string.IsNullOrWhiteSpace(childId)
            ? $"todo-{Guid.NewGuid():N}"
            : childId;

        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var parentIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, parentId, StringComparison.Ordinal));
            if (parentIndex < 0)
                return TaskMutationResult<ChildTaskItem>.NotFound();
            if (tasks[parentIndex].IsClosed)
                return TaskMutationResult<ChildTaskItem>.Conflict();

            var existingChild = tasks[parentIndex].Children.FirstOrDefault(
                item => string.Equals(item.Id, id, StringComparison.Ordinal));
            if (existingChild is not null)
                return TaskMutationResult<ChildTaskItem>.Success(existingChild);

            var child = new ChildTaskItem(id, string.Empty, string.Empty);
            var updatedParent = tasks[parentIndex] with
            {
                Children = [child, .. tasks[parentIndex].Children]
            };
            var updatedTasks = (TaskItem[])tasks.Clone();
            updatedTasks[parentIndex] = updatedParent;

            if (_tasks.TryUpdate(
                    userId,
                    updatedTasks,
                    tasks))
                return TaskMutationResult<ChildTaskItem>.Success(child);
        }

        return TaskMutationResult<ChildTaskItem>.NotFound();
    }

    public TaskMutationResult<ChildTaskItem> UpdateChildTask(
        string userId,
        string parentId,
        string childId,
        string title,
        string details
    )
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var parentIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, parentId, StringComparison.Ordinal));
            if (parentIndex < 0)
                return TaskMutationResult<ChildTaskItem>.NotFound();

            var parent = tasks[parentIndex];
            if (parent.IsClosed)
                return TaskMutationResult<ChildTaskItem>.Conflict();

            var childIndex = Array.FindIndex(
                parent.Children.ToArray(),
                child => string.Equals(child.Id, childId, StringComparison.Ordinal));
            if (childIndex < 0)
                return TaskMutationResult<ChildTaskItem>.NotFound();
            if (parent.Children[childIndex].IsClosed)
                return TaskMutationResult<ChildTaskItem>.Conflict();

            var updatedChild = parent.Children[childIndex] with { Title = title, Details = details };
            var updatedChildren = parent.Children.ToArray();
            updatedChildren[childIndex] = updatedChild;
            var updatedParent = parent with { Children = updatedChildren };
            var updatedTasks = (TaskItem[])tasks.Clone();
            updatedTasks[parentIndex] = updatedParent;

            if (_tasks.TryUpdate(
                    userId,
                    updatedTasks,
                    tasks))
                return TaskMutationResult<ChildTaskItem>.Success(updatedChild);
        }

        return TaskMutationResult<ChildTaskItem>.NotFound();
    }

    public TaskMutationResult<TaskItem> CloseChildTask(
        string userId,
        string parentId,
        string childId
    )
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var parentIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, parentId, StringComparison.Ordinal));
            if (parentIndex < 0)
                return TaskMutationResult<TaskItem>.NotFound();

            var parent = tasks[parentIndex];
            var child = parent.Children.FirstOrDefault(
                item => string.Equals(item.Id, childId, StringComparison.Ordinal));
            if (child is null)
                return TaskMutationResult<TaskItem>.NotFound();
            if (child.IsClosed)
                return TaskMutationResult<TaskItem>.Success(parent);
            if (parent.IsClosed)
                return TaskMutationResult<TaskItem>.Conflict();

            var closedChild = child with { IsClosed = true };
            var updatedParent = parent with
            {
                Children =
                [
                    .. parent.Children.Where(item => !item.IsClosed && item.Id != childId),
                    closedChild,
                    .. parent.Children.Where(item => item.IsClosed)
                ]
            };
            if (updatedParent.Children.Count > 0 &&
                updatedParent.Children.All(item => item.IsClosed))
            {
                updatedParent = updatedParent with { IsClosed = true };
            }

            var updatedTasks = (TaskItem[])tasks.Clone();
            updatedTasks[parentIndex] = updatedParent;

            if (_tasks.TryUpdate(userId, updatedTasks, tasks))
                return TaskMutationResult<TaskItem>.Success(updatedParent);
        }

        return TaskMutationResult<TaskItem>.NotFound();
    }

    public TaskMutationResult<TaskItem> ReorderChildTasks(
        string userId,
        string parentId,
        string[] childIds)
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var parentIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, parentId, StringComparison.Ordinal));
            if (parentIndex < 0)
                return TaskMutationResult<TaskItem>.NotFound();

            var parent = tasks[parentIndex];
            if (parent.IsClosed ||
                childIds.Any(childId => parent.Children.Any(
                    child => child.IsClosed &&
                        string.Equals(child.Id, childId, StringComparison.Ordinal))))
            {
                return TaskMutationResult<TaskItem>.Conflict();
            }

            var reorderedChildren = childIds
                .Select(childId => parent.Children.FirstOrDefault(
                    child => string.Equals(child.Id, childId, StringComparison.Ordinal)))
                .Where(child => child is not null)
                .Cast<ChildTaskItem>()
                .ToList();

            foreach (var child in parent.Children)
            {
                if (!reorderedChildren.Any(item =>
                    string.Equals(item.Id, child.Id, StringComparison.Ordinal)))
                {
                    reorderedChildren.Add(child);
                }
            }

            var updatedParent = parent with
            {
                Children = reorderedChildren
            };
            var updatedTasks = (TaskItem[])tasks.Clone();
            updatedTasks[parentIndex] = updatedParent;

            if (_tasks.TryUpdate(
                    userId,
                    updatedTasks,
                    tasks))
                return TaskMutationResult<TaskItem>.Success(updatedParent);
        }

        return TaskMutationResult<TaskItem>.NotFound();
    }

    public TaskMutationResult<bool> DeleteChildTask(
        string userId,
        string parentId,
        string childId
    )
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var parentIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, parentId, StringComparison.Ordinal)
            );
            if (parentIndex < 0)
                return TaskMutationResult<bool>.NotFound();

            var parent = tasks[parentIndex];
            if (parent.IsClosed)
                return TaskMutationResult<bool>.Conflict();

            var childIndex = Array.FindIndex(
                parent.Children.ToArray(),
                child => string.Equals(child.Id, childId, StringComparison.Ordinal)
            );

            if (childIndex < 0)
                return TaskMutationResult<bool>.NotFound();
            if (parent.Children[childIndex].IsClosed)
                return TaskMutationResult<bool>.Conflict();

            var updatedParent = parent with
            {
                Children = parent.Children.Where((_, index) => index != childIndex).ToArray()
            };
            var updatedTasks = (TaskItem[])tasks.Clone();
            updatedTasks[parentIndex] = updatedParent;

            if (_tasks.TryUpdate
                (
                    userId,
                    updatedTasks,
                    tasks
                )
            )
            { 
              return TaskMutationResult<bool>.Success(true);
            }
        }

        return TaskMutationResult<bool>.NotFound();
    }

    private TaskItem? FindOpenTask(string userId, string taskId) =>
        _tasks.TryGetValue(userId, out var taskLists)
            ? taskLists.FirstOrDefault(
                task => !task.IsClosed &&
                    string.Equals(task.Id, taskId, StringComparison.Ordinal))
            : null;

    public TaskItem? CloseTask(string userId, string taskId)
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var taskIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal)
            );

            if (taskIndex < 0)
                return null;

            var task = tasks[taskIndex];
            if (task.IsClosed)
                return task;

            var updatedTask = task with { IsClosed = true };
            TaskItem[] updatedTasks =
            [
                .. tasks.Where((existingTask, index) =>
                    index != taskIndex && !existingTask.IsClosed),
                updatedTask,
                .. tasks.Where(existingTask => existingTask.IsClosed)
            ];

            if (_tasks.TryUpdate(userId, updatedTasks, tasks))
                return updatedTask;
        }

        return null;
    }

    public TaskMutationResult<bool> DeleteTask(string userId, string taskId)
    {
        while (_tasks.TryGetValue(userId, out var tasks))
        {
            var taskIndex = Array.FindIndex(
                tasks,
                task => string.Equals(task.Id, taskId, StringComparison.Ordinal));
            if (taskIndex < 0)
                return TaskMutationResult<bool>.NotFound();
            if (tasks[taskIndex].IsClosed)
                return TaskMutationResult<bool>.Conflict();

            var updatedTasks = tasks
                .Where((_, index) => index != taskIndex)
                .ToArray();

            if (_tasks.TryUpdate(userId, updatedTasks, tasks))
                return TaskMutationResult<bool>.Success(true);
        }

        return TaskMutationResult<bool>.NotFound();
    }
}
