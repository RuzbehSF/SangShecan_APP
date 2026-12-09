use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![Migration {
        version: 1,
        description: "create_phase1_traceability_tables",
        sql: r#"
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS pour_sessions (
                id TEXT PRIMARY KEY NOT NULL,
                project_id TEXT NOT NULL,
                legacy_assignment_id TEXT,
                order_id TEXT,
                order_number TEXT,
                pour_date TEXT NOT NULL,
                pour_date_jalali TEXT,
                scheduled_time TEXT,
                technician_arrival_at TEXT,
                pouring_start_at TEXT,
                pouring_end_at TEXT,
                placement_location TEXT NOT NULL,
                structural_element TEXT NOT NULL,
                floor_or_level TEXT,
                concrete_grade TEXT NOT NULL,
                concrete_type TEXT NOT NULL,
                mix_design_id TEXT,
                target_slump_mm TEXT,
                slump_min_mm TEXT,
                slump_max_mm TEXT,
                max_aggregate_size_mm TEXT,
                required_volume_m3 TEXT,
                pump_type TEXT,
                pump_line_length_meters TEXT,
                delivery_method TEXT,
                technician_user_id TEXT NOT NULL,
                spec_profile_id TEXT,
                spec_snapshot_json TEXT NOT NULL,
                workflow_status TEXT NOT NULL,
                checklist_pre_pour_json TEXT NOT NULL,
                equipment_checklist_json TEXT NOT NULL,
                notes TEXT,
                created_by_user_id TEXT NOT NULL,
                created_by_name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_by_user_id TEXT NOT NULL,
                updated_by_name TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                sync_state TEXT NOT NULL,
                local_version INTEGER NOT NULL DEFAULT 1,
                server_version INTEGER,
                idempotency_key TEXT NOT NULL UNIQUE,
                last_sync_attempt_at TEXT,
                synced_at TEXT,
                last_error TEXT
            );

            CREATE TABLE IF NOT EXISTS truck_deliveries (
                id TEXT PRIMARY KEY NOT NULL,
                pour_session_id TEXT NOT NULL,
                order_id TEXT,
                legacy_truck_check_id TEXT,
                sequence_in_pour INTEGER NOT NULL,
                plate_number TEXT NOT NULL,
                truck_number TEXT,
                mixer_identifier TEXT,
                driver_name TEXT,
                ticket_number TEXT,
                ticket_missing_reason TEXT,
                batch_plant_id TEXT,
                production_batch_id TEXT,
                mix_design_id TEXT,
                concrete_grade TEXT,
                concrete_type TEXT,
                cement_type TEXT,
                production_date TEXT,
                delivered_volume_m3 TEXT,
                target_slump_mm TEXT,
                plant_loading_at TEXT,
                plant_departure_at TEXT,
                site_arrival_at TEXT,
                discharge_start_at TEXT,
                discharge_end_at TEXT,
                discrepancies_json TEXT NOT NULL DEFAULT '[]',
                compliance_status TEXT NOT NULL,
                rejection_reason TEXT,
                notes TEXT,
                created_by_user_id TEXT NOT NULL,
                created_by_name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_by_user_id TEXT NOT NULL,
                updated_by_name TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                sync_state TEXT NOT NULL,
                local_version INTEGER NOT NULL DEFAULT 1,
                server_version INTEGER,
                idempotency_key TEXT NOT NULL UNIQUE,
                last_sync_attempt_at TEXT,
                synced_at TEXT,
                last_error TEXT,
                FOREIGN KEY (pour_session_id) REFERENCES pour_sessions(id) ON DELETE RESTRICT
            );

            CREATE INDEX IF NOT EXISTS idx_truck_deliveries_pour
                ON truck_deliveries(pour_session_id, sequence_in_pour);
            CREATE INDEX IF NOT EXISTS idx_truck_deliveries_plate
                ON truck_deliveries(pour_session_id, plate_number);

            CREATE TABLE IF NOT EXISTS sampling_events (
                id TEXT PRIMARY KEY NOT NULL,
                project_id TEXT NOT NULL,
                pour_session_id TEXT NOT NULL,
                truck_delivery_id TEXT NOT NULL,
                order_id TEXT,
                legacy_sample_id TEXT,
                sample_group_code TEXT NOT NULL,
                ticket_number_snapshot TEXT,
                batch_plant_id TEXT,
                mix_design_id TEXT,
                concrete_grade_snapshot TEXT,
                sampled_at TEXT NOT NULL,
                sampling_location TEXT,
                structural_element TEXT,
                sampling_method TEXT,
                technician_user_id TEXT NOT NULL,
                weather_condition TEXT,
                ambient_temp_c TEXT,
                curing_type TEXT NOT NULL,
                initial_curing_location TEXT,
                placed_on_level_surface INTEGER NOT NULL DEFAULT 1,
                protected_under_nylon INTEGER NOT NULL DEFAULT 1,
                with_supervision_lab INTEGER NOT NULL DEFAULT 1,
                is_pre_addition_witness_sample INTEGER NOT NULL DEFAULT 0,
                supervision_lab_error_observed INTEGER NOT NULL DEFAULT 0,
                supervision_lab_error_notified_rep INTEGER NOT NULL DEFAULT 0,
                supervision_lab_error_note TEXT,
                needs_manual_verification INTEGER NOT NULL DEFAULT 0,
                verification_note TEXT,
                attachment_ids_json TEXT NOT NULL DEFAULT '[]',
                notes TEXT,
                created_by_user_id TEXT NOT NULL,
                created_by_name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_by_user_id TEXT NOT NULL,
                updated_by_name TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                sync_state TEXT NOT NULL,
                local_version INTEGER NOT NULL DEFAULT 1,
                server_version INTEGER,
                idempotency_key TEXT NOT NULL UNIQUE,
                last_sync_attempt_at TEXT,
                synced_at TEXT,
                last_error TEXT,
                FOREIGN KEY (pour_session_id) REFERENCES pour_sessions(id) ON DELETE RESTRICT,
                FOREIGN KEY (truck_delivery_id) REFERENCES truck_deliveries(id) ON DELETE RESTRICT
            );

            CREATE INDEX IF NOT EXISTS idx_sampling_events_pour
                ON sampling_events(pour_session_id);
            CREATE INDEX IF NOT EXISTS idx_sampling_events_delivery
                ON sampling_events(truck_delivery_id);

            CREATE TABLE IF NOT EXISTS legacy_migration_log (
                source_key TEXT PRIMARY KEY NOT NULL,
                entity_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                needs_manual_verification INTEGER NOT NULL DEFAULT 0,
                note TEXT,
                migrated_at TEXT NOT NULL
            );
        "#,
        kind: MigrationKind::Up,
    }, Migration {
        version: 2,
        description: "create_scanned_documents_ocr_queue",
        sql: r#"
            CREATE TABLE IF NOT EXISTS scanned_documents (
                id TEXT PRIMARY KEY NOT NULL,
                doc_type TEXT NOT NULL,
                order_id TEXT,
                site_assignment_id TEXT,
                file_path TEXT NOT NULL,
                mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
                file_size_bytes INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'QUEUED',
                retry_count INTEGER NOT NULL DEFAULT 0,
                last_error_code TEXT,
                last_error_message TEXT,
                extracted_json TEXT,
                applied_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_scanned_documents_status
                ON scanned_documents(status, created_at);

            CREATE INDEX IF NOT EXISTS idx_scanned_documents_order
                ON scanned_documents(order_id, doc_type);
        "#,
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:sangshecan_qc.db", migrations)
                .build(),
        )
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
