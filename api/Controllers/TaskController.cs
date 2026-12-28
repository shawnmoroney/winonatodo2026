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
        [FromQuery] string? userId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return Ok(taskStore.GetTasks(userId));
    }

    [HttpGet("closed")]
    public ActionResult<IReadOnlyList<TaskItem>> GetClosedTasks(
        [FromQuery] string? userId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return Ok(taskStore.GetClosedTasks(userId));
    }

    [HttpPost]
    public ActionResult<TaskItem> CreateTask(
        [FromQuery] string? userId,
        [FromQuery] string? taskId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        var task = taskStore.CreateBlankTask(userId, taskId);

        return CreatedAtAction(nameof(GetTasks), new { userId }, task);
    }

    [HttpPut("{id}")]
    public ActionResult<TaskItem> UpdateTask(
        string id,
        [FromQuery] string? userId,
        [FromBody] UpdateTaskRequest request
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return ToActionResult(
            taskStore.UpdateTask(userId, id, request.Title, request.Details));
    }

    [HttpGet("{parentId}/children")]
    public ActionResult<IReadOnlyList<ChildTaskItem>> GetChildTasks(
        string parentId,
        [FromQuery] string? userId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        var children = taskStore.GetChildTasks(userId, parentId);

        return children is null ? NotFound() : Ok(children);
    }

    [HttpGet("{parentId}/children/{childId}")]
    public ActionResult<ChildTaskItem> GetChildTask(
        string parentId,
        string childId,
        [FromQuery] string? userId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        var child = taskStore.GetChildTask(userId, parentId, childId);

        return child is null ? NotFound() : Ok(child);
    }

    [HttpPost("{parentId}/children")]
    public ActionResult<ChildTaskItem> CreateChildTask(
        string parentId,
        [FromQuery] string? userId,
        [FromQuery] string? childId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        var result = taskStore.CreateChildTask(userId, parentId, childId);

        if (result.Status != TaskMutationStatus.Success)
            return ToActionResult(result);

        var child = result.Value!;
        return CreatedAtAction(
            nameof(GetChildTask),
            new { parentId, childId = child.Id, userId },
            child);
    }

    [HttpPut("{parentId}/children/{childId}")]
    public ActionResult<ChildTaskItem> UpdateChildTask(
        string parentId,
        string childId,
        [FromQuery] string? userId,
        [FromBody] UpdateTaskRequest request
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return ToActionResult(taskStore.UpdateChildTask(
            userId,
            parentId,
            childId,
            request.Title,
            request.Details));
    }

    [HttpPost("{parentId}/children/{childId}/close")]
    public ActionResult<TaskItem> CloseChildTask(
        string parentId,
        string childId,
        [FromQuery] string? userId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return ToActionResult(taskStore.CloseChildTask(userId, parentId, childId));
    }

    [HttpPut("{parentId}/children/reorder")]
    public ActionResult<TaskItem> ReorderChildTasks(
        string parentId,
        [FromQuery] string? userId,
        [FromBody] ReorderChildrenRequest request
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return ToActionResult(
            taskStore.ReorderChildTasks(userId, parentId, request.ChildIds));
    }

    [HttpDelete("{parentId}/children/{childId}")]
    public ActionResult DeleteChildTask(
        string parentId,
        string childId,
        [FromQuery] string? userId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return ToActionResult(
            taskStore.DeleteChildTask(userId, parentId, childId).Status
        );
    }

    [HttpPost("{id}/close")]
    public ActionResult<TaskItem> CloseTask(string id, [FromQuery] string? userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        var task = taskStore.CloseTask(userId, id);

        return task is null ? NotFound() : Ok(task);
    }

    [HttpDelete("{id}")]
    public ActionResult DeleteTask(string id, [FromQuery] string? userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        return ToActionResult(taskStore.DeleteTask(userId, id).Status);
    }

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
            Detail = "The requested mutation is not allowed because the task or subtask is closed.",
            Instance = HttpContext.Request.Path
        });
}
