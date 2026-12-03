using System.Net;
using System.Security.Cryptography;
using System.Text;
using RotaryApi.Services.Payments;
using Stripe;
using Stripe.Checkout;

namespace RotaryApi.Tests;

public class StripePaymentsTests
{
    [Theory]
    [InlineData(10.5, "USD", 1050)]
    [InlineData(0.01, "EUR", 1)]
    [InlineData(1999.995, "USD", 200000)] // rounds half away from zero
    [InlineData(1500, "JPY", 1500)]
    [InlineData(1500.4, "KRW", 1500)]
    [InlineData(5, "ISK", 500)]
    [InlineData(1.234, "KWD", 1230)]
    [InlineData(1.235, "KWD", 1240)]
    public void ToMinor_UsesStripeCurrencyUnits(double amount, string currency, long expected) =>
        Assert.Equal(expected, StripeAmounts.ToMinor((decimal)amount, currency));

    [Fact]
    public void ToMinor_RefusesZero() =>
        Assert.Throws<InvalidOperationException>(() => StripeAmounts.ToMinor(0m, "USD"));

    [Theory]
    // (price + fee) * (1 - 2.9%) - 0.30 must leave at least the price.
    [InlineData(100, "USD", 2.9, 0.30, 3.30)]
    [InlineData(10, "USD", 2.9, 0.30, 0.61)]
    [InlineData(1000, "JPY", 3.6, 0, 38)]
    [InlineData(100, "USD", 0, 0, 0)]
    public void GatewayFee_PayerCoversTheFee(double price, string currency, double percent, double fix, double expected)
    {
        var fee = GatewayFee.Compute((decimal)price, currency, (decimal)percent, (decimal)fix);
        Assert.Equal((decimal)expected, fee);
        var net = ((decimal)price + fee) * (1 - (decimal)percent / 100m) - (decimal)fix;
        Assert.True(net >= (decimal)price - 0.005m, $"net {net} below price {price}");
    }

    private static StripeException Error(HttpStatusCode status, string type, string? code = null, string? message = null) =>
        new(status, new StripeError { Type = type, Code = code, Message = message }, "raw");

    [Fact]
    public void UserMessage_CardErrorShowsStripesPayerText() =>
        Assert.Equal("Your card has insufficient funds.",
            StripeErrors.UserMessage(Error(HttpStatusCode.PaymentRequired, "card_error", "card_declined", "Your card has insufficient funds.")));

    [Fact]
    public void UserMessage_ServerFaultsNeverLeakStripeText()
    {
        Assert.Equal(StripePaymentGateway.FriendlyError,
            StripeErrors.UserMessage(Error(HttpStatusCode.BadRequest, "invalid_request_error", "parameter_unknown", "Received unknown parameter: secret_thing")));
        Assert.Equal(StripePaymentGateway.FriendlyError, StripeErrors.UserMessage(Error(HttpStatusCode.InternalServerError, "api_error")));
        Assert.Contains("administrator", StripeErrors.UserMessage(Error(HttpStatusCode.Unauthorized, "invalid_request_error")));
        Assert.Contains("busy", StripeErrors.UserMessage(Error((HttpStatusCode)429, "invalid_request_error", "rate_limit")));
        Assert.Contains("minimum", StripeErrors.UserMessage(Error(HttpStatusCode.BadRequest, "invalid_request_error", "amount_too_small")));
    }

    // Signs a payload the way Stripe does: v1 = HMAC-SHA256(secret, "{t}.{body}").
    private static string Sign(string body, string secret, long t)
    {
        using var h = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
        var sig = Convert.ToHexString(h.ComputeHash(Encoding.UTF8.GetBytes($"{t}.{body}"))).ToLowerInvariant();
        return $"t={t},v1={sig}";
    }

    private const string CompletedEvent = """
        {"id":"evt_test_1","object":"event","api_version":"2020-08-27","type":"checkout.session.completed","created":1,
         "data":{"object":{"id":"cs_test_1","object":"checkout.session","payment_status":"paid","payment_intent":"pi_test_1",
           "amount_total":1050,"currency":"usd","metadata":{"row_token":"abc","row_flow":"subscription","row_flow_ref":"7"}}}}
        """;

    [Fact]
    public void SignedEvent_ParsesToSessionWithOurMetadata()
    {
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var evt = EventUtility.ConstructEvent(CompletedEvent, Sign(CompletedEvent, "whsec_test", now), "whsec_test",
            throwOnApiVersionMismatch: false);
        var s = Assert.IsType<Session>(evt.Data.Object);
        Assert.Equal(EventTypes.CheckoutSessionCompleted, evt.Type);
        Assert.Equal("abc", s.Metadata["row_token"]);
        Assert.Equal("pi_test_1", s.PaymentIntentId);
        Assert.Equal(1050, s.AmountTotal);
    }

    [Fact]
    public void SignedEvent_WrongSecretOrStaleTimestampIsRefused()
    {
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        Assert.Throws<StripeException>(() => EventUtility.ConstructEvent(CompletedEvent,
            Sign(CompletedEvent, "whsec_other", now), "whsec_test", throwOnApiVersionMismatch: false));
        Assert.Throws<StripeException>(() => EventUtility.ConstructEvent(CompletedEvent,
            Sign(CompletedEvent, "whsec_test", now - 3600), "whsec_test", throwOnApiVersionMismatch: false));
        Assert.Throws<StripeException>(() => EventUtility.ConstructEvent(CompletedEvent.Replace("1050", "1"),
            Sign(CompletedEvent, "whsec_test", now), "whsec_test", throwOnApiVersionMismatch: false));
    }

    // Every club/district country name in the data that country_master spells differently (checked 2026-12-03).
    [Theory]
    [InlineData("India", "IN")]
    [InlineData(" united states ", "US")]
    [InlineData("England", "GB")]
    [InlineData("Northern Ireland", "GB")]
    [InlineData("Korea, Republic of", "KR")]
    [InlineData("Côte d'Ivoire", "CI")]
    [InlineData("Réunion", "RE")]
    [InlineData("Curaçao", "CW")]
    [InlineData("Saint Barthélemy", "BL")]
    [InlineData("Congo, The Democratic Republic of the", "CD")]
    [InlineData("Kosovo", "XK")]
    [InlineData("", null)]
    [InlineData("Atlantis", null)]
    public void StripeCountry_MapsRotaryCountryNames(string name, string? expected)
    {
        var master = new[] { ("India", "IN"), ("United States", "US"), ("South Korea", "KR") };
        Assert.Equal(expected, RotaryApi.Controllers.PaymentAccountsController.StripeCountry(name, master));
    }

    [Fact]
    public void StripeCountry_CoversEveryUnmatchedNameInTheClubData()
    {
        var names = "American Samoa|Anguilla|Aruba|Bermuda|Bonaire|British Virgin Islands|Brunei Darussalam|Cayman Islands|China, People's Republic of|Congo|Congo, The Democratic Republic of the|Cook Islands|Curaçao|Côte d'Ivoire|England|Faroe Islands|French Guiana|French Polynesia|Gibraltar|Guadeloupe|Guam|Hong Kong|Isle of Man|Korea, Republic of|Korea, Democratic People's Republic of|Kosovo|Lao People's Democratic Republic|Macao|Martinique|Mayotte|Micronesia, Federated States of|Montserrat|New Caledonia|Norfolk Island|Northern Ireland|Northern Mariana Islands|Puerto Rico|Russian Federation|Réunion|Saint Barthélemy|Saint Martin|Saint Pierre and Miquelon|Scotland|Sint Maarten|Tanzania, United Republic of|Turks and Caicos Islands|United States Virgin Islands|Viet Nam|Wales";
        foreach (var n in names.Split('|'))
            Assert.True(RotaryApi.Controllers.PaymentAccountsController.StripeCountry(n, Array.Empty<(string, string)>()) is { Length: 2 }, n);
    }
}
