using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MySqlConnector;
using RotaryApi.Services;
using RotaryApi.Services.Payments;

namespace RotaryApi.Controllers;

/// <summary>
/// A district's or club's connected payment account (admin PaymentAccountsPanel). Only the gateway switched on with
/// Payments:Provider can be connected. Stripe uses Connect: ROW creates an Express account and sends the owner to
/// Stripe's own onboarding page, so no club or district key is ever stored here (only the acct_ id).
/// </summary>
[ApiController]
[Authorize]
[Route("api/payments")]
public class PaymentAccountsController : ControllerBase
{
    private readonly string _conn;
    private readonly PaymentCheckoutService _checkout;
    private readonly StripePaymentGateway? _stripe;

    public PaymentAccountsController(IConfiguration config, PaymentCheckoutService checkout, IEnumerable<IPaymentGateway> gateways)
    {
        _conn = config.GetConnectionString("DefaultConnection")!;
        _checkout = checkout;
        _stripe = gateways.OfType<StripePaymentGateway>().FirstOrDefault();
    }

    public sealed record ConnectRequest(string? OwnerType, int OwnerId, string? Gateway, string? DisplayName, string? Currency);
    public sealed record ActiveRequest(bool IsActive);

    private sealed record AccountRow(int Id, string OwnerType, int OwnerId, string Gateway, string? GatewayAccountId,
        string DisplayName, string Currency, bool IsActive, DateTime? VerifiedAt);

    private const string Select = @"
        SELECT pk_id AS Id, owner_type AS OwnerType, owner_id AS OwnerId, gateway AS Gateway,
               gateway_account_id AS GatewayAccountId, display_name AS DisplayName,
               currency AS Currency, is_active AS IsActive, verified_at AS VerifiedAt
        FROM payment_accounts";

    private static object View(AccountRow a, string? onboardingUrl = null) => new
    {
        a.Id, a.OwnerType, a.OwnerId, a.Gateway, a.DisplayName, a.Currency, a.IsActive, a.VerifiedAt,
        SecretLast4 = (string?)null,
        WebhookUrl = "",
        // Stripe only: where to send the owner to finish (or update) onboarding. Single use, expires in minutes.
        OnboardingUrl = onboardingUrl,
    };

    private int MemberId => int.TryParse(User.FindFirst("memberId")?.Value, out var id) ? id : 0;

    private async Task<bool> CanManageAsync(MySqlConnection conn, string? ownerType, int ownerId)
    {
        if (ownerId <= 0 || MemberId <= 0) return false;
        if (await ClubAdminAccessHelper.IsSuperAdminAsync(conn, MemberId)) return true;
        if (ownerType == "club")
        {
            try { await ClubAdminAccessHelper.EnsureClubAdminAsync(conn, MemberId, ownerId); return true; }
            catch (UnauthorizedAccessException) { return false; }
        }
        if (ownerType != "district") return false;
        return await conn.ExecuteScalarAsync<int>(@"
            SELECT COUNT(*) FROM member_roles
            WHERE fk_member_master_profile_id = @MemberId AND fk_role_id = 2 AND fk_district_id = @District
              AND (fk_club_id IS NULL OR fk_club_id = 0) AND IsActive = 1 AND isdeleted = 0",
            new { MemberId, District = ownerId }) > 0;
    }

    public sealed record CollectionRequest(string? OwnerType, int OwnerId, bool CollectOnline);

    /// <summary>Online / Offline switch for a district's or club's collections (PaymentCheckoutService.CollectsOnlineAsync).</summary>
    [HttpGet("collection")]
    public async Task<ActionResult> GetCollection([FromQuery] string? ownerType, [FromQuery] int ownerId)
    {
        await using var conn = RowDb.Connect(_conn);
        if (!await CanManageAsync(conn, ownerType, ownerId)) return Forbid();
        var online = await conn.ExecuteScalarAsync<bool?>(
            "SELECT collect_online FROM payment_collection_settings WHERE owner_type = @ownerType AND owner_id = @ownerId",
            new { ownerType, ownerId });
        // A club also stops when its district takes payments offline; the page says so.
        var districtOffline = ownerType == "club" && await conn.ExecuteScalarAsync<bool>(@"
            SELECT EXISTS (SELECT 1 FROM payment_collection_settings s JOIN club_master c ON c.fk_district_id = s.owner_id
                           WHERE s.owner_type = 'district' AND s.collect_online = 0 AND c.pk_club_id = @ownerId)",
            new { ownerId });
        return Ok(new { CollectOnline = online ?? true, DistrictOffline = districtOffline });
    }

    [HttpPut("collection")]
    public async Task<ActionResult> SetCollection([FromBody] CollectionRequest req)
    {
        if (req.OwnerType is not ("district" or "club")) return BadRequest(new { message = "Owner type must be district or club." });
        await using var conn = RowDb.Connect(_conn);
        if (!await CanManageAsync(conn, req.OwnerType, req.OwnerId)) return Forbid();
        await conn.ExecuteAsync(@"
            INSERT INTO payment_collection_settings (owner_type, owner_id, collect_online, modified_by, modified_date)
            VALUES (@OwnerType, @OwnerId, @CollectOnline, @MemberId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE collect_online = VALUES(collect_online), modified_by = VALUES(modified_by),
                                    modified_date = VALUES(modified_date)",
            new { req.OwnerType, req.OwnerId, req.CollectOnline, MemberId });
        return Ok(new { req.CollectOnline });
    }

    [HttpGet("accounts")]
    public async Task<ActionResult> List([FromQuery] string? ownerType, [FromQuery] int ownerId)
    {
        await using var conn = RowDb.Connect(_conn);
        if (!await CanManageAsync(conn, ownerType, ownerId)) return Forbid();
        var rows = await conn.QueryAsync<AccountRow>(Select + " WHERE owner_type = @ownerType AND owner_id = @ownerId ORDER BY pk_id DESC",
            new { ownerType, ownerId });
        return Ok(rows.Select(r => View(r)));
    }

    [HttpGet("coverage")]
    public async Task<ActionResult> Coverage([FromQuery] string? ownerType, [FromQuery] int ownerId)
    {
        await using var conn = RowDb.Connect(_conn);
        if (!await CanManageAsync(conn, ownerType, ownerId)) return Forbid();
        return Ok(new
        {
            CountryIso = (string?)null,
            CountryName = (string?)null,
            Gateways = _checkout.GatewayCode == null ? Array.Empty<string>() : new[] { _checkout.GatewayCode },
        });
    }

    [HttpPost("accounts")]
    public async Task<ActionResult> Connect([FromBody] ConnectRequest req)
    {
        var name = req.DisplayName?.Trim();
        var currency = req.Currency?.Trim().ToUpperInvariant();
        if (string.IsNullOrEmpty(name) || name.Length > 100) return BadRequest(new { message = "Enter a display name." });
        if (currency == null || !Brand.Currencies.Contains(currency)) return BadRequest(new { message = "Choose a currency." });
        if (req.Gateway == null || req.Gateway != _checkout.GatewayCode)
            return BadRequest(new { message = "This payment gateway is not available yet." });

        await using var conn = RowDb.Connect(_conn);
        if (!await CanManageAsync(conn, req.OwnerType, req.OwnerId)) return Forbid();
        if (req.Gateway == StripePaymentGateway.GatewayCode) return await ConnectStripeAsync(conn, req, name, currency);
        await conn.ExecuteAsync(@"
            INSERT INTO payment_accounts (owner_type, owner_id, gateway, display_name, currency, is_active, created_by, created_date)
            VALUES (@OwnerType, @OwnerId, @Gateway, @Name, @Currency, 1, @MemberId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), currency = VALUES(currency), is_active = 1",
            new { req.OwnerType, req.OwnerId, req.Gateway, Name = name, Currency = currency, MemberId });
        return Ok(View(await conn.QuerySingleAsync<AccountRow>(
            Select + " WHERE owner_type = @OwnerType AND owner_id = @OwnerId AND gateway = @Gateway",
            new { req.OwnerType, req.OwnerId, req.Gateway })));
    }

    private async Task<ActionResult> ConnectStripeAsync(MySqlConnection conn, ConnectRequest req, string name, string currency)
    {
        if (_stripe is not { Configured: true }) return BadRequest(new { message = "Stripe is not set up on this server yet." });
        var existing = await conn.QueryFirstOrDefaultAsync<AccountRow>(
            Select + " WHERE owner_type = @OwnerType AND owner_id = @OwnerId AND gateway = 'stripe'", new { req.OwnerType, req.OwnerId });
        var accountId = existing?.GatewayAccountId;
        if (accountId == null)
        {
            var country = StripeCountry(await conn.ExecuteScalarAsync<string?>(req.OwnerType == "club"
                ? "SELECT Country FROM club_master WHERE pk_club_id = @OwnerId"
                : "SELECT Country FROM district_master WHERE pk_district_id = @OwnerId", new { req.OwnerId }),
                await conn.QueryAsync<(string Name, string Code)>("SELECT CountryName, CountryCode FROM country_master"));
            if (country == null)
                return BadRequest(new { message = $"Set the {req.OwnerType}'s country first: Stripe needs it to open the account." });
            var email = await conn.ExecuteScalarAsync<string?>(
                "SELECT EmailId FROM member_master_profile WHERE pk_member_master_profile_id = @MemberId", new { MemberId });
            if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
                return BadRequest(new { message = "Add an email address to your profile first: Stripe sends the account's notices there." });
            // Same key for a double click, so Stripe makes one account, not two.
            var created = await _stripe.CreateConnectedAccountAsync(req.OwnerType!, req.OwnerId, country, email.Trim(),
                $"row-connect-{req.OwnerType}-{req.OwnerId}-{DateTime.UtcNow:yyyyMMddHH}");
            accountId = created.Id;
        }
        await conn.ExecuteAsync(@"
            INSERT INTO payment_accounts (owner_type, owner_id, gateway, gateway_account_id, display_name, currency, is_active, created_by, created_date)
            VALUES (@OwnerType, @OwnerId, 'stripe', @AccountId, @Name, @Currency, 1, @MemberId, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE gateway_account_id = VALUES(gateway_account_id), display_name = VALUES(display_name),
                currency = VALUES(currency), is_active = 1",
            new { req.OwnerType, req.OwnerId, AccountId = accountId, Name = name, Currency = currency, MemberId });
        var row = await conn.QuerySingleAsync<AccountRow>(
            Select + " WHERE owner_type = @OwnerType AND owner_id = @OwnerId AND gateway = 'stripe'", new { req.OwnerType, req.OwnerId });
        return Ok(View(row, await _stripe.OnboardingUrlAsync(accountId, ReturnUrl(row))));
    }

    /// <summary>ISO code for a club/district country name: country_master first, then the names Rotary's club data uses
    /// that country_master spells differently (UK nations, "Korea, Republic of", territories). Letters outside ASCII
    /// are ignored when comparing, because some stored names lost their accents to a bad encoding.</summary>
    public static string? StripeCountry(string? name, IEnumerable<(string Name, string Code)> countries)
    {
        var key = AsciiKey(name);
        if (key.Length == 0) return null;
        var code = countries.FirstOrDefault(c => AsciiKey(c.Name) == key).Code?.Trim()
            ?? RotaryCountryNames.GetValueOrDefault(key);
        return code is { Length: 2 } ? code.ToUpperInvariant() : null;
    }

    private static string AsciiKey(string? s) =>
        new string((s ?? "").Trim().Where(ch => ch < 128).ToArray()).ToLowerInvariant();

    private static readonly Dictionary<string, string> RotaryCountryNames = new Dictionary<string, string>
    {
        ["England"] = "GB", ["Scotland"] = "GB", ["Wales"] = "GB", ["Northern Ireland"] = "GB", ["Great Britain"] = "GB",
        ["Korea, Republic of"] = "KR", ["Korea, Democratic People's Republic of"] = "KP",
        ["China, People's Republic of"] = "CN", ["Hong Kong"] = "HK", ["Macao"] = "MO", ["Russian Federation"] = "RU",
        ["Tanzania, United Republic of"] = "TZ", ["Côte d'Ivoire"] = "CI", ["Congo"] = "CG",
        ["Congo, The Democratic Republic of the"] = "CD", ["Viet Nam"] = "VN", ["Lao People's Democratic Republic"] = "LA",
        ["Brunei Darussalam"] = "BN", ["Micronesia, Federated States of"] = "FM", ["Kosovo"] = "XK",
        ["Puerto Rico"] = "PR", ["United States Virgin Islands"] = "VI", ["Guam"] = "GU", ["American Samoa"] = "AS",
        ["Northern Mariana Islands"] = "MP", ["British Virgin Islands"] = "VG", ["Cayman Islands"] = "KY",
        ["Bermuda"] = "BM", ["Anguilla"] = "AI", ["Montserrat"] = "MS", ["Turks and Caicos Islands"] = "TC",
        ["Gibraltar"] = "GI", ["Isle of Man"] = "IM", ["Faroe Islands"] = "FO", ["Aruba"] = "AW", ["Curaçao"] = "CW",
        ["Sint Maarten"] = "SX", ["Bonaire"] = "BQ", ["Saint Martin"] = "MF", ["Saint Barthélemy"] = "BL",
        ["Guadeloupe"] = "GP", ["Martinique"] = "MQ", ["French Guiana"] = "GF", ["Réunion"] = "RE", ["Mayotte"] = "YT",
        ["Saint Pierre and Miquelon"] = "PM", ["French Polynesia"] = "PF", ["New Caledonia"] = "NC",
        ["Cook Islands"] = "CK", ["Norfolk Island"] = "NF",
    }.ToDictionary(kv => AsciiKey(kv.Key), kv => kv.Value);

    /// <summary>Where Stripe sends the owner back after onboarding: the same payment accounts page.</summary>
    private string ReturnUrl(AccountRow a) =>
        _checkout.LocalUrl(a.OwnerType == "club" ? "/club-admin-dashboard/payment-accounts" : "/district-admin-dashboard/payment-accounts")!;

    private async Task<AccountRow?> OwnedAsync(MySqlConnection conn, int id)
    {
        var account = await conn.QueryFirstOrDefaultAsync<AccountRow>(Select + " WHERE pk_id = @id", new { id });
        return account != null && await CanManageAsync(conn, account.OwnerType, account.OwnerId) ? account : null;
    }

    [HttpPost("accounts/{id:int}/verify")]
    public async Task<ActionResult> Verify(int id)
    {
        await using var conn = RowDb.Connect(_conn);
        var account = await OwnedAsync(conn, id);
        if (account == null) return NotFound();
        if (account.Gateway != _checkout.GatewayCode) return BadRequest(new { message = "This payment gateway is not available yet." });
        if (account.Gateway == StripePaymentGateway.GatewayCode)
        {
            if (_stripe is not { Configured: true } || account.GatewayAccountId == null)
                return BadRequest(new { message = "Stripe is not set up on this server yet." });
            // Verified = Stripe lets the account take card payments. Until then, hand back a fresh onboarding link.
            var stripeAccount = await _stripe.GetConnectedAccountAsync(account.GatewayAccountId);
            await conn.ExecuteAsync(
                "UPDATE payment_accounts SET verified_at = IF(@Ready, UTC_TIMESTAMP(), NULL) WHERE pk_id = @id",
                new { Ready = stripeAccount.ChargesEnabled, id });
            var row = await conn.QuerySingleAsync<AccountRow>(Select + " WHERE pk_id = @id", new { id });
            return Ok(View(row, stripeAccount.ChargesEnabled ? null : await _stripe.OnboardingUrlAsync(account.GatewayAccountId, ReturnUrl(row))));
        }
        await conn.ExecuteAsync("UPDATE payment_accounts SET verified_at = UTC_TIMESTAMP() WHERE pk_id = @id", new { id });
        return Ok(View(await conn.QuerySingleAsync<AccountRow>(Select + " WHERE pk_id = @id", new { id })));
    }

    [HttpPut("accounts/{id:int}/active")]
    public async Task<ActionResult> SetActive(int id, [FromBody] ActiveRequest req)
    {
        await using var conn = RowDb.Connect(_conn);
        if (await OwnedAsync(conn, id) == null) return NotFound();
        await conn.ExecuteAsync("UPDATE payment_accounts SET is_active = @Active WHERE pk_id = @id", new { Active = req.IsActive, id });
        return Ok(View(await conn.QuerySingleAsync<AccountRow>(Select + " WHERE pk_id = @id", new { id })));
    }
}
