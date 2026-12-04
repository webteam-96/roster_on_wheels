using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace RotaryApi.Services;

/// <summary>
/// ROW timestamps (master plan WS4, flag <c>time.emitOffset</c>): stored times are UTC (RowDb sessions and DateTime.UtcNow,
/// since 2026-11-17), so date-times are written with "Z" and browsers and the app
/// show them in the viewer's own zone. Midnight values are written without a zone ("2026-07-01T00:00:00"), as the
/// NestJS edition writes DATE columns, so a birthday or a Rotary-year boundary never moves by a day.
/// With the flag off, values are written without a zone.
/// </summary>
public sealed class UtcDateTimeConverter : JsonConverter<DateTime>
{
    private static bool Emit => ZoneTime.StoredUtc;

    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (!Emit) return reader.GetDateTime();
        var text = reader.GetString() ?? "";
        // "…Z" / "…+01:00": an instant, kept exact (web date fields send "YYYY-MM-DDT00:00:00Z" for a plain date).
        if (HasOffset(text)) return reader.GetDateTimeOffset().UtcDateTime;
        var value = reader.GetDateTime();
        // Zone-less midnight is a date (date pickers send "2026-07-01T00:00:00"), as Write treats it; never shift it.
        if (value.TimeOfDay == TimeSpan.Zero) return value;
        return NotMidnight(ViewerZone.ToUtc(value));                          // typed wall-clock: the viewer's zone
    }

    /// shortcut: Write sends any 00:00:00 as a zone-less date, so a real time that lands exactly on UTC midnight
    /// (7:00 PM US Eastern, 5:30 AM India) would come back as "midnight, next day". Stored one second later it stays
    /// an instant; nobody sees seconds. Upgrade when DATE and DATETIME columns get distinct CLR types (DateOnly).
    public static DateTime NotMidnight(DateTime utc) => utc.TimeOfDay == TimeSpan.Zero ? utc.AddSeconds(1) : utc;

    private static bool HasOffset(string text) =>
        text.EndsWith('Z') || text.EndsWith('z')
        || (text.Length > 6 && text[^6] is '+' or '-' && text[^3] == ':' && text.IndexOf('T') > 0);

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options)
    {
        if (!Emit || value.Kind == DateTimeKind.Local)
        {
            writer.WriteStringValue(value);   // the default ISO 8601 form, unchanged
            return;
        }
        if (value.TimeOfDay == TimeSpan.Zero)
        {
            writer.WriteStringValue(value.ToString("yyyy-MM-dd'T'HH:mm:ss", CultureInfo.InvariantCulture));
            return;
        }
        var utc = DateTime.SpecifyKind(value, DateTimeKind.Utc);
        writer.WriteStringValue(utc.ToString(value.Millisecond == 0 ? "yyyy-MM-dd'T'HH:mm:ss'Z'" : "yyyy-MM-dd'T'HH:mm:ss.FFFFFFF'Z'", CultureInfo.InvariantCulture));
    }
}

/// <summary>
/// A club form's time (meeting, volunteer slot): a zone-less value is the club's wall-clock (its district's zone), so
/// it stays Unspecified for <see cref="ZoneTime.ClubInputToStoredAsync"/>; reading it in the browser's zone made every
/// save drift for a viewer outside the district (Task #12). Values with an offset stay exact instants.
/// </summary>
public sealed class ClubWallClockConverter : JsonConverter<DateTime>
{
    private static readonly UtcDateTimeConverter Utc = new();

    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var text = reader.GetString() ?? "";
        if (ZoneTime.StoredUtc && (text.EndsWith('Z') || text.EndsWith('z') || (text.Length > 6 && text[^6] is '+' or '-' && text[^3] == ':' && text.IndexOf('T') > 0)))
            return reader.GetDateTimeOffset().UtcDateTime;
        return DateTime.SpecifyKind(reader.GetDateTime(), DateTimeKind.Unspecified);
    }

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options) => Utc.Write(writer, value, options);
}
