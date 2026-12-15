using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using RotaryApi.Services.Events;
using RotaryApi.Services.Push;

namespace RotaryApi.Tests;

// The database and Firebase are replaced by in-memory fakes; Events' public page by a stub handler.
public class EventsWebhookTests
{
    private const string Secret = "test-webhook-secret-0123456789";
    private const string EventsUser = "6a0d3c4e-0000-4000-8000-000000000001";
    private const string Registration = "6a0d3c4e-0000-4000-8000-0000000000aa";
    private const int Member = 2060;

    private sealed class FakePush : IFirebasePushService
    {
        public List<(string Token, string Title, IDictionary<string, string>? Data)> Sent { get; } = new();
        public bool IsAvailable => true;
        public Task<List<PushSendResult>> SendMulticastAsync(IEnumerable<string> tokens, string title, string body,
            IDictionary<string, string>? data, CancellationToken ct = default)
        {
            foreach (var t in tokens) Sent.Add((t, title, data));
            return Task.FromResult(tokens.Select(t => new PushSendResult { Token = t, Success = true }).ToList());
        }
    }

    private sealed class NameStub : HttpMessageHandler
    {
        public int Calls;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Calls++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"ok\":true,\"data\":{\"slug\":\"gala\",\"name\":\"District Gala\"}}", Encoding.UTF8, "application/json"),
            });
        }
    }

    private sealed class Service(string secret, FakePush push, NameStub names) : EventsWebhookService(new HttpClient(names),
        Options.Create(new EventsOptions { Enabled = true, BaseUrl = "https://events.test", WebhookSecret = secret }),
        new MemoryCache(new MemoryCacheOptions()), new ConfigurationBuilder().Build(), push, NullLogger<EventsWebhookService>.Instance)
    {
        public HashSet<string> Deliveries { get; } = new();
        public Dictionary<string, int> Links { get; } = new() { [EventsUser] = Member };
        public Dictionary<string, int> Registrations { get; } = new();
        public List<(int Member, Notice Notice)> Notices { get; } = new();

        protected override Task<bool> TryRecordDeliveryAsync(string deliveryId, string type) => Task.FromResult(Deliveries.Add(deliveryId));
        protected override Task ForgetDeliveryAsync(string deliveryId) => Task.FromResult(Deliveries.Remove(deliveryId));
        protected override Task<int?> MemberForEventsUserAsync(string eventsUserId) =>
            Task.FromResult(Links.TryGetValue(eventsUserId, out var m) ? m : (int?)null);
        protected override Task RememberRegistrationAsync(string registrationId, int memberId)
        {
            Registrations.TryAdd(registrationId, memberId);
            return Task.CompletedTask;
        }
        protected override Task<int?> MemberForRegistrationAsync(string registrationId) =>
            Task.FromResult(Registrations.TryGetValue(registrationId, out var m) ? m : (int?)null);
        protected override Task AddNotificationAsync(int memberId, Notice n)
        {
            Notices.Add((memberId, n));
            return Task.CompletedTask;
        }
        protected override Task<List<string>> DeviceTokensAsync(int memberId) => Task.FromResult(new List<string> { "device-" + memberId });
        protected override Task DropDeviceTokenAsync(string token) => Task.CompletedTask;
    }

    private static (Service Svc, FakePush Push, NameStub Names) Make(string secret = Secret)
    {
        var push = new FakePush();
        var names = new NameStub();
        return (new Service(secret, push, names), push, names);
    }

    private static string Body(string type, string data, Guid? id = null) =>
        $"{{\"id\":\"{id ?? Guid.NewGuid()}\",\"type\":\"{type}\",\"occurredAt\":\"2026-12-01T10:00:00Z\",\"orgId\":\"{Guid.NewGuid()}\"," +
        $"\"eventId\":\"{Guid.NewGuid()}\",\"eventSlug\":\"gala\",\"data\":{data}}}";

    private static string Sign(string secret, string ts, string body) =>
        Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(ts + "\n" + body)));

    private static Task<int> Send(Service svc, string body, DateTimeOffset? at = null, string secret = Secret, string? signature = null)
    {
        var ts = (at ?? DateTimeOffset.UtcNow).ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
        return svc.ReceiveAsync(ts, signature ?? Sign(secret, ts, body), null, Encoding.UTF8.GetBytes(body), CancellationToken.None);
    }

    private static string Created(string status = "confirmed", string user = EventsUser) =>
        Body("registration.created", $"{{\"registrationId\":\"{Registration}\",\"reference\":\"R-1\",\"status\":\"{status}\",\"userId\":\"{user}\",\"source\":\"app\"}}");

    [Fact]
    public async Task Good_signature_is_accepted_and_tells_the_member()
    {
        var (svc, push, _) = Make();
        Assert.Equal(200, await Send(svc, Created()));

        var (member, n) = Assert.Single(svc.Notices);
        Assert.Equal(Member, member);
        Assert.Contains("District Gala", n.Title);
        Assert.Equal("/registrations", n.DeepLink);
        var sent = Assert.Single(push.Sent);
        Assert.Equal("device-2060", sent.Token);
        Assert.Equal("system", sent.Data!["type"]);
        Assert.Equal("/registrations", sent.Data["deepLink"]);
        Assert.Equal("gala", sent.Data["eventSlug"]);
    }

    [Fact]
    public async Task Bad_signature_is_401_and_does_nothing()
    {
        var (svc, push, _) = Make();
        Assert.Equal(401, await Send(svc, Created(), secret: "some-other-secret-0123456789"));
        Assert.Equal(401, await Send(svc, Created(), signature: "not-hex"));
        Assert.Empty(svc.Deliveries);
        Assert.Empty(svc.Notices);
        Assert.Empty(push.Sent);
    }

    [Fact]
    public async Task Stale_or_future_timestamp_is_401()
    {
        var (svc, _, _) = Make();
        Assert.Equal(401, await Send(svc, Created(), at: DateTimeOffset.UtcNow.AddSeconds(-301)));
        Assert.Equal(401, await Send(svc, Created(), at: DateTimeOffset.UtcNow.AddSeconds(301)));
        Assert.Equal(200, await Send(svc, Created(), at: DateTimeOffset.UtcNow.AddSeconds(-290)));
    }

    [Fact]
    public async Task Duplicate_delivery_is_200_and_notifies_once()
    {
        var (svc, push, names) = Make();
        var body = Created();
        Assert.Equal(200, await Send(svc, body));
        Assert.Equal(200, await Send(svc, body));
        Assert.Single(svc.Notices);
        Assert.Single(push.Sent);
        Assert.Equal(1, names.Calls);
    }

    [Fact]
    public async Task Unknown_user_is_ignored()
    {
        var (svc, push, _) = Make();
        Assert.Equal(200, await Send(svc, Created(user: "6a0d3c4e-0000-4000-8000-0000000000ff")));
        Assert.Equal(200, await Send(svc, Body("badge.issued", "{\"badgeId\":\"b1\",\"registrationId\":\"unknown-reg\",\"status\":\"issued\"}")));
        Assert.Empty(svc.Notices);
        Assert.Empty(push.Sent);
    }

    [Fact]
    public async Task Pending_registration_is_remembered_but_not_announced()
    {
        var (svc, _, _) = Make();
        Assert.Equal(200, await Send(svc, Created(status: "pending")));
        Assert.Empty(svc.Notices);
        Assert.Equal(Member, svc.Registrations[Registration]);
    }

    [Fact]
    public async Task Each_handled_type_creates_its_notification()
    {
        var (svc, push, _) = Make();
        await Send(svc, Created());
        await Send(svc, Body("badge.issued", $"{{\"badgeId\":\"{Guid.NewGuid()}\",\"registrationId\":\"{Registration}\",\"status\":\"issued\"}}"));
        await Send(svc, Body("registration.cancelled", $"{{\"registrationId\":\"{Registration}\",\"status\":\"cancelled\",\"userId\":\"{EventsUser}\"}}"));
        await Send(svc, Body("checkin.recorded", $"{{\"registrationId\":\"{Registration}\",\"via\":\"qr\"}}"));
        await Send(svc, Body("payment.captured", $"{{\"registrationId\":\"{Registration}\",\"amountPaise\":50000}}"));
        await Send(svc, Body("payment.refunded", $"{{\"registrationId\":\"{Registration}\",\"amountPaise\":50000}}"));

        Assert.Equal(["registration.created", "badge.issued", "registration.cancelled"], svc.Notices.Select(n => n.Notice.Type));
        Assert.Equal(["/registrations", "/badges", "/registrations"], svc.Notices.Select(n => n.Notice.DeepLink));
        Assert.All(svc.Notices, n => Assert.Equal(Member, n.Member));
        Assert.Contains("District Gala", svc.Notices[1].Notice.Title);
        Assert.Equal(3, push.Sent.Count);
        Assert.Equal(6, svc.Deliveries.Count);
    }

    [Fact]
    public async Task Empty_secret_answers_404_before_reading_anything()
    {
        var (svc, _, _) = Make(secret: "");
        Assert.Equal(404, await Send(svc, Created(), secret: "x"));
        Assert.Empty(svc.Deliveries);
    }

    [Fact]
    public async Task Delivery_header_must_match_the_signed_body()
    {
        var (svc, _, _) = Make();
        var body = Created();
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
        Assert.Equal(400, await svc.ReceiveAsync(ts, Sign(Secret, ts, body), Guid.NewGuid().ToString(), Encoding.UTF8.GetBytes(body), CancellationToken.None));
    }
}
