namespace Api.Contracts;

/// <summary>Represents a task or its single-level child task.</summary>
public sealed record TaskItem(
    string Id,
    string Title,
    string Details,
    IReadOnlyList<TaskItem> Children,
    bool IsClosed = false,
    DateOnly? DeadlineDate = null
);
