using Api.Contracts;
using Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers;

[ApiController]
[Route("api/tasks")]
public class TaskController(InMemoryTaskStore taskStore) : ControllerBase
{
    [HttpGet]
    public ActionResult<IReadOnlyList<TaskItem>> GetTasks(
        [FromQuery] string? userId,
        [FromQuery] string? parentId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");
        if (HasEmptyParentId(parentId))
            return BadRequest("A parentId query parameter cannot be empty.");

        var tasks = taskStore.GetTasks(userId, parentId);
        return tasks is null ? NotFound() : Ok(tasks);
    }

    [HttpGet("closed")]
    public ActionResult<IReadOnlyList<TaskItem>> GetClosedTasks(
        [FromQuery] string? userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return Ok(taskStore.GetClosedTasks(userId));
    }

    [HttpGet("{id}")]
    public ActionResult<TaskItem> GetTask(
        string id,
        [FromQuery] string? userId,
        [FromQuery] string? parentId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");
        if (HasEmptyParentId(parentId))
            return BadRequest("A parentId query parameter cannot be empty.");

        var task = taskStore.GetTask(userId, id, parentId);
        return task is null ? NotFound() : Ok(task);
    }

    [HttpPost]
    public ActionResult<TaskItem> CreateTask(
        [FromQuery] string? userId,
        [FromQuery] string? parentId,
        [FromQuery] string? taskId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");
        if (HasEmptyParentId(parentId))
            return BadRequest("A parentId query parameter cannot be empty.");

        var result = taskStore.CreateTask(userId, parentId, taskId);
        if (result.Status != TaskMutationStatus.Success)
            return ToActionResult(result);

        var task = result.Value!;
        return CreatedAtAction(
            nameof(GetTask),
            new { id = task.Id, userId, parentId },
            task);
    }

    [HttpPut("{id}")]
    public ActionResult<TaskItem> UpdateTask(
        string id,
        [FromQuery] string? userId,
        [FromQuery] string? parentId,
        [FromBody] UpdateTaskRequest request)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");
        if (HasEmptyParentId(parentId))
            return BadRequest("A parentId query parameter cannot be empty.");
        if (parentId is not null && request.DeadlineDate is not null)
            return BadRequest("A deadline date can only be set on a parent task.");

        return ToActionResult(taskStore.UpdateTask(
            userId, id, request.Title, request.Details, request.DeadlineDate, parentId));
    }

    [HttpPost("{id}/close")]
    public ActionResult<TaskItem> CloseTask(
        string id,
        [FromQuery] string? userId,
        [FromQuery] string? parentId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");
        if (HasEmptyParentId(parentId))
            return BadRequest("A parentId query parameter cannot be empty.");

        return ToActionResult(taskStore.CloseTask(userId, id, parentId));
    }

    [HttpPut("reorder")]
    public ActionResult<TaskItem> ReorderTasks(
        [FromQuery] string? userId,
        [FromQuery] string? parentId,
        [FromBody] ReorderTasksRequest request)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");
        if (string.IsNullOrWhiteSpace(parentId))
            return BadRequest("A parentId query parameter is required.");

        return ToActionResult(
            taskStore.ReorderTasks(userId, parentId, request.TaskIds));
    }

    [HttpDelete("{id}")]
    public ActionResult DeleteTask(
        string id,
        [FromQuery] string? userId,
        [FromQuery] string? parentId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");
        if (HasEmptyParentId(parentId))
            return BadRequest("A parentId query parameter cannot be empty.");

        return ToActionResult(taskStore.DeleteTask(userId, id, parentId).Status);
    }

    private bool HasEmptyParentId(string? parentId) =>
        Request.Query.ContainsKey(nameof(parentId)) &&
        string.IsNullOrWhiteSpace(parentId);

    private ActionResult<T> ToActionResult<T>(TaskMutationResult<T> result)
    {
        return result.Status switch
        {
            TaskMutationStatus.Success => Ok(result.Value),
            TaskMutationStatus.Conflict => ClosedItemConflict(),
            _ => NotFound()
        };
    }

    private ActionResult ToActionResult(TaskMutationStatus status)
    {
        return status switch
        {
            TaskMutationStatus.Success => NoContent(),
            TaskMutationStatus.Conflict => ClosedItemConflict(),
            _ => NotFound()
        };
    }

    private ConflictObjectResult ClosedItemConflict() =>
        Conflict(new ProblemDetails
        {
            Status = StatusCodes.Status409Conflict,
            Title = "Conflict",
            Detail = "The requested mutation is not allowed because the task or one of its children is closed.",
            Instance = HttpContext.Request.Path
        });
}
