using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RotaryApi.Services.Events;

namespace RotaryApi.Controllers;

/// <summary>
/// Signed webhooks from ROW's own Kaizen Events instance (EventsWebhookService). Anonymous: the HMAC signature is the
/// auth. 404 while Events:WebhookSecret is empty, 401 on a bad or stale signature, 200 handled or a duplicate.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/events-webhooks")]
public class EventsWebhooksController(EventsWebhookService webhooks) : ControllerBase
{
    // Events' bodies are ids and statuses only: a few hundred bytes.
    public const int MaxBody = 64 * 1024;

    [HttpPost]
    [EnableRateLimiting("events-webhooks")]
    [RequestSizeLimit(MaxBody)]
    public async Task<IActionResult> Receive(CancellationToken ct)
    {
        using var ms = new MemoryStream();
        await Request.Body.CopyToAsync(ms, ct);
        var status = await webhooks.ReceiveAsync(Request.Headers["X-Kaizen-Timestamp"].FirstOrDefault(),
            Request.Headers["X-Kaizen-Signature"].FirstOrDefault(), Request.Headers["X-Kaizen-Delivery"].FirstOrDefault(), ms.ToArray(), ct);
        return StatusCode(status);
    }
}
