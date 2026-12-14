using System.Data;
using Dapper;
using MySqlConnector;
using RotaryApi.DTOs;

namespace RotaryApi.Services;

public class ZoneService : IZoneService
{
    private readonly string _connectionString;

    public ZoneService(IConfiguration configuration)
    {
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
    }

    private MySqlConnection CreateConnection() => RowDb.Connect(_connectionString);

    public async Task<PagedResult<ZoneListDto>> GetAllAsync(int page, int pageSize, string? search, int? isActive, bool includeInactive = false, System.Security.Claims.ClaimsPrincipal? viewer = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // User 2026-10-21: inactive zones are hidden everywhere; only the Zone master listing
        // (includeInactive, SuperAdmin) still shows them so they can be switched back on.
        var liveClause = includeInactive ? "" : $" AND {HierarchyScopeSql.ZoneLive("z")}";
        // Owner rule 10 Dec: only Super Admin lists zones other than those of the viewer's own district(s).
        var onlyZones = viewer == null ? null : (await ViewerScope.ResolveAsync(connection, viewer)) is var scope ? scope.Only(scope.Zones) : null;
        if (onlyZones != null) liveClause += " AND z.pk_zone_id IN @OnlyZones";

        var totalCount = await connection.ExecuteScalarAsync<int>($@"
            SELECT COUNT(*) FROM zone_master z
            WHERE z.isdeleted = 0
              AND (@Search IS NULL OR z.ZoneName LIKE CONCAT('%', @Search, '%'))
              AND (@IsActive IS NULL OR z.IsActive = @IsActive){liveClause}",
            new { Search = string.IsNullOrWhiteSpace(search) ? null : search, IsActive = isActive, OnlyZones = onlyZones });

        var offset = (page - 1) * pageSize;

        var items = (await connection.QueryAsync<ZoneListDto>($@"
            SELECT
                z.pk_zone_id AS Id,
                z.ZoneName,
                z.IsActive,
                z.created_date AS CreatedDate,
                (SELECT COUNT(*) FROM district_master d WHERE d.fk_zone_id = z.pk_zone_id AND d.isdeleted = 0 AND COALESCE(d.IsActive,1) = 1) AS TotalDistricts,
                (SELECT COUNT(*) FROM club_master c
                 JOIN district_master d2 ON d2.pk_district_id = c.fk_district_id AND d2.isdeleted = 0 AND COALESCE(d2.IsActive,1) = 1
                 WHERE d2.fk_zone_id = z.pk_zone_id AND c.isdeleted = 0 AND COALESCE(c.IsActive,1) = 1
                   AND COALESCE(c.ClubType,'') <> 'Rotaract Club') AS TotalClubs,
                (SELECT COUNT(DISTINCT cm.fk_member_master_profile_id)
                 FROM club_members cm
                 JOIN club_master c2 ON c2.pk_club_id = cm.fk_club_id AND c2.isdeleted = 0 AND COALESCE(c2.IsActive,1) = 1
                 JOIN district_master d3 ON d3.pk_district_id = c2.fk_district_id AND d3.isdeleted = 0 AND COALESCE(d3.IsActive,1) = 1
                 JOIN member_master_profile m ON m.pk_member_master_profile_id = cm.fk_member_master_profile_id
                 WHERE d3.fk_zone_id = z.pk_zone_id AND cm.IsActive = 1 AND cm.isdeleted = 0 AND m.isdeleted = 0
                   AND cm.IsHonoraryMember = 0) AS TotalMembers
            FROM zone_master z
            WHERE z.isdeleted = 0
              AND (@Search IS NULL OR z.ZoneName LIKE CONCAT('%', @Search, '%'))
              AND (@IsActive IS NULL OR z.IsActive = @IsActive){liveClause}
            ORDER BY z.pk_zone_id DESC
            LIMIT @PageSize OFFSET @Offset",
            new { Search = string.IsNullOrWhiteSpace(search) ? null : search, IsActive = isActive, OnlyZones = onlyZones, PageSize = pageSize, Offset = offset })).ToList();

        return new PagedResult<ZoneListDto>
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        };
    }

    public async Task<ZoneDetailDto?> GetByIdAsync(int id, System.Security.Claims.ClaimsPrincipal? viewer = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();
        // Owner rule 10 Dec: a zone outside the viewer's own district(s) answers as not found.
        if (viewer != null && !(await ViewerScope.ResolveAsync(connection, viewer)).SeesZone(id)) return null;

        return await connection.QueryFirstOrDefaultAsync<ZoneDetailDto>(
            "sp_zone_get_by_id",
            new { p_Id = id },
            commandType: CommandType.StoredProcedure);
    }

    public async Task<int> CreateAsync(CreateZoneDto dto, int createdBy)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Check duplicate
        var isDuplicate = await connection.ExecuteScalarAsync<int>(
            "sp_zone_check_duplicate",
            new { p_ZoneName = dto.ZoneName.Trim(), p_ExcludeId = (int?)null },
            commandType: CommandType.StoredProcedure);

        if (isDuplicate > 0)
            throw new InvalidOperationException("A zone with this name already exists.");

        try
        {
            return await connection.ExecuteScalarAsync<int>(
                "sp_zone_create",
                new { p_ZoneName = dto.ZoneName.Trim(), p_IsActive = dto.IsActive ? 1 : 0, p_CreatedBy = createdBy },
                commandType: CommandType.StoredProcedure);
        }
        catch (MySqlConnector.MySqlException ex) when (ex.ErrorCode == MySqlConnector.MySqlErrorCode.DuplicateKeyEntry)
        {
            // zone_master.ZoneName is unique over deleted rows too; the duplicate check above only sees live ones
            throw new InvalidOperationException(DeletedNameInUse);
        }
    }

    private const string DeletedNameInUse = "A zone with this name already exists (it may be a deleted zone). Choose another name.";

    public async Task UpdateAsync(int id, UpdateZoneDto dto, int modifiedBy)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Check duplicate
        var isDuplicate = await connection.ExecuteScalarAsync<int>(
            "sp_zone_check_duplicate",
            new { p_ZoneName = dto.ZoneName.Trim(), p_ExcludeId = id },
            commandType: CommandType.StoredProcedure);

        if (isDuplicate > 0)
            throw new InvalidOperationException("A zone with this name already exists.");

        try
        {
            await connection.ExecuteAsync(
                "sp_zone_update",
                new { p_Id = id, p_ZoneName = dto.ZoneName.Trim(), p_IsActive = dto.IsActive ? 1 : 0, p_ModifiedBy = modifiedBy },
                commandType: CommandType.StoredProcedure);
        }
        catch (MySqlConnector.MySqlException ex) when (ex.ErrorCode == MySqlConnector.MySqlErrorCode.DuplicateKeyEntry)
        {
            throw new InvalidOperationException(DeletedNameInUse);
        }
    }

    public async Task DeleteAsync(int id, int deletedBy)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        await connection.ExecuteAsync(
            "sp_zone_soft_delete",
            new { p_Id = id, p_DeletedBy = deletedBy },
            commandType: CommandType.StoredProcedure);
    }
}
