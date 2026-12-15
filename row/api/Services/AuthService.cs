using System.Data;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.IdentityModel.Tokens;
using MySqlConnector;
using RotaryApi.DTOs;

namespace RotaryApi.Services;

public class AuthService : IAuthService
{
    private readonly string _connectionString;
    private readonly IConfiguration _configuration;
    private readonly IEmailService _emailService;
    private readonly ILogger<AuthService> _logger;
    private readonly IHostEnvironment _environment;

    public AuthService(IConfiguration configuration, IEmailService emailService, ILogger<AuthService> logger, IHostEnvironment environment)
    {
        _environment = environment;
        _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        _configuration = configuration;
        _emailService = emailService;
        _logger = logger;
    }

    private MySqlConnection CreateConnection() => RowDb.Connect(_connectionString);

    public async Task<LoginResponseDto> LoginAsync(LoginRequestDto request, string? ipAddress = null, string? userAgent = null)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // TEMPORARY allowlist gate — see LoginAllowlistHelper for details.
        // Set LoginAllowlist:Enabled=false in appsettings.json to remove the gate.
        await LoginAllowlistHelper.EnsureMobileAllowedAsync(
            _configuration, connection, null, request.Email);


        // ROW signs in by email only (2026-11-25: sign-in and reset by mobile number removed).
        if (string.IsNullOrWhiteSpace(request.Email))
            throw new ArgumentException("Email is required.");

        // Pen test 4 Dec: an unknown email, a missing password, a lock and a wrong password all get the same reply after
        // the same BCrypt work, and the password is checked before anything about the account (roles, lock) is said.
        const string invalid = "Invalid credentials.";
        var member = await connection.QueryFirstOrDefaultAsync<dynamic>(
            "sp_auth_get_member_by_email",
            new { p_Email = request.Email },
            commandType: CommandType.StoredProcedure);
        var cred = member == null ? null : await connection.QueryFirstOrDefaultAsync<dynamic>(
            "sp_auth_get_credentials",
            new { p_MemberId = (int)member.Id },
            commandType: CommandType.StoredProcedure);

        if (LoginLockout.IsLocked(request.Email, ipAddress))
        {
            LoginLockout.DummyVerify(request.Password);
            await LogLoginAudit(connection, (int?)member?.Id, (string?)member?.MemberName, request.Email, ipAddress, userAgent, "failed", "Locked (email + IP)");
            throw new UnauthorizedAccessException(LoginLockout.LockedMessage);
        }
        if (cred == null)
        {
            LoginLockout.DummyVerify(request.Password);
            LoginLockout.Fail(request.Email, ipAddress);
            await LogLoginAudit(connection, (int?)member?.Id, (string?)member?.MemberName, request.Email, ipAddress, userAgent, "failed",
                member == null ? "Member not found" : "No credentials");
            throw new UnauthorizedAccessException(invalid);
        }

        int memberId = (int)member!.Id;
        string memberName = (string)member.MemberName;
        string email = (string)member.EmailId;
        int credId = (int)cred.Id;
        string passwordHash = (string)cred.PasswordHash;
        bool isTemporary = cred.IsTemporaryPassword != null && Convert.ToBoolean(cred.IsTemporaryPassword);

        if (BannedPasswords.Refused(_environment, request.Password) || !BCrypt.Net.BCrypt.Verify(request.Password, passwordHash))
        {
            LoginLockout.Fail(request.Email, ipAddress);
            await LogLoginAudit(connection, memberId, memberName, request.Email, ipAddress, userAgent, "failed", "Wrong password");
            throw new UnauthorizedAccessException(invalid);
        }
        LoginLockout.Succeed(request.Email, ipAddress);

        // Check member has an active admin role (only after the right password, so it says nothing to a guesser)
        // Using inline SQL instead of SP to avoid stale SP issue (SYSTEM_USER privilege prevents SP update)
        var roles = (await connection.QueryAsync<string>(
            @"SELECT r.RoleName FROM member_roles mr
              JOIN roles r ON r.pk_role_id = mr.fk_role_id
              WHERE mr.fk_member_master_profile_id = @Id
                AND mr.IsActive = 1 AND mr.isdeleted = 0
                AND r.RoleName IN ('Admin', 'SuperAdmin', 'AG')",
            new { Id = memberId })).ToList();
        // N7: a governor-, president- or secretary-elect with no admin role signs in to plan next year (lands on /planning)
        if (roles.Count == 0 && await PlanningAccess.IsElectAsync(connection, _connectionString, memberId)) roles.Add("Elect");
        if (roles.Count == 0)
        {
            await LogLoginAudit(connection, memberId, memberName, request.Email, ipAddress, userAgent, "failed", "No admin role");
            throw new UnauthorizedAccessException("You do not have permission to access the admin panel.");
        }

        // Kill-switch: block login if user's entire club→district→zone chain is inactive.
        // SuperAdmin is a global role — never blocked regardless of zone status.
        // At least one chain must be fully active (cm.IsActive=1 AND c.IsActive=1 AND d.IsActive=1 AND z.IsActive=1).
        bool isLoginExempt = roles.Contains("SuperAdmin");
        if (!isLoginExempt)
        {
            var hasActiveChain = await connection.ExecuteScalarAsync<int>(@"
                SELECT COUNT(*)
                FROM club_members cm
                JOIN club_master c ON c.pk_club_id = cm.fk_club_id
                JOIN district_master d ON d.pk_district_id = c.fk_district_id
                JOIN zone_master z ON z.pk_zone_id = d.fk_zone_id
                WHERE cm.fk_member_master_profile_id = @MemberId
                  AND cm.IsActive = 1 AND cm.isdeleted = 0
                  AND c.IsActive = 1 AND c.isdeleted = 0
                  AND d.IsActive = 1 AND d.isdeleted = 0
                  AND z.IsActive = 1 AND z.isdeleted = 0",
                new { MemberId = memberId });
            if (hasActiveChain == 0)
            {
                await LogLoginAudit(connection, memberId, memberName, request.Email, ipAddress, userAgent, "failed", "Zone/District/Club inactive");
                throw new UnauthorizedAccessException("Your zone, district, or club is currently inactive. Please contact your administrator.");
            }
        }

        // Get last login time BEFORE updating success login
        DateTime? lastLogin = null;
        try
        {
            lastLogin = await connection.QueryFirstOrDefaultAsync<DateTime?>(
                "sp_login_audit_get_last_login",
                new { p_MemberId = memberId },
                commandType: CommandType.StoredProcedure);
        }
        catch { /* SP may not exist yet on first run */ }

        // Build spec 3.5: an ended trial locks its district's members out (the password was right, so say why).
        await TrialLock.RefuseIfLockedAsync(connection, memberId);

        // Success: reset failed attempts and update last login
        await connection.ExecuteAsync(
            "sp_auth_update_success_login",
            new { p_CredId = credId },
            commandType: CommandType.StoredProcedure);

        // Account security: MFA due → no JWT yet, only a short single-use challenge (POST api/auth/mfa/verify).
        var mfa = await AccountSecurityService.LoginGateAsync(connection, memberId, AccountSecurityService.Web, isTemporary, _configuration);
        if (mfa != null)
            return new LoginResponseDto { MfaRequired = true, MfaToken = mfa.MfaToken, MfaSetupRequired = mfa.MfaSetupRequired, MemberName = memberName };

        // Log successful login
        await LogLoginAudit(connection, memberId, memberName, request.Email, ipAddress, userAgent, "success", null);

        // Generate JWT
        var expiryMinutes = int.Parse(_configuration["JwtSettings:ExpiryMinutes"] ?? "480");
        var token = GenerateJwtToken(memberId, memberName, email, roles, isTemporary);

        // Build full scope data so the web client can render the dashboard switcher
        // and route to the right club/district without extra round-trips.
        // Web keeps SuperAdmin (excludeSuperAdmin=false) — it's the headline web role.
        var scopes = await MemberScopesHelper.BuildScopesAsync(connection, memberId, excludeSuperAdmin: false);

        return new LoginResponseDto
        {
            Token = token,
            MemberName = memberName,
            Email = email,
            MemberId = memberId,
            Roles = roles,
            IsTemporaryPassword = isTemporary,
            LastLoginTime = lastLogin,
            SessionExpiryMinutes = expiryMinutes,
            ScopedRoles = scopes.Roles,
            AccessibleZones = scopes.Zones,
            AccessibleDistricts = scopes.Districts,
            AccessibleClubs = scopes.Clubs,
            DistrictClubAccess = scopes.DistrictClubAccess
        };
    }

    // Build a full WEB session for a member without a password — for the mobile→web SSO handoff.
    // Reuses the exact same JWT + scope assembly as LoginAsync so the frontend routing works unchanged.
    public async Task<LoginResponseDto?> BuildSessionForMemberAsync(int memberId, bool isTemporary = false)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        var member = await connection.QueryFirstOrDefaultAsync<dynamic>(
            "SELECT MemberName, EmailId FROM member_master_profile WHERE pk_member_master_profile_id = @Id AND isdeleted = 0",
            new { Id = memberId });
        if (member == null) return null;
        string memberName = (string?)member.MemberName ?? "";
        string email = (string?)member.EmailId ?? "";

        var roles = (await connection.QueryAsync<string>(
            @"SELECT r.RoleName FROM member_roles mr
              JOIN roles r ON r.pk_role_id = mr.fk_role_id
              WHERE mr.fk_member_master_profile_id = @Id
                AND mr.IsActive = 1 AND mr.isdeleted = 0
                AND r.RoleName IN ('Admin', 'SuperAdmin', 'AG')",
            new { Id = memberId })).ToList();
        if (roles.Count == 0 && await PlanningAccess.IsElectAsync(connection, _connectionString, memberId)) roles.Add("Elect");
        // no admin role → no web session
        if (roles.Count == 0) return null;
        await TrialLock.RefuseIfLockedAsync(connection, memberId);

        var expiryMinutes = int.Parse(_configuration["JwtSettings:ExpiryMinutes"] ?? "480");
        var token = GenerateJwtToken(memberId, memberName, email, roles, isTemporary);
        var scopes = await MemberScopesHelper.BuildScopesAsync(connection, memberId, excludeSuperAdmin: false);

        return new LoginResponseDto
        {
            Token = token,
            MemberName = memberName,
            Email = email,
            MemberId = memberId,
            Roles = roles,
            IsTemporaryPassword = isTemporary,
            LastLoginTime = null,
            SessionExpiryMinutes = expiryMinutes,
            ScopedRoles = scopes.Roles,
            AccessibleZones = scopes.Zones,
            AccessibleDistricts = scopes.Districts,
            AccessibleClubs = scopes.Clubs,
            DistrictClubAccess = scopes.DistrictClubAccess
        };
    }

    private static async Task LogLoginAudit(MySqlConnection connection, int? memberId, string? memberName, string? email, string? ipAddress, string? userAgent, string status, string? failureReason)
    {
        try
        {
            await connection.ExecuteAsync(
                "sp_login_audit_create",
                new
                {
                    p_MemberId = memberId,
                    p_MemberName = memberName ?? "",
                    p_EmailOrMobile = email ?? "",
                    p_IpAddress = ipAddress ?? "",
                    p_UserAgent = userAgent?.Length > 500 ? userAgent[..500] : userAgent ?? "",
                    p_Status = status,
                    p_FailureReason = failureReason ?? ""
                },
                commandType: CommandType.StoredProcedure);
        }
        catch
        {
            // Audit logging should never block login
        }
    }

    /// <param name="anyMember">true for the mobile app, where every member signs in with a password;
    /// false keeps the web portal rule (admin roles only).</param>
    public async Task<object> ForgotPasswordAsync(ForgotPasswordRequestDto request, bool anyMember = false)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        dynamic? member;
        if (!string.IsNullOrWhiteSpace(request.Email))
        {
            member = await connection.QueryFirstOrDefaultAsync<dynamic>(
                "sp_auth_get_member_by_email",
                new { p_Email = request.Email },
                commandType: CommandType.StoredProcedure);
        }
        else
        {
            return new { message = "If the account exists, a reset link has been sent to the registered email." };
        }

        // Always return same message to prevent enumeration
        if (member == null)
            return new { message = "If the account exists, a reset link has been sent to the registered email." };

        int memberId = (int)member.Id;
        string memberName = (string)member.MemberName;
        string memberEmail = (string)(member.EmailId ?? "");

        // Validate has an active admin role
        var roleCount = await connection.ExecuteScalarAsync<int>(
            @"SELECT COUNT(*) FROM member_roles mr
              JOIN roles r ON r.pk_role_id = mr.fk_role_id
              WHERE mr.fk_member_master_profile_id = @Id
                AND mr.IsActive = 1 AND mr.isdeleted = 0
                AND r.RoleName IN ('Admin', 'SuperAdmin', 'AG')",
            new { Id = memberId });
        // N7: an elect member sets a first password here to sign in and plan next year
        if (roleCount == 0 && await PlanningAccess.IsElectAsync(connection, _connectionString, memberId)) roleCount = 1;

        if ((!anyMember && roleCount == 0)
            || string.IsNullOrWhiteSpace(memberEmail))
            return new { message = "If the account exists, a reset link has been sent to the registered email." };

        // Pen test 5 Dec: the per-IP limit still let 10 reset emails a minute reach one inbox. One email per member per
        // ResetCooldownMinutes; the reply stays the same, so it says nothing about the account.
        if (await ResetSentRecentlyAsync(connection, memberId))
            return new { message = "If the account exists, a reset link has been sent to the registered email." };

        await SendResetLinkAsync(connection, memberId, memberName, memberEmail);

        return new { message = "If the account exists, a reset link has been sent to the registered email." };
    }

    // A club leader asks for a reset for a member of their club: the same link and email as Forgot Password, to the
    // member's own address. Returns that address, or null when the member has none. The caller checks scope.
    public async Task<string?> SendResetLinkToMemberAsync(int memberId)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();
        var member = await connection.QueryFirstOrDefaultAsync<(string? Name, string? Email)>(
            "SELECT MemberName, EmailId FROM member_master_profile WHERE pk_member_master_profile_id = @Id AND isdeleted = 0",
            new { Id = memberId });
        if (string.IsNullOrWhiteSpace(member.Email)) return null;
        await SendResetLinkAsync(connection, memberId, member.Name ?? "", member.Email.Trim());
        return member.Email.Trim();
    }

    private const int ResetLinkMinutes = 480;
    internal const int ResetCooldownMinutes = 2;

    // A link made in the last ResetCooldownMinutes expires later than now + (ResetLinkMinutes - cooldown). Uses the
    // expiry the API writes itself, not created_date, whose default differs between databases.
    private static Task<bool> ResetSentRecentlyAsync(MySqlConnection connection, int memberId) =>
        connection.ExecuteScalarAsync<bool>(
            @"SELECT EXISTS(SELECT 1 FROM password_reset_tokens
                            WHERE fk_member_master_profile_id = @Id AND ExpiryDate > @Since)",
            new { Id = memberId, Since = DateTime.UtcNow.AddMinutes(ResetLinkMinutes - ResetCooldownMinutes) });

    private async Task SendResetLinkAsync(MySqlConnection connection, int memberId, string memberName, string memberEmail)
    {
        // Generate token
        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64));
        var expiry = DateTime.UtcNow.AddMinutes(ResetLinkMinutes);

        // Insert into password_reset_tokens
        await connection.ExecuteAsync(
            "sp_auth_create_reset_token",
            // Only the SHA-256 of the token is stored (like magic links): a read of the table cannot reset passwords.
            new { p_MemberId = memberId, p_Token = AccountSecurityService.Hash(token), p_Expiry = expiry },
            commandType: CommandType.StoredProcedure);

        // Build reset link
        var frontendUrl = _configuration["FrontendUrl"] ?? "http://localhost:3000";
        var resetLink = $"{frontendUrl}/reset-password?token={Uri.EscapeDataString(token)}";

        // Sent in the background: the reply then takes the same time whether or not the account exists (pen test 4 Dec).
        var emailService = _emailService;
        BackgroundWork.Run("password reset email", () => emailService.SendPasswordResetEmailAsync(memberEmail, memberName, resetLink));
    }

    public async Task<object> ResetPasswordAsync(ResetPasswordRequestDto request)
    {
        if (request.NewPassword != request.ConfirmPassword)
            throw new ArgumentException("Passwords do not match.");

        ValidatePasswordComplexity(request.NewPassword);

        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Find token
        var tokenRecord = await connection.QueryFirstOrDefaultAsync<dynamic>(
            "sp_auth_get_valid_reset_token",
            new { p_Token = AccountSecurityService.Hash(request.Token ?? "") },
            commandType: CommandType.StoredProcedure);
        if (tokenRecord == null)
            throw new ArgumentException("Invalid or expired reset token.");

        int tokenId = (int)tokenRecord.Id;
        int memberId = (int)tokenRecord.MemberId;

        if (BannedPasswords.Refused(_environment, request.NewPassword)) throw new ArgumentException(BannedPasswords.Message);

        // Hash new password
        var newHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);

        // A member who never had a password (mobile sign-up via "Forgot password") gets a credentials row.
        await connection.ExecuteAsync(@"
            INSERT INTO member_credentials (fk_member_master_profile_id, PasswordHash, IsTemporaryPassword)
            SELECT @Id, @Hash, 0 FROM DUAL
            WHERE NOT EXISTS (SELECT 1 FROM member_credentials
                              WHERE fk_member_master_profile_id = @Id AND IsActive = 1 AND isdeleted = 0)",
            new { Id = memberId, Hash = newHash });

        // Update member_credentials
        await connection.ExecuteAsync(
            "sp_auth_reset_password",
            new { p_MemberId = memberId, p_Hash = newHash },
            commandType: CommandType.StoredProcedure);

        // Mark token as used
        await connection.ExecuteAsync(
            "sp_auth_mark_token_used",
            new { p_TokenId = tokenId },
            commandType: CommandType.StoredProcedure);
        await CloseOpenResetLinksAsync(connection, memberId);

        return new { message = "Password reset successfully." };
    }

    // SEC-S-013: once the password is set, older reset links of this member (up to 8 hours old) stop working.
    internal const string CloseOpenResetLinksSql =
        "UPDATE password_reset_tokens SET IsUsed = 1, UsedDate = NOW() WHERE fk_member_master_profile_id = @Id AND IsUsed = 0";
    private static Task CloseOpenResetLinksAsync(MySqlConnection connection, int memberId) =>
        connection.ExecuteAsync(CloseOpenResetLinksSql, new { Id = memberId });

    public async Task<object> ChangePasswordAsync(int memberId, ChangePasswordRequestDto request)
    {
        if (request.NewPassword != request.ConfirmPassword)
            throw new ArgumentException("Passwords do not match.");

        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Get current credentials
        var cred = await connection.QueryFirstOrDefaultAsync<dynamic>(
            "sp_auth_get_credentials_for_change",
            new { p_MemberId = memberId },
            commandType: CommandType.StoredProcedure);
        if (cred == null)
            throw new InvalidOperationException("No credentials found.");

        string currentHash = (string)cred.PasswordHash;
        int credId = (int)cred.Id;

        // Verify current password
        if (!BCrypt.Net.BCrypt.Verify(request.CurrentPassword, currentHash))
            throw new UnauthorizedAccessException("Current password is incorrect.");

        // Validate new != current
        if (BCrypt.Net.BCrypt.Verify(request.NewPassword, currentHash))
            throw new ArgumentException("New password must be different from the current password.");

        ValidatePasswordComplexity(request.NewPassword);
        if (BannedPasswords.Refused(_environment, request.NewPassword)) throw new ArgumentException(BannedPasswords.Message);

        // Update hash
        var newHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
        await connection.ExecuteAsync(
            "sp_auth_change_password",
            new { p_CredId = credId, p_Hash = newHash },
            commandType: CommandType.StoredProcedure);
        await CloseOpenResetLinksAsync(connection, memberId);

        // Send password changed confirmation email
        var member = await connection.QueryFirstOrDefaultAsync<dynamic>(
            "sp_role_get_member_email",
            new { p_MemberId = memberId },
            commandType: CommandType.StoredProcedure);
        if (member?.EmailId != null)
        {
            await _emailService.SendPasswordChangedEmailAsync(member.EmailId, member.MemberName);
        }

        return new { message = "Password changed successfully." };
    }

    public async Task<(List<LoginAuditLogDto> items, int totalCount)> GetLoginLogsAsync(
        string search, string status, DateTime? fromDate, DateTime? toDate, int page, int pageSize)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync();

        // Inline SQL — SP `sp_login_audit_get_logs` cannot be updated due to SYSTEM_USER privilege issue.
        // Adds optional fromDate/toDate filters; toDate is treated as inclusive of end-of-day.
        var offset = (page - 1) * pageSize;
        var fromDt = fromDate?.Date;
        var toDt = toDate?.Date.AddDays(1).AddSeconds(-1);

        var items = (await connection.QueryAsync<LoginAuditLogDto>(@"
            SELECT pk_log_id AS Id, fk_member_id AS MemberId, member_name AS MemberName,
                   email_or_mobile AS EmailOrMobile, login_time AS LoginTime,
                   ip_address AS IpAddress, user_agent AS UserAgent,
                   login_status AS LoginStatus, failure_reason AS FailureReason
            FROM login_audit_logs
            WHERE (@Search = '' OR member_name LIKE CONCAT('%', @Search, '%')
                                  OR email_or_mobile LIKE CONCAT('%', @Search, '%'))
              AND (@Status = '' OR login_status = @Status)
              AND (@FromDt IS NULL OR login_time >= @FromDt)
              AND (@ToDt   IS NULL OR login_time <= @ToDt)
            ORDER BY login_time DESC
            LIMIT @PageSize OFFSET @Offset",
            new { Search = search ?? "", Status = status ?? "", FromDt = fromDt, ToDt = toDt, PageSize = pageSize, Offset = offset })).ToList();

        var totalCount = await connection.ExecuteScalarAsync<int>(@"
            SELECT COUNT(*)
            FROM login_audit_logs
            WHERE (@Search = '' OR member_name LIKE CONCAT('%', @Search, '%')
                                  OR email_or_mobile LIKE CONCAT('%', @Search, '%'))
              AND (@Status = '' OR login_status = @Status)
              AND (@FromDt IS NULL OR login_time >= @FromDt)
              AND (@ToDt   IS NULL OR login_time <= @ToDt)",
            new { Search = search ?? "", Status = status ?? "", FromDt = fromDt, ToDt = toDt });

        return (items, totalCount);
    }

    private string GenerateJwtToken(int memberId, string name, string email, List<string> roles, bool mustChangePassword = false)
    {
        var jwtSettings = _configuration.GetSection("JwtSettings");
        var secret = jwtSettings["Secret"]!;
        var issuer = jwtSettings["Issuer"];
        var audience = jwtSettings["Audience"];
        var expiryMinutes = int.Parse(jwtSettings["ExpiryMinutes"] ?? "480");

        var claims = new List<Claim>
        {
            new("memberId", memberId.ToString()),
            new("name", name),
            new("email", email),
            new("roles", string.Join(",", roles)),
            TokenFreshness.IssuedNow(),
            SignedOutSessions.NewSession()
        };
        if (mustChangePassword) claims.Add(new Claim(TemporaryPasswordGuard.Claim, "1"));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(expiryMinutes),
            signingCredentials: credentials
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private static void ValidatePasswordComplexity(string password)
    {
        if (password.Length < 8)
            throw new ArgumentException("Password must be at least 8 characters long.");
        if (!Regex.IsMatch(password, @"[A-Z]"))
            throw new ArgumentException("Password must contain at least one uppercase letter.");
        if (!Regex.IsMatch(password, @"[a-z]"))
            throw new ArgumentException("Password must contain at least one lowercase letter.");
        if (!Regex.IsMatch(password, @"[0-9]"))
            throw new ArgumentException("Password must contain at least one digit.");
        if (!Regex.IsMatch(password, @"[^a-zA-Z0-9]"))
            throw new ArgumentException("Password must contain at least one special character.");
    }
}
