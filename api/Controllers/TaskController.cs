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
    public ActionResult<TaskItem> CreateTask([FromQuery] string? userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        var task = taskStore.CreateBlankTask(userId);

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

        var task = taskStore.UpdateTask(userId, id, request.Title, request.Details);

        return task is null ? NotFound() : Ok(task);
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
        [FromQuery] string? userId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        var child = taskStore.CreateChildTask(userId, parentId);

        return child is null
            ? NotFound()
            : CreatedAtAction(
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

        var child = taskStore.UpdateChildTask(
            userId,
            parentId,
            childId,
            request.Title,
            request.Details);

        return child is null ? NotFound() : Ok(child);
    }

    [HttpPost("{parentId}/children/{childId}/close")]
    public ActionResult<ChildTaskItem> CloseChildTask(
        string parentId,
        string childId,
        [FromQuery] string? userId
    )
    {
        if (string.IsNullOrWhiteSpace(userId))
            return BadRequest("A userId query parameter is required.");

        var child = taskStore.CloseChildTask(userId, parentId, childId);

        return child is null ? NotFound() : Ok(child);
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

        var task = taskStore.ReorderChildTasks(userId, parentId, request.ChildIds);

        return task is null ? NotFound() : Ok(task);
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

        return taskStore.DeleteChildTask(userId, parentId, childId) ? NoContent() : NotFound();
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

        return taskStore.DeleteTask(userId, id) ? NoContent() : NotFound();
    }
}
