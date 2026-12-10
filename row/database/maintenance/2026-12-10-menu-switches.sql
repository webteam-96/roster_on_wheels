-- Super Admin switches for the club and district admin side menus (api/Controllers/MenuSwitchesController.cs).
-- Additive; the API also creates this table on first use. Undo: 2026-12-10-menu-switches-down.sql.
CREATE TABLE IF NOT EXISTS menu_switches (
    menu VARCHAR(20) NOT NULL,
    path VARCHAR(191) NOT NULL,
    visible TINYINT(1) NOT NULL,
    modified_by INT NULL,
    modified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (menu, path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
