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
        return Ok(rows.Select(r => new MenuSwitchDto(r.Menu, r.Path, r.Visible)));
    }

    [HttpPut]
    public async Task<ActionResult> Set([FromBody] MenuSwitchDto dto)
    {
        if (!IsSuperAdmin()) return StatusCode(403, new { message = "Only SuperAdmin can change the menus." });
        if (!Menus.Contains(dto.Menu) || string.IsNullOrWhiteSpace(dto.Path) || dto.Path.Length > 191
            || !dto.Path.StartsWith($"/{dto.Menu}-admin-dashboard"))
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
