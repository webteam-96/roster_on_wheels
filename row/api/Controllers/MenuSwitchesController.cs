using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RotaryApi.Services;

namespace RotaryApi.Controllers;

/// <summary>
/// Super Admin switches for the club and district admin side menus (owner 2026-12-10): every menu entry can be shown or
/// hidden without a code change. The admin menu files (club-admin-dashboard/nav.ts, district-admin-dashboard/nav.ts)
/// list every entry with its default; this table keeps only the Super Admin's changes. Menu only: a hidden entry's page
/// still opens by URL, and module switches (Settings > Features, Modules) still apply on top.
/// Testing switch (owner 2026-12-15): shows every entry that is hidden by default at once, for everyone. It is kept as
/// separate "test:" rows laid over the saved choices, so switching it off brings the menus back exactly as they were.
/// Table: database/maintenance/2026-12-10-menu-switches.sql (also created here on first use).
/// </summary>
[ApiController]
[Route("api/menu-switches")]
[Authorize]
public class MenuSwitchesController : ControllerBase
{
    private static readonly string[] Menus = { "club", "district" };
    private static volatile bool _tableReady;

    private readonly IAuditLogService _auditLog;
    private readonly string _connectionString;

    public MenuSwitchesController(IAuditLogService auditLog, IConfiguration configuration)
    {
        _auditLog = auditLog;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
    }

    public record MenuSwitchDto(string Menu, string Path, bool Visible);
    public record MenuEntryDto(string Menu, string Path);
    public record TestingDto(bool On, MenuEntryDto[]? Entries);

    private static bool Known(string? menu, string? path) => Menus.Contains(menu) && !string.IsNullOrWhiteSpace(path)
        && path.Length <= 191 && path.StartsWith($"/{menu}-admin-dashboard");

    /// <summary>The saved choices with the testing rows (menu "test:club", "test:district") laid over them.</summary>
    public static IEnumerable<MenuSwitchDto> Overlay(IEnumerable<MenuSwitchDto> rows)
    {
        var all = rows.ToLookup(r => r.Menu.StartsWith("test:"));
        var testing = all[true].Select(r => r with { Menu = r.Menu[5..], Visible = true }).ToList();
        var shown = testing.Select(r => (r.Menu, r.Path)).ToHashSet();
        return all[false].Where(r => !shown.Contains((r.Menu, r.Path))).Concat(testing);
    }

    private bool IsSuperAdmin() => (User.FindFirst("roles")?.Value ?? "").Contains("SuperAdmin");
    private int GetCurrentMemberId() => int.Parse(User.FindFirst("memberId")?.Value ?? "0");

    private async Task EnsureTableAsync(MySqlConnector.MySqlConnection conn)
    {
        if (_tableReady) return;
        await conn.ExecuteAsync(@"CREATE TABLE IF NOT EXISTS menu_switches (
            menu VARCHAR(20) NOT NULL,
            path VARCHAR(191) NOT NULL,
            visible TINYINT(1) NOT NULL,
            modified_by INT NULL,
            modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (menu, path)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        _tableReady = true;
    }

    /// <summary>The Super Admin's changes only; entries without a row use the default from the admin menu file.</summary>
    [HttpGet]
    public async Task<ActionResult<IEnumerable<MenuSwitchDto>>> GetAll()
    {
        await using var conn = RowDb.Connect(_connectionString);
        await EnsureTableAsync(conn);
        var rows = await conn.QueryAsync<(string Menu, string Path, bool Visible)>("SELECT menu, path, visible FROM menu_switches");
        return Ok(Overlay(rows.Select(r => new MenuSwitchDto(r.Menu, r.Path, r.Visible))));
    }

    [HttpGet("testing")]
    public async Task<ActionResult> GetTesting()
    {
        await using var conn = RowDb.Connect(_connectionString);
        await EnsureTableAsync(conn);
        return Ok(new { on = await conn.ExecuteScalarAsync<bool>("SELECT EXISTS(SELECT 1 FROM menu_switches WHERE menu LIKE 'test:%')") });
    }

    /// <summary>On: shows the given entries (the admin sends the ones hidden by default). Off: back to the saved choices.</summary>
    [HttpPut("testing")]
    public async Task<ActionResult> SetTesting([FromBody] TestingDto dto)
    {
        if (!IsSuperAdmin()) return StatusCode(403, new { message = "Only SuperAdmin can change the menus." });
        var entries = dto.On ? (dto.Entries ?? []).Distinct().ToArray() : [];
        if (dto.On && (entries.Length is 0 or > 200 || entries.Any(e => !Known(e.Menu, e.Path))))
            return BadRequest(new { message = "Unknown menu entry." });

        await using (var conn = RowDb.Connect(_connectionString))
        {
            await EnsureTableAsync(conn);
            await conn.OpenAsync();
            await using var tx = await conn.BeginTransactionAsync();
            await conn.ExecuteAsync("DELETE FROM menu_switches WHERE menu LIKE 'test:%'", transaction: tx);
            if (dto.On)
                await conn.ExecuteAsync("INSERT INTO menu_switches (menu, path, visible, modified_by) VALUES (@Menu, @Path, 1, @By)",
                    entries.Select(e => new { Menu = "test:" + e.Menu, e.Path, By = GetCurrentMemberId() }), tx);
            await tx.CommitAsync();
        }
        await _auditLog.LogAsync(GetCurrentMemberId(), "UPDATE", "menu_switch", 0, "testing", new { dto.On, Entries = entries.Length }, HttpContext);
        return NoContent();
    }

    [HttpPut]
    public async Task<ActionResult> Set([FromBody] MenuSwitchDto dto)
    {
        if (!IsSuperAdmin()) return StatusCode(403, new { message = "Only SuperAdmin can change the menus." });
        if (!Known(dto.Menu, dto.Path))
            return BadRequest(new { message = "Unknown menu entry." });

        await using (var conn = RowDb.Connect(_connectionString))
        {
            await EnsureTableAsync(conn);
            await conn.ExecuteAsync(@"INSERT INTO menu_switches (menu, path, visible, modified_by) VALUES (@Menu, @Path, @Visible, @By)
                ON DUPLICATE KEY UPDATE visible = @Visible, modified_by = @By",
                new { dto.Menu, dto.Path, dto.Visible, By = GetCurrentMemberId() });
        }
        await _auditLog.LogAsync(GetCurrentMemberId(), "UPDATE", "menu_switch", 0, $"{dto.Menu}:{dto.Path}", new { dto.Visible }, HttpContext);
        return NoContent();
    }
}
