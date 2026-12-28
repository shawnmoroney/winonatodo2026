namespace Api.Contracts;

/// <summary>Contains the editable fields for a task.</summary>
public sealed record UpdateTaskRequest
{
    public required string Title { get; init; }

    public required string Details { get; init; }

    public DateOnly? DeadlineDate { get; init; }
}

/// <summary>Specifies the ordering of a parent's child tasks.</summary>
public sealed record ReorderTasksRequest
{
    public required string[] TaskIds { get; init; }
}
