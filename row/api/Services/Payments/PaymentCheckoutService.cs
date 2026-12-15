using System.Security.Cryptography;
using Dapper;
using MySqlConnector;
using System.Text.Json;

namespace RotaryApi.Services.Payments;

/// <summary>
/// What a payment flow asks the gateway to collect. Amount is always priced on the server. Fee is the gateway's
/// processing fee passed on to the payer (PaymentCheckoutService fills it): the payer pays Amount + Fee, the
/// receiver gets Amount, the fee pays the gateway.
/// </summary>
public sealed record CheckoutRequest(
    string Flow, long FlowRef, string MerchantOrderId, decimal Amount, string Currency, string Description,
    string? ReturnUrl = null, string? CancelUrl = null, decimal Fee = 0m)
{
    public decimal Total => Amount + Fee;
}

/// <summary>Gateway-neutral session the browser or app is sent to (admin types/payments.ts CheckoutSession).</summary>
public sealed record CheckoutSessionDto(string Kind, string RedirectUrl, string MerchantOrderId, string Gateway, string Token);

/// <summary>Amount = what the payer is charged (price + Fee).</summary>
public sealed record CheckoutSessionRow(
    string Token, string Gateway, string Flow, long FlowRef, string MerchantOrderId, decimal Amount, string Currency,
    string Description, string? ReturnUrl, string? CancelUrl, string Status, DateTime ExpiresAt, decimal Fee = 0m);

/// <summary>
/// The gateway's processing fee, added on top so the receiver still gets the full price. Rates per gateway and
/// currency from config, e.g. Payments:Stripe:Fees:USD:Percent=2.9 and Payments:Stripe:Fees:USD:Fixed=0.30.
/// A currency with no rate gets no fee (card surcharges are not allowed everywhere: leave those currencies out).
/// </summary>
public static class GatewayFee
{
    /// <summary>Fee so that (price + fee) minus percent and fixed leaves the price; rounded up to the currency's unit.</summary>
    public static decimal Compute(decimal price, string currency, decimal percent, decimal fix)
    {
        if (price <= 0 || (percent <= 0 && fix <= 0) || percent >= 100) return 0m;
        var total = (price + fix) / (1 - percent / 100m);
        var unit = StripeAmounts.ZeroDecimalCurrency(currency) ? 1m : 0.01m;
        total = Math.Ceiling(total / unit) * unit;
        return total - price;
    }

    public static decimal For(IConfiguration config, string gateway, decimal price, string currency)
    {
        var section = config.GetSection($"Payments:{gateway}:Fees:{currency.ToUpperInvariant()}");
        if (!section.Exists()) return 0m;
        decimal Read(string key) => decimal.TryParse(section[key], System.Globalization.NumberStyles.Number,
            System.Globalization.CultureInfo.InvariantCulture, out var v) && v > 0 ? v : 0m;
        return Compute(price, currency, Read("Percent"), Read("Fixed"));
    }
}

/// <summary>
/// One hosted payment page. To add Stripe: implement this with a Checkout Session (put Flow, FlowRef and the session
/// token in its metadata), register it in Program.cs, set Payments__Provider=stripe, and have its signed webhook call
/// PaymentSettlementService.SettleAsync. No payment flow changes.
/// </summary>
public interface IPaymentGateway
{
    string Code { get; }
    Task<string> CreateHostedPageAsync(CheckoutRequest request, string sessionToken);
}

/// <summary>No money moves: sends the payer to ROW's own /pay/simulated page, which chooses the outcome.</summary>
public sealed class SimulatedPaymentGateway : IPaymentGateway
{
    public const string GatewayCode = "simulated";
    private readonly IConfiguration _config;
    public SimulatedPaymentGateway(IConfiguration config) => _config = config;
    public string Code => GatewayCode;

    public Task<string> CreateHostedPageAsync(CheckoutRequest request, string sessionToken) =>
        Task.FromResult($"{(_config["FrontendUrl"] ?? "http://localhost:3000").TrimEnd('/')}/pay/simulated/{sessionToken}");
}

/// <summary>Turns an order's stored splits into the rows a settlement report shows when no real gateway settles.</summary>
public static class SimulatedSettlements
{
    public static List<(string VendorId, decimal Amount)> Split(string? splitsJson, decimal total)
    {
        var rows = new List<(string, decimal)>();
        if (!string.IsNullOrWhiteSpace(splitsJson))
        {
            using var doc = JsonDocument.Parse(splitsJson);
            foreach (var s in doc.RootElement.EnumerateArray())
            {
                var vendor = s.TryGetProperty("vendor_id", out var v) ? v.GetString() : null;
                if (string.IsNullOrWhiteSpace(vendor)) continue;
                var amount = s.TryGetProperty("amount", out var a) ? a.GetDecimal()
                    : s.TryGetProperty("percentage", out var p) ? Math.Round(total * p.GetDecimal() / 100m, 2, MidpointRounding.AwayFromZero)
                    : 0m;
                if (amount > 0) rows.Add((vendor, amount));
            }
        }
        if (rows.Count == 0) rows.Add(("MAIN", total));
        return rows;
    }
}

/// <summary>Picks the configured gateway and stores each session. Payments:Provider unset = the seam is off.</summary>
public sealed class PaymentCheckoutService
{
    public const string NoGatewayMessage = "Online payments are not available yet.";

    private readonly string _conn;
    private readonly string _frontendUrl;
    private readonly IConfiguration _config;
    private readonly IPaymentGateway? _gateway;
    private readonly HashSet<string> _simulatedDistricts;
    private readonly bool _simulateAnywhere;

    public PaymentCheckoutService(IConfiguration config, IWebHostEnvironment env, IEnumerable<IPaymentGateway> gateways,
        ILogger<PaymentCheckoutService> logger)
    {
        _conn = config.GetConnectionString("DefaultConnection")!;
        _config = config;
        _frontendUrl = (config["FrontendUrl"] ?? "http://localhost:3000").TrimEnd('/');

        // District numbers the simulator may be used for, e.g. Payments__SimulatedDistricts=5656. Outside a developer's
        // machine an empty list means none: a simulated payment marks real rows paid.
        _simulatedDistricts = (config["Payments:SimulatedDistricts"] ?? "")
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToHashSet(StringComparer.OrdinalIgnoreCase);
        _simulateAnywhere = _simulatedDistricts.Count == 0 && env.IsDevelopment();

        var provider = config["Payments:Provider"]?.Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(provider)) return;

        // A simulated payment marks real rows paid, so it runs in Development and Staging only. No setting overrides this.
        if (provider == SimulatedPaymentGateway.GatewayCode && !env.IsDevelopment() && !env.IsStaging())
        {
            logger.LogError("Payments:Provider=simulated is ignored in {Environment}.", env.EnvironmentName);
            return;
        }
        _gateway = gateways.FirstOrDefault(g => g.Code == provider);
        if (_gateway == null) logger.LogError("Payments:Provider {Provider} has no gateway registered.", provider);
    }

    public bool Enabled => _gateway != null;
    public string? GatewayCode => _gateway?.Code;
    public bool IsSimulated => _gateway?.Code == SimulatedPaymentGateway.GatewayCode;

    private MySqlConnection Conn() => RowDb.Connect(_conn);

    /// <summary>Absolute URL for a path inside the admin app; anything that is not a plain local path falls to null.</summary>
    public string? LocalUrl(string? path)
    {
        if (string.IsNullOrWhiteSpace(path) || path[0] != '/' || path.StartsWith("//") || path.Contains('\\')) return null;
        return _frontendUrl + path;
    }

    public async Task<CheckoutSessionDto> CreateAsync(CheckoutRequest r)
    {
        if (_gateway == null) throw new InvalidOperationException("Online payments are not switched on.");
        if (IsSimulated && !await IsSimulationAllowedAsync(r.Flow, r.FlowRef))
            throw new InvalidOperationException(NoGatewayMessage);
        if (!await CollectsOnlineAsync(r.Flow, r.FlowRef))
            throw new InvalidOperationException(OfflineOnlyMessage);
        // Owner, 2026-12-03: on every payment the payer covers the gateway's fee, so the receiver gets the full price.
        r = r with { Fee = FeeFor(r.Amount, r.Currency) };
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
        var redirectUrl = await _gateway.CreateHostedPageAsync(r, token);

        await using var conn = Conn();
        await conn.ExecuteAsync(@"
            INSERT INTO payment_checkout_sessions
                (session_token, gateway, flow, flow_ref, merchant_order_id, amount, fee_amount, currency, description,
                 return_url, cancel_url, status, expires_at, created_date)
            VALUES (@Token, @Gateway, @Flow, @FlowRef, @MerchantOrderId, @Total, @Fee, @Currency, @Description,
                 @ReturnUrl, @CancelUrl, 'open', DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR), UTC_TIMESTAMP())",
            new { Token = token, Gateway = _gateway.Code, r.Flow, r.FlowRef, r.MerchantOrderId, r.Total, r.Fee, r.Currency,
                  r.Description, r.ReturnUrl, r.CancelUrl });
        return new CheckoutSessionDto("Redirect", redirectUrl, r.MerchantOrderId, _gateway.Code, token);
    }

    public const string OfflineOnlyMessage =
        "This district or club takes payments offline only. Please pay them directly; they will record your payment.";

    /// <summary>
    /// The Online / Offline switch on the admin Payments page (payment_collection_settings, no row = online).
    /// Applies to money owed to a district or club; a club's payments also stop when its district is set to offline.
    /// ROW's own sales (wallet, website, subscription) are never affected.
    /// </summary>
    public async Task<bool> CollectsOnlineAsync(string flow, long flowRef)
    {
        return !StripePaymentGateway.PayeeSql.TryGetValue(flow, out var sql) || await PayeeCollectsOnlineAsync(sql, flowRef);
    }

    // Who is paid by a dues campaign, a payment link or a donation campaign, before any order exists. Same payee as
    // StripePaymentGateway.PayeeSql finds from the order.
    private static readonly Dictionary<string, string> PageSql = new()
    {
        [PaymentSettlementService.FlowClubDues] = "SELECT 'district' AS OwnerType, fk_district_id AS OwnerId FROM club_dues WHERE pk_club_dues_id = @Id",
        [PaymentSettlementService.FlowMembershipDues] =
            "SELECT IF(fk_club_id > 0, 'club', 'district') AS OwnerType, IF(fk_club_id > 0, fk_club_id, fk_district_id) AS OwnerId FROM membership_dues WHERE pk_membership_dues_id = @Id",
        [PaymentSettlementService.FlowEventLink] =
            "SELECT IF(fk_club_id > 0, 'club', 'district') AS OwnerType, IF(fk_club_id > 0, fk_club_id, fk_district_master_id) AS OwnerId FROM event_payment_links WHERE pk_id = @Id",
        [PaymentSettlementService.FlowDonation] =
            "SELECT scope_type AS OwnerType, scope_id AS OwnerId FROM donation_campaigns WHERE pk_campaign_id = @Id AND scope_type IN ('district','club')",
    };

    /// <summary>The same switch for a public payment page, so it can leave out the Pay button instead of refusing after
    /// the click. Null when the page kind is unknown.</summary>
    public async Task<bool?> PageCollectsOnlineAsync(string flow, int id) =>
        PageSql.TryGetValue(flow, out var sql) ? await PayeeCollectsOnlineAsync(sql, id) : null;

    private async Task<bool> PayeeCollectsOnlineAsync(string sql, long flowRef)
    {
        await using var conn = Conn();
        var payee = await conn.QueryFirstOrDefaultAsync<Payee>(sql, new { Id = flowRef });
        if (payee is not { OwnerId: > 0 }) return true; // the gateway refuses an order with no payee
        return !await conn.ExecuteScalarAsync<bool>(@"
            SELECT EXISTS (
                SELECT 1 FROM payment_collection_settings s
                WHERE s.collect_online = 0
                  AND ((s.owner_type = @OwnerType AND s.owner_id = @OwnerId)
                    OR (@OwnerType = 'club' AND s.owner_type = 'district'
                        AND s.owner_id = (SELECT c.fk_district_id FROM club_master c WHERE c.pk_club_id = @OwnerId))))",
            new { payee.OwnerType, payee.OwnerId });
    }

    private static string GatewayConfigName(string code) => code == StripePaymentGateway.GatewayCode ? "Stripe" : code;

    /// <summary>The processing fee the payer will be charged on top of this amount (0 when no rate is set).</summary>
    public decimal FeeFor(decimal amount, string currency) =>
        _gateway == null ? 0m : GatewayFee.For(_config, GatewayConfigName(_gateway.Code), amount, currency);

    // The district an order belongs to, per flow. A donation for the whole instance has none, so it is refused.
    private static readonly Dictionary<string, string> DistrictSql = new()
    {
        [PaymentSettlementService.FlowWallet] = "SELECT fk_district_id FROM wallet_topup_orders WHERE pk_id = @Id",
        [PaymentSettlementService.FlowWebsite] = "SELECT fk_district_id FROM club_website_orders WHERE pk_id = @Id",
        [PaymentSettlementService.FlowSubscription] = "SELECT fk_district_id FROM subscription_orders WHERE pk_id = @Id",
        [PaymentSettlementService.FlowClubDues] = "SELECT c.fk_district_id FROM club_dues_payments p JOIN club_master c ON c.pk_club_id = p.fk_club_id WHERE p.pk_club_dues_payment_id = @Id",
        [PaymentSettlementService.FlowMembershipDues] = "SELECT md.fk_district_id FROM membership_dues_payments p JOIN membership_dues md ON md.pk_membership_dues_id = p.fk_membership_dues_id WHERE p.pk_id = @Id",
        [PaymentSettlementService.FlowEventLink] = "SELECT COALESCE(c.fk_district_id, l.fk_district_master_id) FROM event_payment_members m JOIN event_payment_links l ON l.pk_id = m.fk_payment_link_id LEFT JOIN club_master c ON c.pk_club_id = l.fk_club_id WHERE m.pk_id = @Id",
        [PaymentSettlementService.FlowDonation] = "SELECT CASE dc.scope_type WHEN 'district' THEN dc.scope_id WHEN 'club' THEN c.fk_district_id END FROM donations d JOIN donation_campaigns dc ON dc.pk_campaign_id = d.fk_campaign_id LEFT JOIN club_master c ON dc.scope_type = 'club' AND c.pk_club_id = dc.scope_id WHERE d.pk_donation_id = @Id",
    };

    /// <summary>Whether the simulator may take this order: its district is on the Payments:SimulatedDistricts list.</summary>
    public async Task<bool> IsSimulationAllowedAsync(string flow, long flowRef)
    {
        if (_simulateAnywhere) return true;
        if (_simulatedDistricts.Count == 0 || !DistrictSql.TryGetValue(flow, out var sql)) return false;
        await using var conn = Conn();
        var number = await conn.ExecuteScalarAsync<string?>(
            $"SELECT DistrictNumber FROM district_master WHERE pk_district_id = ({sql}) AND isdeleted = 0", new { Id = flowRef });
        return number != null && _simulatedDistricts.Contains(number.Trim());
    }

    public async Task<CheckoutSessionRow?> GetAsync(string token)
    {
        await using var conn = Conn();
        return await conn.QueryFirstOrDefaultAsync<CheckoutSessionRow>(@"
            SELECT session_token AS Token, gateway AS Gateway, flow AS Flow, flow_ref AS FlowRef,
                   merchant_order_id AS MerchantOrderId, amount AS Amount, currency AS Currency,
                   description AS Description, return_url AS ReturnUrl, cancel_url AS CancelUrl,
                   status AS Status, expires_at AS ExpiresAt, fee_amount AS Fee
            FROM payment_checkout_sessions WHERE session_token = @Token", new { Token = token });
    }

    /// <summary>Ends an open session without a payment (failed, cancelled). False when it is no longer open.</summary>
    public async Task<bool> TryCloseAsync(string token, string status, bool ignoreExpiry = false)
    {
        await using var conn = Conn();
        return await conn.ExecuteAsync(@"
            UPDATE payment_checkout_sessions
            SET status = @Status, completed_date = UTC_TIMESTAMP()
            WHERE session_token = @Token AND status = 'open' AND (@IgnoreExpiry OR expires_at > UTC_TIMESTAMP())",
            new { Token = token, Status = status, IgnoreExpiry = ignoreExpiry }) == 1;
    }

    /// <summary>
    /// Records that the order behind this session was delivered. Called only after delivery. A session that expired or was
    /// cancelled is marked too: the money was taken.
    /// </summary>
    public async Task MarkPaidAsync(string token, string gatewayPaymentId)
    {
        await using var conn = Conn();
        await conn.ExecuteAsync(@"
            UPDATE payment_checkout_sessions
            SET status = 'paid', gateway_payment_id = @GatewayPaymentId, completed_date = UTC_TIMESTAMP()
            WHERE session_token = @Token AND status NOT IN ('paid', 'refunded')", new { Token = token, GatewayPaymentId = gatewayPaymentId });
    }

    /// <summary>The money went back. A later repeat of the paid event must not deliver again.</summary>
    public async Task MarkRefundedAsync(string token)
    {
        await using var conn = Conn();
        await conn.ExecuteAsync("UPDATE payment_checkout_sessions SET status = 'refunded' WHERE session_token = @token", new { token });
    }

    /// <summary>The checkout behind a gateway payment: by payment id, by a listed issue, or by ROW's own order number.</summary>
    public async Task<CheckoutSessionRow?> FindByPaymentAsync(string gatewayPaymentId, string? merchantOrderId)
    {
        await using var conn = Conn();
        // shortcut: gateway_payment_id has no index; refunds and disputes are rare. Add one if this table passes ~100k rows.
        var token = await conn.ExecuteScalarAsync<string?>("SELECT session_token FROM payment_checkout_sessions WHERE gateway_payment_id = @gatewayPaymentId LIMIT 1", new { gatewayPaymentId })
            ?? await conn.ExecuteScalarAsync<string?>("SELECT session_token FROM payment_issues WHERE gateway_payment_id = @gatewayPaymentId AND session_token IS NOT NULL LIMIT 1", new { gatewayPaymentId })
            ?? await conn.ExecuteScalarAsync<string?>("SELECT session_token FROM payment_checkout_sessions WHERE merchant_order_id = @merchantOrderId", new { merchantOrderId });
        return token == null ? null : await GetAsync(token);
    }

    /// <summary>True when the same order was also paid through another checkout (two tabs, both paid).</summary>
    public async Task<bool> PaidElsewhereAsync(CheckoutSessionRow s)
    {
        await using var conn = Conn();
        return await conn.ExecuteScalarAsync<bool>(@"SELECT EXISTS (SELECT 1 FROM payment_checkout_sessions
            WHERE flow = @Flow AND flow_ref = @FlowRef AND status = 'paid' AND session_token <> @Token)", new { s.Flow, s.FlowRef, s.Token });
    }
}

/// <summary>
/// Marks the business record paid once a gateway confirms money. The simulator calls this today, a Stripe webhook
/// later. Each flow's method is idempotent, so a repeated confirmation changes nothing.
/// </summary>
public sealed class PaymentSettlementService
{
    public const string FlowWallet = "wallet";
    public const string FlowWebsite = "website";
    public const string FlowClubDues = "club_dues";
    public const string FlowMembershipDues = "membership_dues";
    public const string FlowEventLink = "event_link";
    public const string FlowSubscription = "subscription";
    public const string FlowDonation = "donation";

    private readonly PaymentCheckoutService _checkout;
    private readonly IWalletService _wallet;
    private readonly IWebsiteBillingService _website;
    private readonly IClubDuesService _clubDues;
    private readonly IMembershipDuesService _membershipDues;
    private readonly IEventPaymentLinkService _eventLinks;
    private readonly SubscriptionBillingService _subscriptions;
    private readonly DonationService _donations;
    private readonly PaymentIssues _issues;

    public PaymentSettlementService(PaymentCheckoutService checkout, IWalletService wallet, IWebsiteBillingService website,
        IClubDuesService clubDues, IMembershipDuesService membershipDues, IEventPaymentLinkService eventLinks,
        SubscriptionBillingService subscriptions, DonationService donations, PaymentIssues issues)
    {
        _issues = issues;
        _donations = donations;
        _checkout = checkout;
        _wallet = wallet;
        _website = website;
        _clubDues = clubDues;
        _membershipDues = membershipDues;
        _eventLinks = eventLinks;
        _subscriptions = subscriptions;
    }

    public async Task SettleAsync(string flow, long flowRef, string gatewayPaymentId)
    {
        switch (flow)
        {
            case FlowWallet: await _wallet.SettleOnlineAsync(flowRef, gatewayPaymentId); break;
            case FlowWebsite: await _website.SettleOnlineAsync(flowRef, gatewayPaymentId); break;
            case FlowClubDues: await _clubDues.SettleOnlineAsync((int)flowRef, gatewayPaymentId); break;
            case FlowMembershipDues: await _membershipDues.MarkOnlineDuesPaymentPaidAsync((int)flowRef, "Page"); break;
            case FlowEventLink: await _eventLinks.SettleOnlineAsync((int)flowRef, gatewayPaymentId); break;
            case FlowSubscription: await _subscriptions.SettleOnlineAsync(flowRef, gatewayPaymentId); break;
            case FlowDonation: await _donations.SettleOnlineAsync(flowRef, gatewayPaymentId); break;
            default: throw new InvalidOperationException($"Unknown payment flow '{flow}'.");
        }
    }

    /// <summary>
    /// A real gateway's signed confirmation that money was taken. The order is delivered first and the session marked paid
    /// last, so "paid" always means delivered: after an error or a crash in between, the gateway's next event delivers.
    /// Every settle method is safe to run twice, so repeated or overlapping events deliver once. The amount and currency
    /// must match what the server priced, or nothing is settled.
    /// </summary>
    public async Task<ConfirmResult> ConfirmPaidAsync(string gateway, string token, string gatewayPaymentId, long amountMinor, string currency)
    {
        var session = await _checkout.GetAsync(token);
        var taken = $"{StripeAmounts.FromMinor(amountMinor, currency):0.00} {currency.ToUpperInvariant()}";
        if (session == null || session.Gateway != gateway)
        {
            await _issues.SaveAsync(PaymentIssues.Mismatch, gatewayPaymentId, null, $"{taken} was paid, but ROW has no order for it.", null);
            return ConfirmResult.Unknown;
        }
        if (!string.Equals(session.Currency, currency, StringComparison.OrdinalIgnoreCase)
            || StripeAmounts.ToMinor(session.Amount, session.Currency) != amountMinor)
        {
            await _issues.SaveAsync(PaymentIssues.Mismatch, gatewayPaymentId, session,
                $"{taken} was paid, but the order is {session.Amount:0.00} {session.Currency}. Nothing was delivered.", null);
            return ConfirmResult.Mismatch;
        }
        if (session.Status is "paid" or "refunded") return ConfirmResult.AlreadyPaid;
        await SettleAsync(session.Flow, session.FlowRef, gatewayPaymentId); // throws = the webhook answers 500 = sent again
        await _checkout.MarkPaidAsync(token, gatewayPaymentId);
        if (await _checkout.PaidElsewhereAsync(session))
            await _issues.SaveAsync(PaymentIssues.Duplicate, gatewayPaymentId, session,
                "This order was paid twice. Refund this payment in the Stripe Dashboard; the order stays paid.", null);
        return ConfirmResult.Settled;
    }

    public enum ConfirmResult { Settled, AlreadyPaid, Unknown, Mismatch }

    /// <summary>Applies the outcome picked on the simulated page. Returns null when the token is not a simulated session.</summary>
    public async Task<CheckoutSessionRow?> SimulateAsync(string token, string outcome)
    {
        var session = await _checkout.GetAsync(token);
        if (session == null || session.Gateway != SimulatedPaymentGateway.GatewayCode
            || _checkout.GatewayCode != SimulatedPaymentGateway.GatewayCode
            || !await _checkout.IsSimulationAllowedAsync(session.Flow, session.FlowRef)) return null;

        if (outcome != "paid")
        {
            await _checkout.TryCloseAsync(token, outcome);
            return await _checkout.GetAsync(token);
        }

        if (session.Status == "open" && session.ExpiresAt > DateTime.UtcNow)
        {
            var paymentId = $"sim_{Guid.NewGuid():N}";
            await SettleAsync(session.Flow, session.FlowRef, paymentId);
            await _checkout.MarkPaidAsync(token, paymentId);
        }
        return await _checkout.GetAsync(token);
    }
}
