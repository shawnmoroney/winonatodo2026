namespace Api.Contracts;

public sealed record UpdateTaskRequest
{
    public required string Title { get; init; }

    public required string Details { get; init; }
}
