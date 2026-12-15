using System.Diagnostics;
using Dapper;

namespace RotaryApi.Services;

/// <summary>
/// A record of what the background jobs did (Super Admin > Background jobs). Every run goes through RunAsync. A run
/// failed when it threw, and also when it logged an error: many jobs catch their own errors to keep going.
/// One row per job, day and outcome, because some jobs run every few seconds; kept for 60 days.
/// </summary>
public static class JobRuns
{
    private sealed class Run { public string? Error; }
    private static readonly AsyncLocal<Run?> Current = new();
    private static string? _cs;
    private static ILogger? _log;

    public static async Task StartAsync(IConfiguration config, ILogger log)
    {
        _log = log;
        var cs = config.GetConnectionString("DefaultConnection")!;
        await using var conn = RowDb.Connect(cs);
        await conn.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS background_job_runs (
                job_name VARCHAR(80) NOT NULL,
                run_day DATE NOT NULL,
                ok TINYINT(1) NOT NULL,
                runs INT NOT NULL DEFAULT 1,
                every_seconds INT NOT NULL,
                last_at DATETIME NOT NULL,
                last_ms INT NOT NULL,
                detail VARCHAR(400) NULL,
                PRIMARY KEY (job_name, run_day, ok)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        _cs = cs; // jobs that start earlier simply run unrecorded
    }

    /// <param name="every">How often the job is meant to run: the page marks it late when it is overdue.</param>
    public static async Task RunAsync(string job, TimeSpan every, Func<Task> work)
    {
        var run = Current.Value = new Run();
        var clock = Stopwatch.StartNew();
        try { await work(); }
        catch (OperationCanceledException) { throw; } // the server is stopping: not a result
        catch (Exception ex) { run.Error ??= $"{ex.GetType().Name}: {ex.Message}"; await SaveAsync(job, every, clock, run.Error); throw; }
        finally { Current.Value = null; }
        await SaveAsync(job, every, clock, run.Error);
    }

    private static async Task SaveAsync(string job, TimeSpan every, Stopwatch clock, string? error)
    {
        if (_cs == null) return;
        try
        {
            await using var conn = RowDb.Connect(_cs);
            var added = await conn.ExecuteAsync(@"
                INSERT INTO background_job_runs (job_name, run_day, ok, every_seconds, last_at, last_ms, detail)
                VALUES (@job, UTC_DATE(), @ok, @every, UTC_TIMESTAMP(), @ms, @error)
                ON DUPLICATE KEY UPDATE runs = runs + 1, every_seconds = @every, last_at = UTC_TIMESTAMP(), last_ms = @ms, detail = @error",
                new { job, ok = error == null, every = (int)every.TotalSeconds, ms = (int)Math.Min(clock.ElapsedMilliseconds, int.MaxValue),
                      error = error is { Length: > 400 } ? error[..400] : error });
            if (added == 1) await conn.ExecuteAsync("DELETE FROM background_job_runs WHERE run_day < UTC_DATE() - INTERVAL 60 DAY");
        }
        catch (Exception ex) { _log?.LogWarning(ex, "The run of {Job} was not recorded", job); } // the record must never stop the job
    }

    public record Status(string Name, string State, int EverySeconds, DateTime LastAt, int LastMs, DateTime? LastFailedAt, string? LastError, int FailedLast7Days);
    private record Row(string Name, bool Ok, int Runs, int EverySeconds, DateTime LastAt, int LastMs, string? Detail, DateTime RunDay);

    /// <summary>Every job that ran in the last 60 days, the ones that need attention first.</summary>
    public static async Task<List<Status>> ListAsync(IConfiguration config)
    {
        await using var conn = RowDb.Connect(config.GetConnectionString("DefaultConnection")!);
        var rows = await conn.QueryAsync<Row>(@"SELECT job_name AS Name, ok AS Ok, runs AS Runs, every_seconds AS EverySeconds, last_at AS LastAt,
            last_ms AS LastMs, detail AS Detail, run_day AS RunDay FROM background_job_runs");
        return rows.GroupBy(r => r.Name).Select(g => Describe(g.Key, g.ToList().Select(r => (r.Ok, r.Runs, r.EverySeconds, r.LastAt, r.LastMs, r.Detail, r.RunDay)), DateTime.UtcNow))
            .OrderBy(s => s.State == "ok").ThenBy(s => s.Name).ToList();
    }

    internal static Status Describe(string name, IEnumerable<(bool Ok, int Runs, int Every, DateTime At, int Ms, string? Detail, DateTime Day)> rows, DateTime now)
    {
        var all = rows.OrderByDescending(r => r.At).ThenBy(r => r.Ok).ToList();
        var last = all[0];
        var failed = all.FirstOrDefault(r => !r.Ok);
        // Late = two turns missed. Ten minutes more, because a restart delays the first run of a job by up to that.
        var late = now - last.At > TimeSpan.FromSeconds(last.Every * 2.0) + TimeSpan.FromMinutes(10);
        return new(name, !last.Ok ? "failed" : late ? "late" : "ok", last.Every, DateTime.SpecifyKind(last.At, DateTimeKind.Utc), last.Ms,
            failed.At == default ? null : DateTime.SpecifyKind(failed.At, DateTimeKind.Utc), failed.Detail,
            all.Where(r => !r.Ok && r.Day >= now.Date.AddDays(-7)).Sum(r => r.Runs));
    }

    /// <summary>Hands every error logged during a run to that run.</summary>
    public sealed class LogWatcher : ILoggerProvider, ILogger
    {
        public ILogger CreateLogger(string categoryName) => this;
        public void Dispose() { }
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Error && Current.Value != null;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            if (IsEnabled(logLevel)) Current.Value!.Error ??= formatter(state, exception) + (exception == null ? "" : $" ({exception.GetType().Name}: {exception.Message})");
        }
    }
}
