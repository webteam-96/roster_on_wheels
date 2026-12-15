using Dapper;
using MySqlConnector;
using RotaryApi.DTOs;
using RotaryApi.Services.Payments;

namespace RotaryApi.Services;

// Wallet top-up: club and district admins buy email credits. The server sets the price; a payment credits the wallet
// exactly once (CreditOnceAsync's claim).
public class WalletService : IWalletService
{
    private readonly string _conn;
    private readonly ICreditManagementService _credit;
    private readonly PaymentCheckoutService _checkout;
    private readonly IConfiguration _config;
    private readonly ILogger<WalletService> _logger;

    public WalletService(IConfiguration config, ICreditManagementService credit, PaymentCheckoutService checkout,
        ILogger<WalletService> logger)
    {
        _checkout = checkout;
        _config = config;
        _conn = config.GetConnectionString("DefaultConnection")!;
        _credit = credit;
        _logger = logger;
    }

    private MySqlConnection NewConn() => RowDb.Connect(_conn);

    // ── pricing ────────────────────────────────────────────────────────────
    /// <summary>
    /// Price of one email credit = ROW's charge + the email provider's cost (Wallet:Email:PlatformCharge and
    /// Wallet:Email:ProviderCost, in the instance currency per email, e.g. 0.002). Neither set = the older single
    /// rate (Razorpay:Pricing:EmailRatePaise, in cents). The card processing fee is added at checkout.
    /// </summary>
    private (decimal Rate, decimal Platform, decimal Provider, decimal MinAmount) PricingFor(string creditType)
    {
        var w = _config.GetSection("Wallet:Email");
        var platform = w.GetValue("PlatformCharge", 0m);
        var provider = w.GetValue("ProviderCost", 0m);
        var old = _config.GetSection("Razorpay:Pricing");
        var min = w.GetValue<decimal?>("MinAmount") ?? old.GetValue("EmailMinAmount", 500m);
        if (platform > 0 || provider > 0) return (platform + provider, platform, provider, min);
        var rate = old.GetValue("EmailRatePaise", 30) / 100m;
        return (rate, rate, 0m, min);
    }
    private int GstPercent() => _config.GetValue("Payments:TaxPercent", 0);

    private record Priced(bool Ok, string? Error, int Credits, decimal Min, long BasePaise,
        decimal BaseAmount, decimal Gst, decimal Total, long TotalPaise, int RatePaise,
        decimal Rate = 0, decimal Platform = 0, decimal Provider = 0);

    public static bool TooLargeToStore(decimal baseAmount, decimal rate) =>
        baseAmount > ValueRules.MaxMoney || baseAmount / rate > int.MaxValue;

    private Priced Compute(string creditType, decimal baseAmount)
    {
        // Email credits are the only top-up.
        if (creditType != "Email")
            return new Priced(false, "Invalid credit type.", 0, 0, 0, baseAmount, 0, 0, 0, 0);
        var (rate, platform, provider, min) = PricingFor(creditType);
        int ratePaise = (int)Math.Round(rate * 100m, MidpointRounding.AwayFromZero); // stored for the record only
        if (baseAmount < min)
            return new Priced(false, $"Minimum top-up for {creditType} is {Brand.Money(min)}.", 0, min, 0, baseAmount, 0, 0, 0, ratePaise, rate, platform, provider);
        if (rate <= 0) return new Priced(false, "Email credit pricing is not set.", 0, min, 0, baseAmount, 0, 0, 0, 0);
        // DEEP-MNY-WAL-21: a huge amount overflowed the credit count (500). No top-up maximum, as RIZones: only
        // what the columns hold (DECIMAL(12,2) amounts, INT credit count).
        if (TooLargeToStore(baseAmount, rate))
            return new Priced(false, "This amount is too large.", 0, min, 0, baseAmount, 0, 0, 0, ratePaise, rate, platform, provider);

        long basePaise = (long)Math.Round(baseAmount * 100m, MidpointRounding.AwayFromZero);
        int credits = (int)Math.Floor(baseAmount / rate);                 // floor; tax excluded
        decimal gst = Math.Round(baseAmount * GstPercent() / 100m, 2, MidpointRounding.AwayFromZero);
        decimal total = baseAmount + gst;
        long totalPaise = (long)Math.Round(total * 100m, MidpointRounding.AwayFromZero);
        return new Priced(true, null, credits, min, basePaise, baseAmount, gst, total, totalPaise, ratePaise, rate, platform, provider);
    }

    public WalletQuoteResponseDto Quote(string creditType, decimal baseAmount)
    {
        var c = Compute(creditType, baseAmount);
        var fee = c.Ok ? _checkout.FeeFor(c.Total, Brand.DefaultCurrency) : 0m;
        return new WalletQuoteResponseDto
        {
            CreditType = creditType, CreditCount = c.Credits, BaseAmount = c.BaseAmount,
            GstAmount = c.Gst, TotalAmount = c.Total, MinAmount = c.Min, Error = c.Error,
            PricePerCredit = c.Rate, PlatformChargePerCredit = c.Platform, ProviderCostPerCredit = c.Provider,
            ProcessingFee = fee, PayableTotal = c.Total + fee, Currency = Brand.DefaultCurrency,
        };
    }

    // ── create order ───────────────────────────────────────────────────────
    public async Task<CreateTopupOrderResponseDto> CreateTopupOrderAsync(CreateTopupOrderDto dto, int userId)
    {
        if (!_checkout.Enabled) throw new InvalidOperationException(PaymentCheckoutService.NoGatewayMessage);
        var scope = (dto.Scope ?? "").ToLowerInvariant();
        if (scope != "club" && scope != "district")
            throw new InvalidOperationException("Invalid scope.");

        var c = Compute(dto.CreditType, dto.Amount);
        if (!c.Ok) throw new InvalidOperationException(c.Error);

        await using var conn = NewConn();
        await conn.OpenAsync();

        int fkClubId, fkDistrictId;
        if (scope == "club")
        {
            if (dto.ClubId <= 0) throw new InvalidOperationException("ClubId required.");
            fkClubId = dto.ClubId;
            fkDistrictId = await conn.ExecuteScalarAsync<int>(
                "SELECT fk_district_id FROM club_master WHERE pk_club_id = @Id", new { Id = dto.ClubId });
            if (fkDistrictId <= 0) throw new InvalidOperationException("Club has no district.");
        }
        else
        {
            if (dto.DistrictId <= 0) throw new InvalidOperationException("DistrictId required.");
            fkClubId = 0;
            fkDistrictId = dto.DistrictId;
        }

        var topupOrderId = await conn.ExecuteScalarAsync<long>(@"
            INSERT INTO wallet_topup_orders
                (fk_district_id, fk_club_id, ScopeType, CreditType, BaseAmount, GstAmount, TotalAmount,
                 CreditCount, RatePaise, Currency, PaymentStatus, IsCredited, created_by, created_date, isdeleted)
            VALUES (@District, @Club, @Scope, @Type, @Base, @Gst, @Total, @Credits, @Rate, @Currency, 'CREATED', 0, @User, NOW(), 0);
            SELECT LAST_INSERT_ID();",
            new { District = fkDistrictId, Club = fkClubId, Scope = scope, Type = dto.CreditType,
                  Base = c.BaseAmount, Gst = c.Gst, Total = c.Total, Credits = c.Credits, Rate = c.RatePaise, User = userId,
                  Currency = Brand.DefaultCurrency });

        string entityName = scope == "club"
            ? (await conn.ExecuteScalarAsync<string?>("SELECT ClubName FROM club_master WHERE pk_club_id = @Id", new { Id = fkClubId }) ?? $"Club {fkClubId}")
            : ("District " + (await conn.ExecuteScalarAsync<string?>("SELECT DistrictNumber FROM district_master WHERE pk_district_id = @Id", new { Id = fkDistrictId }) ?? fkDistrictId.ToString()));
        var merchantOrderId = $"WTP{topupOrderId}";
        var back = _checkout.LocalUrl(dto.ReturnPath);
        var session = await _checkout.CreateAsync(new CheckoutRequest(PaymentSettlementService.FlowWallet, topupOrderId, merchantOrderId,
            c.Total, Brand.DefaultCurrency, $"{c.Credits} {dto.CreditType} credits: {entityName}", back, back));
        await conn.ExecuteAsync(
            "UPDATE wallet_topup_orders SET RazorpayOrderId = @Rid, PaymentStatus = 'ACTIVE', modified_date = NOW() WHERE pk_id = @Id",
            new { Rid = merchantOrderId, Id = topupOrderId });
        return new CreateTopupOrderResponseDto
        {
            TopupOrderId = topupOrderId, RazorpayOrderId = merchantOrderId, AmountPaise = c.TotalPaise,
            Currency = Brand.DefaultCurrency, CreditCount = c.Credits, BaseAmount = c.BaseAmount,
            GstAmount = c.Gst, TotalAmount = c.Total, Checkout = session
        };
    }

    // ── verify (client callback) ─────────────────────────────────────────────
    public async Task<VerifyTopupResponseDto> VerifyAndCreditAsync(VerifyTopupDto dto, int userId)
    {
        await using var conn = NewConn();
        await conn.OpenAsync();

        var order = await conn.QueryFirstOrDefaultAsync<dynamic>(@"
            SELECT pk_id, fk_district_id, fk_club_id, CreditType, CreditCount, RazorpayOrderId, IsCredited
            FROM wallet_topup_orders WHERE pk_id = @Id AND isdeleted = 0",
            new { Id = dto.TopupOrderId });
        if (order == null) return new VerifyTopupResponseDto { IsSuccess = false, Message = "Order not found." };
        if ((string?)order.RazorpayOrderId != dto.RazorpayOrderId)
            return new VerifyTopupResponseDto { IsSuccess = false, Message = "Order mismatch." };

        int fkClub = (int)order.fk_club_id;
        int fkDistrict = (int)order.fk_district_id;
        int creditCount = (int)order.CreditCount;
        bool alreadyCredited = Convert.ToBoolean(order.IsCredited);

        if (!alreadyCredited)
        {
            // A hosted gateway settles on the server; verify only reports the result.
            return new VerifyTopupResponseDto { IsSuccess = false, Message = "Payment not completed." };
        }

        var balance = fkClub > 0
            ? await _credit.GetClubCreditBalanceAsync(fkClub)
            : await _credit.GetDistrictCreditBalanceAsync(fkDistrict);
        return new VerifyTopupResponseDto
        {
            IsSuccess = true, PaymentStatus = "PAID", CreditCount = creditCount,
            NewBalance = balance, Message = alreadyCredited ? "Already credited." : null
        };
    }

    // Gateway confirmed the money (Services/Payments). CreditOnceAsync's atomic claim makes a repeat a no-op.
    public async Task SettleOnlineAsync(long topupOrderId, string gatewayPaymentId)
    {
        await using var conn = NewConn();
        await conn.OpenAsync();
        await CreditOnceAsync(conn, topupOrderId, gatewayPaymentId, "", "checkout", 0);
    }

    // ── the exactly-once credit writer ───────────────────────────────────────
    // The claim and the credits are one transaction: if adding the credits fails, the order stays unpaid and the gateway's
    // next confirmation delivers it.
    private Task CreditOnceAsync(MySqlConnection conn, long topupOrderId, string paymentId, string signature, string source, int userId) =>
        RowDb.AtomicallyAsync(conn, () => CreditOnceInTransactionAsync(conn, topupOrderId, paymentId, signature, source, userId));

    private async Task<bool> CreditOnceInTransactionAsync(MySqlConnection conn, long topupOrderId, string paymentId, string signature, string source, int userId)
    {
        // Atomic claim: only the caller that flips IsCredited 0→1 actually adds credits.
        var claimed = await conn.ExecuteAsync(@"
            UPDATE wallet_topup_orders
            SET IsCredited = 1, PaymentStatus = 'PAID',
                RazorpayPaymentId = COALESCE(NULLIF(@Pid,''), RazorpayPaymentId),
                RazorpaySignature = COALESCE(NULLIF(@Sig,''), RazorpaySignature),
                CreditedDate = NOW(), modified_date = NOW()
            WHERE pk_id = @Id AND IsCredited = 0",
            new { Pid = paymentId, Sig = signature, Id = topupOrderId });
        if (claimed == 0) return false; // someone else already credited (verify/webhook race)

        var o = await conn.QueryFirstOrDefaultAsync<dynamic>(@"
            SELECT fk_district_id, fk_club_id, CreditType, CreditCount, RazorpayPaymentId, created_by
            FROM wallet_topup_orders WHERE pk_id = @Id", new { Id = topupOrderId });
        if (o == null) return false;

        int fkClub = (int)o.fk_club_id, fkDistrict = (int)o.fk_district_id, credits = (int)o.CreditCount;
        string type = (string)o.CreditType;
        int by = userId > 0 ? userId : (int)o.created_by;
        var txn = (string?)o.RazorpayPaymentId ?? paymentId;

        var credit = await AddPurchasedCreditsAsync(conn, fkClub, fkDistrict, type, credits, txn, by);
        await conn.ExecuteAsync("UPDATE wallet_topup_orders SET fk_credit_id = @Cid, FromDate = @From, ToDate = @To WHERE pk_id = @Id",
            new { Cid = credit.Id, From = credit.FromDate, To = credit.ToDate, Id = topupOrderId });
        _logger.LogInformation("Wallet topup {Id} credited {Credits} {Type} (club={Club} district={District}) via {Source}",
            topupOrderId, credits, type, fkClub, fkDistrict, source);
        return true;
    }

    // Scoped on BOTH fk_club_id AND fk_district_id (unlike CreditManagementService.AddCreditAsync,
    // whose dedup is club-only and would merge district pools). Extends an active pack or inserts new.
    private async Task<(int Id, DateTime FromDate, DateTime ToDate)> AddPurchasedCreditsAsync(MySqlConnection conn, int fkClubId, int fkDistrictId,
        string creditType, int credits, string? transactionId, int userId)
    {
        int months = _config.GetValue("Razorpay:CreditValidityMonths", 12);
        var newToDate = DateTime.UtcNow.AddMonths(months);

        var currentBalance = await conn.ExecuteScalarAsync<int?>(@"
            SELECT SUM(CreditCount - UsedCount) FROM club_credits
            WHERE fk_club_id = @Club AND fk_district_id = @District AND CreditType = @Type
              AND IsActive = 1 AND isdeleted = 0 AND NOW() <= ToDate",
            new { Club = fkClubId, District = fkDistrictId, Type = creditType }) ?? 0;

        var existing = await conn.QueryFirstOrDefaultAsync<dynamic>(@"
            SELECT pk_credit_id AS Id, FromDate, ToDate FROM club_credits
            WHERE fk_club_id = @Club AND fk_district_id = @District AND CreditType = @Type
              AND IsActive = 1 AND isdeleted = 0 AND NOW() <= ToDate
            ORDER BY ToDate DESC LIMIT 1",
            new { Club = fkClubId, District = fkDistrictId, Type = creditType });

        if (existing != null)
        {
            var toDate = (DateTime)existing.ToDate > newToDate ? (DateTime)existing.ToDate : newToDate;
            await conn.ExecuteAsync(@"
                UPDATE club_credits
                SET CreditCount = CreditCount + @Add, ToDate = @ToDate, PreviousCount = @Prev,
                    TransactionId = @Txn, PaymentDate = NOW(), modified_by = @User, modified_date = NOW()
                WHERE pk_credit_id = @Id",
                new { Add = credits, ToDate = toDate, Prev = currentBalance, Txn = transactionId, User = userId, Id = (int)existing.Id });
            return ((int)existing.Id, (DateTime)existing.FromDate, toDate);
        }

        var newId = await conn.ExecuteScalarAsync<int>(@"
            INSERT INTO club_credits (fk_district_id, fk_club_id, CreditType, CreditCount, UsedCount,
                  PreviousCount, FromDate, ToDate, TransactionId, PaymentDate, IsActive, created_by, created_date, isdeleted)
            VALUES (@District, @Club, @Type, @Credits, 0, @Prev, NOW(), @ToDate, @Txn, NOW(), 1, @User, NOW(), 0);
            SELECT LAST_INSERT_ID();",
            new { District = fkDistrictId, Club = fkClubId, Type = creditType, Credits = credits,
                  Prev = currentBalance, ToDate = newToDate, Txn = transactionId, User = userId });
        return (newId, DateTime.UtcNow, newToDate);
    }

    public async Task<(string Scope, int ClubId, int DistrictId)?> GetOrderScopeAsync(long topupOrderId)
    {
        await using var conn = NewConn();
        await conn.OpenAsync();
        var o = await conn.QueryFirstOrDefaultAsync<dynamic>(
            "SELECT ScopeType, fk_club_id, fk_district_id FROM wallet_topup_orders WHERE pk_id = @Id AND isdeleted = 0",
            new { Id = topupOrderId });
        if (o == null) return null;
        return ((string)o.ScopeType, (int)o.fk_club_id, (int)o.fk_district_id);
    }
}
