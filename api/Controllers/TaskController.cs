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
