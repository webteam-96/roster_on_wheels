using Dapper;
using MySqlConnector;
using Stripe;
using Stripe.Checkout;

namespace RotaryApi.Services.Payments;

/// <summary>Who receives a payment: null owner = ROW itself (subscriptions, club websites, wallet credits).</summary>
public sealed record Payee(string OwnerType, int OwnerId);

/// <summary>
/// Stripe Checkout behind IPaymentGateway (Payments:Provider=stripe). Money owed to a district or club goes to its
/// connected Stripe account as a destination charge; ROW's own sales stay on the platform account. Settlement happens
/// only in the signed webhook (StripeWebhookController), never on the browser's return.
/// Keys: Payments:Stripe:SecretKey, Payments:Stripe:WebhookSecret (env or server web.config, never the repo).
/// </summary>
public sealed class StripePaymentGateway : IPaymentGateway
{
    public const string GatewayCode = "stripe";
    public const string FriendlyError = "The payment provider could not start the payment. Please try again in a minute.";

    private readonly string _conn;
    private readonly string _frontendUrl;
    private readonly StripeClient? _client;
    private readonly ILogger<StripePaymentGateway> _logger;

    public StripePaymentGateway(IConfiguration config, ILogger<StripePaymentGateway> logger)
    {
        _conn = config.GetConnectionString("DefaultConnection")!;
        _frontendUrl = (config["FrontendUrl"] ?? "http://localhost:3000").TrimEnd('/');
        _logger = logger;
        var key = config["Payments:Stripe:SecretKey"];
        if (string.IsNullOrWhiteSpace(key)) return;
        // Timeout on every call; the SDK retries 409/429/5xx and dropped connections with the same idempotency key.
        var http = new SystemNetHttpClient(new HttpClient { Timeout = TimeSpan.FromSeconds(30) }, maxNetworkRetries: 2);
        var apiBase = config["Payments:Stripe:ApiBase"]; // tests only: e.g. stripe-mock
        _client = new StripeClient(key, httpClient: http, apiBase: string.IsNullOrWhiteSpace(apiBase) ? null : apiBase);
    }

    public string Code => GatewayCode;
    public bool Configured => _client != null;

    private StripeClient Client => _client ?? throw new InvalidOperationException("Stripe is not configured (Payments:Stripe:SecretKey).");

    public async Task<string> CreateHostedPageAsync(CheckoutRequest r, string sessionToken)
    {
        var payee = await ResolvePayeeAsync(r.Flow, r.FlowRef);
        string? destination = null;
        if (payee != null)
        {
            destination = await ConnectedAccountIdAsync(payee)
                ?? throw new InvalidOperationException(payee.OwnerType == "club"
                    ? "This club has not connected a Stripe account yet, so it cannot take online payments."
                    : "This district has not connected a Stripe account yet, so it cannot take online payments.");
        }

        var options = new SessionCreateOptions
        {
            Mode = "payment",
            ClientReferenceId = r.MerchantOrderId,
            // Stripe needs somewhere to send the payer back; flows without a return page land on the admin home.
            SuccessUrl = r.ReturnUrl ?? _frontendUrl + "/",
            CancelUrl = r.CancelUrl ?? r.ReturnUrl ?? _frontendUrl + "/",
            // Our own session lasts an hour; Stripe needs at least 30 minutes.
            ExpiresAt = DateTime.UtcNow.AddMinutes(59),
            // ROW already prices in the district's currency; Stripe's own conversion (plus its fee) would also change
            // the amount the webhook reports, which the settlement check compares with the order.
            AdaptivePricing = new SessionAdaptivePricingOptions { Enabled = false },
            Metadata = new Dictionary<string, string>
            {
                ["row_token"] = sessionToken, ["row_flow"] = r.Flow, ["row_flow_ref"] = r.FlowRef.ToString(),
            },
            LineItems =
            [
                new SessionLineItemOptions
                {
                    Quantity = 1,
                    PriceData = new SessionLineItemPriceDataOptions
                    {
                        Currency = r.Currency.ToLowerInvariant(),
                        UnitAmount = StripeAmounts.ToMinor(r.Amount, r.Currency),
                        ProductData = new SessionLineItemPriceDataProductDataOptions { Name = Truncate(r.Description, 250) },
                    },
                },
            ],
            PaymentIntentData = new SessionPaymentIntentDataOptions
            {
                Description = Truncate(r.Description, 250),
                Metadata = new Dictionary<string, string> { ["row_order"] = r.MerchantOrderId },
                // The district or club receives the price; the passed-on fee stays with ROW, which pays Stripe's fee.
                TransferData = destination == null ? null : new SessionPaymentIntentDataTransferDataOptions
                {
                    Destination = destination,
                    Amount = r.Fee > 0 ? StripeAmounts.ToMinor(r.Amount, r.Currency) : null,
                },
                // The district or club is the seller of record (its name on the card statement, its country's rules),
                // so ROW does not hold the money it collects for them.
                OnBehalfOf = destination,
            },
        };

        if (r.Fee > 0)
            // Shown to the payer as its own line, so they see the price and the processing fee before paying.
            options.LineItems.Add(new SessionLineItemOptions
            {
                Quantity = 1,
                PriceData = new SessionLineItemPriceDataOptions
                {
                    Currency = r.Currency.ToLowerInvariant(),
                    UnitAmount = StripeAmounts.ToMinor(r.Fee, r.Currency),
                    ProductData = new SessionLineItemPriceDataProductDataOptions { Name = "Card processing fee" },
                },
            });

        var session = await CallAsync("create checkout session",
            () => new SessionService(Client).CreateAsync(options, new RequestOptions { IdempotencyKey = "row-checkout-" + sessionToken }));
        return session.Url;
    }

    /// <summary>
    /// Runs one Stripe call and turns its failures into a message a payer can read. Details (type, code, request id)
    /// go to the log only, per https://docs.stripe.com/api/errors.
    /// </summary>
    public async Task<T> CallAsync<T>(string what, Func<Task<T>> call)
    {
        try { return await call(); }
        catch (StripeException e)
        {
            _logger.LogError("Stripe {What} failed: HTTP {Status} type={Type} code={Code} param={Param} request={RequestId}",
                what, (int)e.HttpStatusCode, e.StripeError?.Type, e.StripeError?.Code, e.StripeError?.Param, e.StripeResponse?.RequestId);
            throw new InvalidOperationException(StripeErrors.UserMessage(e), e);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
        {
            // Connection failure: the outcome is unknown. The webhook settles it if the call did go through.
            _logger.LogError(e, "Stripe {What}: no response from Stripe.", what);
            throw new InvalidOperationException(FriendlyError, e);
        }
    }

    // Who is owed the money, per flow. Flows not listed (wallet, website, subscription) are ROW's own sales.
    internal static readonly Dictionary<string, string> PayeeSql = new()
    {
        // A club pays district dues to its district.
        [PaymentSettlementService.FlowClubDues] =
            "SELECT 'district' AS OwnerType, c.fk_district_id AS OwnerId FROM club_dues_payments p JOIN club_master c ON c.pk_club_id = p.fk_club_id WHERE p.pk_club_dues_payment_id = @Id",
        // A member pays the club (district when the dues row names no club).
        [PaymentSettlementService.FlowMembershipDues] =
            "SELECT IF(md.fk_club_id > 0, 'club', 'district') AS OwnerType, IF(md.fk_club_id > 0, md.fk_club_id, md.fk_district_id) AS OwnerId FROM membership_dues_payments p JOIN membership_dues md ON md.pk_membership_dues_id = p.fk_membership_dues_id WHERE p.pk_id = @Id",
        [PaymentSettlementService.FlowEventLink] =
            "SELECT IF(l.fk_club_id > 0, 'club', 'district') AS OwnerType, IF(l.fk_club_id > 0, l.fk_club_id, l.fk_district_master_id) AS OwnerId FROM event_payment_members m JOIN event_payment_links l ON l.pk_id = m.fk_payment_link_id WHERE m.pk_id = @Id",
        // Campaigns for the whole instance (scope 'instance') are ROW's: no row comes back.
        [PaymentSettlementService.FlowDonation] =
            "SELECT dc.scope_type AS OwnerType, dc.scope_id AS OwnerId FROM donations d JOIN donation_campaigns dc ON dc.pk_campaign_id = d.fk_campaign_id WHERE d.pk_donation_id = @Id AND dc.scope_type IN ('district','club')",
    };

    public async Task<Payee?> ResolvePayeeAsync(string flow, long flowRef)
    {
        if (!PayeeSql.TryGetValue(flow, out var sql)) return null;
        await using var conn = RowDb.Connect(_conn);
        var payee = await conn.QueryFirstOrDefaultAsync<Payee>(sql, new { Id = flowRef });
        return payee is { OwnerId: > 0 } ? payee
            : throw new InvalidOperationException("Could not tell which district or club this payment is for.");
    }

    private async Task<string?> ConnectedAccountIdAsync(Payee payee)
    {
        await using var conn = RowDb.Connect(_conn);
        return await conn.ExecuteScalarAsync<string?>(@"
            SELECT gateway_account_id FROM payment_accounts
            WHERE owner_type = @OwnerType AND owner_id = @OwnerId AND gateway = 'stripe' AND is_active = 1
              AND verified_at IS NOT NULL AND gateway_account_id IS NOT NULL", payee);
    }

    // ── Stripe Connect: a district or club onboards its own Express account ─────────────────
    /// <summary>
    /// Accounts v2 (POST /v2/core/accounts): Stripe refuses v1 account creation for new Connect platforms. The account
    /// is still read, linked and paid with v1 calls, which accept v2 accounts. Express dashboard, Stripe collects the
    /// owner's details on its own page; ROW pays Stripe's fees and is liable for losses the owner's balance cannot cover
    /// (the only choice Stripe allows with the Express dashboard). Merchant = can be seller of record (on_behalf_of),
    /// recipient = can receive the transfer of a destination charge. Stripe needs the country before the merchant part.
    /// </summary>
    public Task<Stripe.V2.Core.Account> CreateConnectedAccountAsync(string ownerType, int ownerId, string country,
        string contactEmail, string idempotencyKey) =>
        CallAsync("create connected account", () => Client.V2.Core.Accounts.CreateAsync(new Stripe.V2.Core.AccountCreateOptions
        {
            ContactEmail = contactEmail,
            Dashboard = "express",
            Identity = new Stripe.V2.Core.AccountCreateIdentityOptions { Country = country.ToLowerInvariant() },
            Configuration = new Stripe.V2.Core.AccountCreateConfigurationOptions
            {
                Merchant = new Stripe.V2.Core.AccountCreateConfigurationMerchantOptions
                {
                    Capabilities = new Stripe.V2.Core.AccountCreateConfigurationMerchantCapabilitiesOptions
                    {
                        CardPayments = new Stripe.V2.Core.AccountCreateConfigurationMerchantCapabilitiesCardPaymentsOptions { Requested = true },
                    },
                },
                Recipient = new Stripe.V2.Core.AccountCreateConfigurationRecipientOptions
                {
                    Capabilities = new Stripe.V2.Core.AccountCreateConfigurationRecipientCapabilitiesOptions
                    {
                        StripeBalance = new Stripe.V2.Core.AccountCreateConfigurationRecipientCapabilitiesStripeBalanceOptions
                        {
                            StripeTransfers = new Stripe.V2.Core.AccountCreateConfigurationRecipientCapabilitiesStripeBalanceStripeTransfersOptions { Requested = true },
                        },
                    },
                },
            },
            Defaults = new Stripe.V2.Core.AccountCreateDefaultsOptions
            {
                Responsibilities = new Stripe.V2.Core.AccountCreateDefaultsResponsibilitiesOptions
                {
                    FeesCollector = "application",
                    LossesCollector = "application",
                },
            },
            Metadata = new Dictionary<string, string> { ["row_owner_type"] = ownerType, ["row_owner_id"] = ownerId.ToString() },
        }, new RequestOptions { IdempotencyKey = idempotencyKey }));

    public Task<Account> GetConnectedAccountAsync(string accountId) =>
        CallAsync("read connected account", () => new AccountService(Client).GetAsync(accountId));

    /// <summary>One-time Stripe-hosted onboarding page (expires in minutes; ask for a new one each time).</summary>
    public async Task<string> OnboardingUrlAsync(string accountId, string returnUrl)
    {
        var link = await CallAsync("create onboarding link", () => new AccountLinkService(Client).CreateAsync(new AccountLinkCreateOptions
        {
            Account = accountId, Type = "account_onboarding", ReturnUrl = returnUrl, RefreshUrl = returnUrl,
        }));
        return link.Url;
    }

    private static string Truncate(string s, int max) => s.Length <= max ? s : s[..max];
}

/// <summary>Amounts in Stripe's smallest currency unit (https://docs.stripe.com/currencies).</summary>
public static class StripeAmounts
{
    private static readonly HashSet<string> ZeroDecimal = new(StringComparer.OrdinalIgnoreCase)
    {
        "BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "VND", "VUV", "XAF", "XOF", "XPF",
    };
    // Zero-decimal, but Stripe still expects two decimal places (whole amounts only), e.g. 5 ISK = 500.
    private static readonly HashSet<string> ZeroDecimalSentAsTwo = new(StringComparer.OrdinalIgnoreCase) { "ISK", "UGX" };
    // Three-decimal; the last digit must be 0.
    private static readonly HashSet<string> ThreeDecimal = new(StringComparer.OrdinalIgnoreCase) { "BHD", "JOD", "KWD", "OMR", "TND" };

    public static bool ZeroDecimalCurrency(string currency) => ZeroDecimal.Contains(currency) || ZeroDecimalSentAsTwo.Contains(currency);

    public static long ToMinor(decimal amount, string currency)
    {
        if (amount <= 0) throw new InvalidOperationException("The amount to pay must be more than zero.");
        if (ZeroDecimal.Contains(currency)) return (long)Math.Round(amount, 0, MidpointRounding.AwayFromZero);
        if (ZeroDecimalSentAsTwo.Contains(currency)) return (long)Math.Round(amount, 0, MidpointRounding.AwayFromZero) * 100;
        if (ThreeDecimal.Contains(currency)) return (long)Math.Round(amount * 100m, 0, MidpointRounding.AwayFromZero) * 10;
        return (long)Math.Round(amount * 100m, 0, MidpointRounding.AwayFromZero);
    }

    public static decimal FromMinor(long minor, string currency) =>
        ZeroDecimal.Contains(currency) ? minor : ThreeDecimal.Contains(currency) ? minor / 1000m : minor / 100m;
}

/// <summary>What a payer or admin sees for a Stripe error; never Stripe's raw text for server-side faults.</summary>
public static class StripeErrors
{
    public static string UserMessage(StripeException e)
    {
        var status = (int)e.HttpStatusCode;
        return e.StripeError?.Type switch
        {
            // Card errors are meant for the payer (Stripe's message is written for them).
            "card_error" => string.IsNullOrWhiteSpace(e.StripeError.Message) ? "The card was declined." : e.StripeError.Message,
            _ when status == 429 => "The payment provider is busy. Please try again in a minute.",
            _ when status is 401 or 403 => "Online payments are not set up correctly. Please tell the site administrator.",
            "invalid_request_error" when e.StripeError.Code == "amount_too_small" => "The amount is below the payment provider's minimum.",
            _ => StripePaymentGateway.FriendlyError,
        };
    }
}
