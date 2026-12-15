using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services.Payments;

namespace RotaryApi.Controllers;

/// <summary>Tells a public payment page whether the club or district it pays collects online.</summary>
[ApiController]
[AllowAnonymous]
public class PublicCollectionController : ControllerBase
{
    /// <param name="flow">club_dues, membership_dues, event_link or donation.</param>
    /// <param name="id">The dues, payment link or campaign the page is for.</param>
    [HttpGet("api/public/collects-online/{flow}/{id:int}")]
    public async Task<IActionResult> Get(string flow, int id, [FromServices] PaymentCheckoutService checkout) =>
        await checkout.PageCollectsOnlineAsync(flow, id) is { } online
            ? Ok(new { online, message = online ? null : PaymentCheckoutService.OfflineOnlyMessage })
            : NotFound();
}
