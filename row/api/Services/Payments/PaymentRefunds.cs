using Dapper;

namespace RotaryApi.Services.Payments;

/// <summary>One line of Super Admin > Payments to check.</summary>
public sealed class PaymentIssueRow
{
    public long Id { get; set; }
    public string Kind { get; set; } = "";
    public string? Flow { get; set; }
    public string? MerchantOrderId { get; set; }
    public string GatewayPaymentId { get; set; } = "";
    public string? Description { get; set; }
    public decimal? Amount { get; set; }
    public string? Currency { get; set; }
    public string Note { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public string? ResolvedBy { get; set; }
    public string? Resolution { get; set; }
}

/// <summary>
/// Payments a person should look at: money that does not match its order, orders paid twice, refunds and
/// disputes (table payment_issues).
/// One row per payment and kind, so a repeated event updates its row instead of adding another.
/// </summary>
public sealed class PaymentIssues
{
    public const string Mismatch = "mismatch", Refund = "refund", Duplicate = "duplicate", Dispute = "dispute";
    private readonly string _conn;
    public PaymentIssues(IConfiguration config) => _conn = config.GetConnectionString("DefaultConnection")!;

    /// <summary>resolution null = somebody has to act; otherwise the row is kept as a record only.</summary>
    public async Task SaveAsync(string kind, string gatewayPaymentId, CheckoutSessionRow? session, string note, string? resolution)
    {
        await using var conn = RowDb.Connect(_conn);
        await conn.ExecuteAsync(@"
            INSERT INTO payment_issues (kind, gateway_payment_id, session_token, flow, merchant_order_id, description, amount, currency, note, created_at, resolved_at, resolution)
            VALUES (@kind, @gatewayPaymentId, @Token, @Flow, @MerchantOrderId, @Description, @Amount, @Currency, @note, UTC_TIMESTAMP(),
                    IF(@resolution IS NULL, NULL, UTC_TIMESTAMP()), @resolution)
            ON DUPLICATE KEY UPDATE
                resolved_by = IF(@resolution IS NULL AND note <> @note, NULL, resolved_by),
                resolved_at = IF(@resolution IS NOT NULL, COALESCE(resolved_at, UTC_TIMESTAMP()), IF(note = @note, resolved_at, NULL)),
                resolution = IF(@resolution IS NOT NULL, COALESCE(resolution, @resolution), IF(note = @note, resolution, NULL)),
                note = @note",
            new { kind, gatewayPaymentId, session?.Token, session?.Flow, session?.MerchantOrderId, session?.Description, session?.Amount,
                  session?.Currency, note, resolution });
    }

    public async Task<bool> ResolveAsync(string gatewayPaymentId, string kind, string resolution)
    {
        await using var conn = RowDb.Connect(_conn);
        return await conn.ExecuteAsync(@"UPDATE payment_issues SET resolved_at = UTC_TIMESTAMP(), resolution = @resolution
            WHERE gateway_payment_id = @gatewayPaymentId AND kind = @kind AND resolved_at IS NULL", new { gatewayPaymentId, kind, resolution }) > 0;
    }

    public async Task<bool> ResolveAsync(long id, int memberId, string resolution)
    {
        await using var conn = RowDb.Connect(_conn);
        return await conn.ExecuteAsync(@"UPDATE payment_issues SET resolved_at = UTC_TIMESTAMP(), resolved_by = @memberId, resolution = @resolution
            WHERE pk_id = @id AND resolved_at IS NULL", new { id, memberId, resolution }) > 0;
    }

    public async Task<bool> ExistsAsync(string gatewayPaymentId, string kind)
    {
        await using var conn = RowDb.Connect(_conn);
        return await conn.ExecuteScalarAsync<bool>("SELECT EXISTS (SELECT 1 FROM payment_issues WHERE gateway_payment_id = @gatewayPaymentId AND kind = @kind)",
            new { gatewayPaymentId, kind });
    }

    /// <summary>Open ones first, then the newest. shortcut: 200 rows, no paging; add paging when the open list passes that.</summary>
    public async Task<IReadOnlyList<PaymentIssueRow>> ListAsync()
    {
        await using var conn = RowDb.Connect(_conn);
        return (await conn.QueryAsync<PaymentIssueRow>(@"
            SELECT i.pk_id AS Id, i.kind AS Kind, i.flow AS Flow, i.merchant_order_id AS MerchantOrderId, i.gateway_payment_id AS GatewayPaymentId,
                   i.description AS Description, i.amount AS Amount, i.currency AS Currency, i.note AS Note, i.created_at AS CreatedAt,
                   i.resolved_at AS ResolvedAt, m.MemberName AS ResolvedBy, i.resolution AS Resolution
            FROM payment_issues i LEFT JOIN member_master_profile m ON m.pk_member_master_profile_id = i.resolved_by
            ORDER BY i.resolved_at IS NOT NULL, i.pk_id DESC LIMIT 200")).ToList();
    }
}

/// <summary>
/// Money that went back: refunds made in the Stripe Dashboard and lost disputes. A payment to a district or club is
/// undone in ROW, so the dues are owed again. What ROW sold itself (credits, website, subscription) may already be used,
/// so it is listed for a Super Admin instead.
/// </summary>
public sealed class PaymentRefundService
{
    private readonly string _conn;
    private readonly PaymentCheckoutService _checkout;
    private readonly PaymentIssues _issues;
    private readonly IClubDuesService _clubDues;
    private readonly ILogger<PaymentRefundService> _logger;

    public PaymentRefundService(IConfiguration config, PaymentCheckoutService checkout, PaymentIssues issues, IClubDuesService clubDues,
        ILogger<PaymentRefundService> logger)
    {
        _conn = config.GetConnectionString("DefaultConnection")!;
        _checkout = checkout;
        _issues = issues;
        _clubDues = clubDues;
        _logger = logger;
    }

    /// <summary>The whole price went back. The processing fee may stay behind: it is the gateway's, not the receiver's.</summary>
    public static bool IsFull(CheckoutSessionRow s, long refundedMinor) =>
        refundedMinor >= StripeAmounts.ToMinor(s.Amount - s.Fee, s.Currency);

    /// <summary>
    /// False = the payment itself has not been settled here yet (events can arrive out of order): answer with an error so
    /// the gateway sends this one again later. refundedMinor is the total refunded so far, as Stripe reports it.
    /// </summary>
    public async Task<bool> RefundedAsync(string gatewayPaymentId, string? merchantOrderId, long refundedMinor)
    {
        var s = await _checkout.FindByPaymentAsync(gatewayPaymentId, merchantOrderId);
        if (s == null) return true; // not a ROW checkout
        if (s.Status is not ("paid" or "refunded"))
            // A payment that never matched its order was never settled, so there is nothing to undo.
            return await _issues.ResolveAsync(gatewayPaymentId, PaymentIssues.Mismatch, "Refunded in Stripe")
                || await _issues.ExistsAsync(gatewayPaymentId, PaymentIssues.Mismatch);
        if (IsFull(s, refundedMinor)) await UndoAsync(s, gatewayPaymentId, PaymentIssues.Refund, "Refunded in full in Stripe.");
        else
            await _issues.SaveAsync(PaymentIssues.Refund, gatewayPaymentId, s,
                $"Part refund: {Units(refundedMinor, s)} of {s.Amount:0.00} {s.Currency}. ROW still shows the payment as paid.", null);
        return true;
    }

    /// <summary>A payer asked their bank for the money back. Nothing changes in ROW unless the bank decides for the payer.</summary>
    public async Task<bool> DisputedAsync(string gatewayPaymentId, string status, string? reason, long amountMinor)
    {
        var s = await _checkout.FindByPaymentAsync(gatewayPaymentId, null);
        if (s == null) return true;
        switch (status)
        {
            case "lost" when IsFull(s, amountMinor):
                await UndoAsync(s, gatewayPaymentId, PaymentIssues.Dispute, "The payer's bank took the money back (dispute lost).");
                break;
            case "lost":
                await _issues.SaveAsync(PaymentIssues.Dispute, gatewayPaymentId, s,
                    $"Dispute lost for {Units(amountMinor, s)} of {s.Amount:0.00} {s.Currency}. ROW still shows the payment as paid.", null);
                break;
            case not "lost" when s.Status == "refunded":
                break; // an older event arriving late
            case "won" or "warning_closed" or "prevented":
                await _issues.SaveAsync(PaymentIssues.Dispute, gatewayPaymentId, s, "The payer disputed this payment; the money stayed.", "Closed in Stripe");
                break;
            default:
                await _issues.SaveAsync(PaymentIssues.Dispute, gatewayPaymentId, s,
                    $"The payer disputes this payment ({(reason ?? "no reason given").Replace('_', ' ')}). Answer it in the Stripe Dashboard before its deadline.", null);
                break;
        }
        return true;
    }

    /// <summary>The bank refused the refund, so the money is back with ROW while the payment already counts as not paid.</summary>
    public async Task RefundFailedAsync(string gatewayPaymentId)
    {
        var s = await _checkout.FindByPaymentAsync(gatewayPaymentId, null);
        if (s != null)
            await _issues.SaveAsync(PaymentIssues.Refund, gatewayPaymentId, s,
                "The refund failed: the payer did not get the money. Send it another way, or record the payment by hand.", null);
    }

    private async Task UndoAsync(CheckoutSessionRow s, string gatewayPaymentId, string kind, string note)
    {
        if (s.Status == "refunded") return;
        if (s.Status != "paid")
        {
            await _issues.SaveAsync(kind, gatewayPaymentId, s, note, "Nothing to undo: ROW never counted this payment");
            return;
        }
        if (await _checkout.PaidElsewhereAsync(s))
        {
            await _issues.SaveAsync(kind, gatewayPaymentId, s, note, "The order stays paid: it was paid twice");
            await _issues.ResolveAsync(gatewayPaymentId, PaymentIssues.Duplicate, "Refunded in Stripe");
            await _checkout.MarkRefundedAsync(s.Token);
            return;
        }
        // Undo first, mark the session last: an error in between makes the gateway send the event again, and every undo
        // below is safe to run twice.
        var undone = s.Flow switch
        {
            PaymentSettlementService.FlowClubDues => await _clubDues.RefundOnlineAsync((int)s.FlowRef),
            PaymentSettlementService.FlowMembershipDues => await ExecuteAsync(@"
                UPDATE membership_dues_payments SET IsPaid = 0, PaymentStatus = 'Refunded', RejectionReason = 'Refunded by the payment provider',
                       RejectionSource = 'gateway-refund', RejectedDate = NOW(), isdeleted = 1, modified_date = NOW()
                WHERE pk_id = @Id AND IsPaid = 1 AND IsOnline = 1", s.FlowRef),
            PaymentSettlementService.FlowEventLink => await ExecuteAsync(@"
                UPDATE event_payment_members SET IsPaid = 0, PaymentStatus = 'REFUNDED', updated_date = NOW()
                WHERE pk_id = @Id AND IsPaid = 1 AND IsOnline = 1", s.FlowRef),
            PaymentSettlementService.FlowDonation => await ExecuteAsync(
                "UPDATE donations SET status = 'refunded' WHERE pk_donation_id = @Id AND status = 'paid'", s.FlowRef),
            _ => false,
        };
        var ownSale = s.Flow is PaymentSettlementService.FlowWallet or PaymentSettlementService.FlowWebsite or PaymentSettlementService.FlowSubscription;
        await _issues.SaveAsync(kind, gatewayPaymentId, s,
            ownSale ? $"{note} Take back what was delivered by hand (credits, website or subscription)." : note,
            ownSale ? null : "Undone in ROW: the payment counts as not paid");
        await _checkout.MarkRefundedAsync(s.Token);
        _logger.LogWarning("Payment {PaymentId} ({Flow} {FlowRef}) {Kind}: {Note} Undone now: {Undone}.", gatewayPaymentId, s.Flow, s.FlowRef, kind, note, undone);
    }

    private async Task<bool> ExecuteAsync(string sql, long id)
    {
        await using var conn = RowDb.Connect(_conn);
        return await conn.ExecuteAsync(sql, new { Id = id }) > 0;
    }

    private static string Units(long minor, CheckoutSessionRow s) =>
        StripeAmounts.FromMinor(minor, s.Currency).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);
}
