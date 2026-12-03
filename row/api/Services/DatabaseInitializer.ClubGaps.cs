using Dapper;
using MySqlConnector;

namespace RotaryApi.Services;

public partial class DatabaseInitializer
{
    /// <summary>
    /// ClubRunner gaps (docs/plans/2026-12-03-clubrunner-gaps.md). Additive only.
    /// Participation points (ParticipationPointsService): one weights row per club, plus manual awards per Rotary year.
    /// Club calendar (UpcomingEventService): event types, templates, and series_id linking the events of one repeat.
    /// </summary>
    private static async Task EnsureClubGapTablesAsync(MySqlConnection connection)
    {
        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS participation_point_rules (
                fk_club_id INT PRIMARY KEY,
                meeting_points INT NOT NULL DEFAULT 1,
                duty_points INT NOT NULL DEFAULT 2,
                volunteer_points INT NOT NULL DEFAULT 2,
                service_hour_points INT NOT NULL DEFAULT 1,
                modified_by INT NULL,
                modified_at DATETIME NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS participation_point_awards (
                pk_award_id INT AUTO_INCREMENT PRIMARY KEY,
                fk_club_id INT NOT NULL,
                fk_year_id INT NOT NULL,
                fk_member_id INT NOT NULL,
                points INT NOT NULL,
                reason VARCHAR(200) NOT NULL,
                award_date DATE NOT NULL,
                created_by INT NOT NULL,
                created_at DATETIME NOT NULL,
                INDEX idx_ppa_club_year (fk_club_id, fk_year_id),
                INDEX idx_ppa_member (fk_member_id, fk_year_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS upcoming_event_types (
                pk_event_type_id INT AUTO_INCREMENT PRIMARY KEY,
                fk_club_id INT NOT NULL,
                name VARCHAR(60) NOT NULL,
                isdeleted TINYINT(1) NOT NULL DEFAULT 0,
                created_by INT NOT NULL,
                created_at DATETIME NOT NULL,
                INDEX idx_uet_club (fk_club_id, isdeleted)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        // start_time: the time of day the template's events start (the date is picked when an event is made from it).
        await connection.ExecuteAsync(@"
            CREATE TABLE IF NOT EXISTS upcoming_event_templates (
                pk_template_id INT AUTO_INCREMENT PRIMARY KEY,
                fk_club_id INT NOT NULL,
                name VARCHAR(100) NOT NULL,
                title VARCHAR(255) NOT NULL,
                description TEXT NULL,
                image_path VARCHAR(500) NULL,
                venue VARCHAR(500) NULL,
                registration_link VARCHAR(500) NULL,
                fk_event_type_id INT NULL,
                start_time TIME NULL,
                created_by INT NOT NULL,
                created_at DATETIME NOT NULL,
                INDEX idx_uetpl_club (fk_club_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        await AddColumnIfNotExists(connection, "upcoming_events", "fk_event_type_id", "INT NULL");
        // series_id = the id of the first event of a repeat; every event of the series carries it, the first included.
        await AddColumnIfNotExists(connection, "upcoming_events", "series_id", "INT NULL");
        await CreateIndexIfNotExists(connection, "upcoming_events", "idx_upcoming_events_series",
            "CREATE INDEX idx_upcoming_events_series ON upcoming_events (series_id)");
    }
}
