using System.Data;
using Dapper;
using MySqlConnector;
using RotaryApi.DTOs;

namespace RotaryApi.Services;

public class AreaOfFocusService : IAreaOfFocusService
{
    private readonly string _connectionString;
    private readonly IWebHostEnvironment _env;

    public AreaOfFocusService(IConfiguration configuration, IWebHostEnvironment env)
    {
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        _env = env;
    }

    private MySqlConnection CreateConnection() => RowDb.Connect(_connectionString);

    public async Task<List<AreaOfFocusDto>> GetAllAsync(int? moduleId = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();
        return (await connection.QueryAsync<AreaOfFocusDto>(
            "sp_area_of_focus_get_all",
            new { p_ModuleId = moduleId },
            commandType: CommandType.StoredProcedure)).ToList();
    }

    public async Task<AreaOfFocusDto?> GetByIdAsync(int id)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();
        return await connection.QueryFirstOrDefaultAsync<AreaOfFocusDto>(
            "sp_area_of_focus_get_by_id",
            new { p_Id = id },
            commandType: CommandType.StoredProcedure);
    }

    // DEEP-DST-AOF-04: one live area of focus per name within a module (InvalidOperationException = 400).
    private static async Task RefuseDuplicateAsync(MySqlConnection connection, int moduleId, string? name, int exceptId)
    {
        if (await connection.ExecuteScalarAsync<int>(
                @"SELECT COUNT(*) FROM area_of_focus_master
                  WHERE fk_module_id = @ModuleId AND LOWER(TRIM(name)) = LOWER(@Name) AND COALESCE(isdeleted,0) = 0 AND pk_area_of_focus_id <> @Id",
                new { ModuleId = moduleId, Name = (name ?? "").Trim(), Id = exceptId }) > 0)
            throw new InvalidOperationException("An area of focus with this name already exists.");
    }

    public async Task<int> CreateAsync(CreateAreaOfFocusDto dto, int createdBy)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();
        await RefuseDuplicateAsync(connection, dto.ModuleId, dto.Name, 0);
        return await connection.ExecuteScalarAsync<int>(
            "sp_area_of_focus_create",
            new { p_ModuleId = dto.ModuleId, p_Name = dto.Name, p_ImagePath = dto.ImagePath, p_SortOrder = dto.SortOrder, p_IsActive = dto.IsActive, p_CreatedBy = createdBy },
            commandType: CommandType.StoredProcedure);
    }

    public async Task UpdateAsync(int id, UpdateAreaOfFocusDto dto, int modifiedBy)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();
        await RefuseDuplicateAsync(connection, dto.ModuleId, dto.Name, id);
        await connection.ExecuteAsync(
            "sp_area_of_focus_update",
            new { p_Id = id, p_ModuleId = dto.ModuleId, p_Name = dto.Name, p_ImagePath = dto.ImagePath, p_SortOrder = dto.SortOrder, p_IsActive = dto.IsActive, p_ModifiedBy = modifiedBy },
            commandType: CommandType.StoredProcedure);
    }

    public async Task DeleteAsync(int id, int deletedBy)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();
        await connection.ExecuteAsync(
            "sp_area_of_focus_delete",
            new { p_Id = id, p_DeletedBy = deletedBy },
            commandType: CommandType.StoredProcedure);
    }

    public async Task<string> UploadImageAsync(IFormFile file)
    {
        var uploadsPath = Path.Combine(_env.WebRootPath, "uploads", "area-of-focus");
        Directory.CreateDirectory(uploadsPath);

        var fileName = $"{Guid.NewGuid()}{Path.GetExtension(file.FileName)}";
        var filePath = Path.Combine(uploadsPath, fileName);

        using var stream = new FileStream(filePath, FileMode.Create);
        await file.CopyToAsync(stream);

        // Store filename only. Full URL is reconstructed via SQL CONCAT('/uploads/area-of-focus/', ...) on read.
        return fileName;
    }
}
