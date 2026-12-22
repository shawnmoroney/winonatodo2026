using Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace Api.Controllers;

[ApiController]
[Route("api/tasks")]
public class TaskController(InMemoryTaskStore taskStore) : ControllerBase
{
    [HttpGet]
    public ActionResult<IReadOnlyList<TaskItem>> GetTasks(
        [FromQuery] string? userId)
    {
        if (string.IsNullOrWhiteSpace(userId))
        {
            return BadRequest("A userId query parameter is required.");
        }

        return Ok(taskStore.GetTasks(userId));
    }
}
