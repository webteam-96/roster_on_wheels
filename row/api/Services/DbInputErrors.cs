using System.Text.RegularExpressions;
using MySqlConnector;

namespace RotaryApi.Services;

/// <summary>MySQL errors that mean "the client sent a bad value" (strict mode), turned into a plain 400 message.
/// Everything else stays a 500. The column name is kept so the person knows which field to fix.</summary>
public static partial class DbInputErrors
{
    public static string? Message(MySqlException ex)
    {
        var col = ColumnName().Match(ex.Message) is { Success: true } m ? $" ({m.Groups[1].Value})" : "";
        return ex.ErrorCode switch
        {
            MySqlErrorCode.DataTooLong => $"A value is too long{col}.",
            MySqlErrorCode.ColumnCannotBeNull => $"A required value is missing{col}.",
            MySqlErrorCode.WarningDataOutOfRange => $"A number is out of range{col}.",
            MySqlErrorCode.TruncatedWrongValueForField or MySqlErrorCode.TruncatedWrongValue => $"A value is not valid{col}.",
            _ => null,
        };
    }

    [GeneratedRegex(@"column '([A-Za-z0-9_]{1,64})'")]
    private static partial Regex ColumnName();
}
