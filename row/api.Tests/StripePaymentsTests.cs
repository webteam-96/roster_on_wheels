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
}
