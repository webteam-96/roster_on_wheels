using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services;
using RotaryApi.Services.Payments;
using Stripe;
using Stripe.Checkout;

namespace RotaryApi.Controllers;

/// <summary>
/// Stripe's signed events (https://docs.stripe.com/webhooks). The only place a Stripe payment is marked paid.
/// Register https://&lt;api&gt;/api/public/payments/stripe/webhook in the Stripe Dashboard for checkout.session.completed,
/// checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired,
/// charge.refunded, refund.failed, charge.dispute.created, charge.dispute.updated, charge.dispute.closed, and
/// (Connect, "connected accounts" scope) account.updated. Secrets: Payments:Stripe:WebhookSecret and, for a separate
/// Connect endpoint, Payments:Stripe:ConnectWebhookSecret. Any non-2xx makes Stripe retry, so errors return 500.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/public/payments/stripe/webhook")]
public class StripeWebhookController : ControllerBase
{
    private readonly IConfiguration _config;
    private readonly PaymentCheckoutService _checkout;
    private readonly PaymentSettlementService _settlement;
    private readonly PaymentRefundService _refunds;
    private readonly ILogger<StripeWebhookController> _logger;

    public StripeWebhookController(IConfiguration config, PaymentCheckoutService checkout, PaymentSettlementService settlement,
        PaymentRefundService refunds, ILogger<StripeWebhookController> logger)
    {
        _config = config;
        _checkout = checkout;
        _settlement = settlement;
        _refunds = refunds;
        _logger = logger;
    }

    [HttpPost]
    public async Task<IActionResult> Receive()
    {
        // The signature covers the raw body, so read it untouched.
        using var reader = new StreamReader(Request.Body);
        var json = await reader.ReadToEndAsync();
        var signature = Request.Headers["Stripe-Signature"].ToString();

        var evt = Verify(json, signature, _config["Payments:Stripe:WebhookSecret"])
            ?? Verify(json, signature, _config["Payments:Stripe:ConnectWebhookSecret"]);
        if (evt == null)
        {
            _logger.LogWarning("Stripe webhook refused: bad or missing signature.");
            return BadRequest();
        }

        switch (evt.Type)
        {
            case EventTypes.CheckoutSessionCompleted:
            case EventTypes.CheckoutSessionAsyncPaymentSucceeded:
                return await PaidAsync(evt, (Session)evt.Data.Object);
            case EventTypes.CheckoutSessionAsyncPaymentFailed:
                await CloseAsync((Session)evt.Data.Object, "failed");
                return Ok();
            case EventTypes.CheckoutSessionExpired:
                await CloseAsync((Session)evt.Data.Object, "cancelled");
                return Ok();
            case EventTypes.ChargeRefunded:
            {
                var c = (Charge)evt.Data.Object;
                string? order = null;
                c.Metadata?.TryGetValue("row_order", out order);
                // 503 = the paid event has not been handled yet; Stripe sends this one again later.
                return c.PaymentIntentId == null || await _refunds.RefundedAsync(c.PaymentIntentId, order, c.AmountRefunded) ? Ok() : StatusCode(503);
            }
            case EventTypes.RefundFailed:
                if (evt.Data.Object is Refund { PaymentIntentId: { } failed }) await _refunds.RefundFailedAsync(failed);
                return Ok();
            case EventTypes.ChargeDisputeCreated:
            case EventTypes.ChargeDisputeUpdated:
            case EventTypes.ChargeDisputeClosed:
                if (evt.Data.Object is Dispute { PaymentIntentId: { } disputed } d)
                    await _refunds.DisputedAsync(disputed, d.Status, d.Reason, d.Amount);
                return Ok();
            case EventTypes.AccountUpdated:
                await AccountUpdatedAsync((Account)evt.Data.Object);
                return Ok();
            default:
                return Ok(); // not ours to handle; 2xx so Stripe stops sending it
        }
    }

    private static Event? Verify(string json, string signature, string? secret)
    {
        if (string.IsNullOrWhiteSpace(secret) || string.IsNullOrEmpty(signature)) return null;
        // Default 5-minute tolerance; the SDK checks the event's API version only loosely (throwOnApiVersionMismatch off),
        // because Dashboard endpoints may be pinned to an older version than the SDK.
        try { return EventUtility.ConstructEvent(json, signature, secret, throwOnApiVersionMismatch: false); }
        catch (StripeException) { return null; }
    }

    private async Task<IActionResult> PaidAsync(Event evt, Session s)
    {
        // A delayed method (bank debit) completes "unpaid" and settles later on async_payment_succeeded.
        if (s.PaymentStatus != "paid" && s.PaymentStatus != "no_payment_required") return Ok();
        if (s.Metadata == null || !s.Metadata.TryGetValue("row_token", out var token)) return Ok();

        var result = await _settlement.ConfirmPaidAsync(StripePaymentGateway.GatewayCode, token,
            s.PaymentIntentId ?? s.Id, s.AmountTotal ?? 0, s.Currency ?? "");
        if (result == PaymentSettlementService.ConfirmResult.Mismatch)
            // Money taken that does not match the order: settle nothing, keep the event for a person to check.
            _logger.LogError("Stripe event {EventId}: session {SessionId} amount {Amount} {Currency} does not match order; not settled.",
                evt.Id, s.Id, s.AmountTotal, s.Currency);
        else
            _logger.LogInformation("Stripe event {EventId} ({Type}) session {SessionId}: {Result}.", evt.Id, evt.Type, s.Id, result);
        return Ok();
    }

    private async Task CloseAsync(Session s, string status)
    {
        if (s.Metadata != null && s.Metadata.TryGetValue("row_token", out var token))
            await _checkout.TryCloseAsync(token, status, ignoreExpiry: true);
    }

    /// <summary>A connected account finished (or lost) onboarding: it can take payments once charges are enabled.</summary>
    private async Task AccountUpdatedAsync(Account a)
    {
        await using var conn = RowDb.Connect(_config.GetConnectionString("DefaultConnection")!);
        await conn.ExecuteAsync(@"
            UPDATE payment_accounts
            SET verified_at = IF(@Ready, COALESCE(verified_at, UTC_TIMESTAMP()), NULL)
            WHERE gateway = 'stripe' AND gateway_account_id = @Id",
            new { Ready = a.ChargesEnabled, a.Id });
    }
}
