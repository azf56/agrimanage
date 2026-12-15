-- ==============================================================================
-- سامانه جامع مدیریت هوشمند باغات پسته (AgriManage Pistachio)
-- ساختار رسمی و استاندارد پایگاه داده MySQL / MariaDB برای هاست cPanel
-- موتور: InnoDB | کدگذاری: utf8mb4 | تطبیق: utf8mb4_unicode_ci
-- شناسه تمام جداول: VARCHAR(36) (سازگار با UUID آفلاین وب و اپلیکیشن موبایل)
-- ویژگی‌ها: Idempotent، کلیدهای خارجی واقعی، Soft Delete، فیلدهای ردیابی و CHECK
-- ==============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+00:00";

-- ------------------------------------------------------------------------------
-- ۱. جدول کاربران و سطوح دسترسی (users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(36) NOT NULL,
  `username` VARCHAR(100) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `role` ENUM('admin', 'operator', 'expert', 'farmer', 'lab') NOT NULL DEFAULT 'farmer',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_first_login` TINYINT(1) NOT NULL DEFAULT 0,
  `subscription_status` ENUM('active', 'expired', 'trial', 'none') NOT NULL DEFAULT 'none',
  `subscription_plan` VARCHAR(50) NULL DEFAULT NULL,
  `subscription_starts_at` DATETIME NULL DEFAULT NULL,
  `subscription_ends_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_is_active` (`is_active`),
  KEY `idx_users_subscription` (`subscription_status`, `subscription_ends_at`),
  KEY `idx_users_updated_at` (`updated_at`),
  KEY `idx_users_is_deleted` (`is_deleted`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۲. جدول مالکان و باغداران (owners)
-- ارتباط با کاربران یک‌طرفه از سمت مالک است (user_id یکتا)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `owners` (
  `id` VARCHAR(36) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `national_id` VARCHAR(20) NULL DEFAULT NULL,
  `mobile` VARCHAR(30) NOT NULL,
  `phone` VARCHAR(30) NULL DEFAULT NULL,
  `user_id` VARCHAR(36) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_owners_user_id` (`user_id`),
  UNIQUE KEY `uq_owners_mobile` (`mobile`),
  KEY `idx_owners_mobile` (`mobile`),
  KEY `idx_owners_national_id` (`national_id`),
  KEY `idx_owners_updated_at` (`updated_at`),
  KEY `idx_owners_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_owners_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۳. جدول منابع آب و چاه‌ها (water_sources)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `water_sources` (
  `id` VARCHAR(36) NOT NULL,
  `owner_id` VARCHAR(36) NULL DEFAULT NULL,
  `name` VARCHAR(150) NOT NULL,
  `well_depth` DECIMAL(8,2) NULL DEFAULT NULL,
  `flow_rate` VARCHAR(100) NULL DEFAULT NULL,
  `latitude` DECIMAL(10,7) NULL DEFAULT NULL,
  `longitude` DECIMAL(10,7) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_water_sources_owner_id` (`owner_id`),
  KEY `idx_water_sources_updated_at` (`updated_at`),
  KEY `idx_water_sources_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_water_sources_owner` FOREIGN KEY (`owner_id`) REFERENCES `owners` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_water_sources_well_depth` CHECK (`well_depth` IS NULL OR `well_depth` >= 0),
  CONSTRAINT `chk_water_sources_lat` CHECK (`latitude` IS NULL OR (`latitude` >= -90.0000000 AND `latitude` <= 90.0000000)),
  CONSTRAINT `chk_water_sources_lng` CHECK (`longitude` IS NULL OR (`longitude` >= -180.0000000 AND `longitude` <= 180.0000000))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۴. جدول آزمایش‌ها و آنالیزهای آب (water_analyses)
-- جداسازی جهت ثبت تاریخچه دوره‌ای آزمایش‌های EC, pH و SAR
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `water_analyses` (
  `id` VARCHAR(36) NOT NULL,
  `water_source_id` VARCHAR(36) NOT NULL,
  `analysis_date` DATE NULL DEFAULT NULL,
  `ec` DECIMAL(8,2) NULL DEFAULT NULL,
  `ph` DECIMAL(4,2) NULL DEFAULT NULL,
  `sar` DECIMAL(8,2) NULL DEFAULT NULL,
  `notes` TEXT NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_water_analyses_source_id` (`water_source_id`),
  KEY `idx_water_analyses_date` (`analysis_date`),
  KEY `idx_water_analyses_updated_at` (`updated_at`),
  KEY `idx_water_analyses_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_water_analyses_source` FOREIGN KEY (`water_source_id`) REFERENCES `water_sources` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_water_analyses_ec` CHECK (`ec` IS NULL OR `ec` >= 0),
  CONSTRAINT `chk_water_analyses_ph` CHECK (`ph` IS NULL OR (`ph` >= 0 AND `ph` <= 14.00)),
  CONSTRAINT `chk_water_analyses_sar` CHECK (`sar` IS NULL OR `sar` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۵. جدول قطعات و باغات پسته (lands)
-- شامل تمام فیلدهای Land در types.ts همراه نقشه‌های جغرافیایی
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `lands` (
  `id` VARCHAR(36) NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `title` VARCHAR(200) NULL DEFAULT NULL,
  `area_hectares` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `owner_id` VARCHAR(36) NOT NULL,
  `water_source_id` VARCHAR(36) NULL DEFAULT NULL,
  `pistachio_rootstock` VARCHAR(150) NOT NULL DEFAULT 'اکبری روی پایه بادامی',
  `planting_year` INT NULL DEFAULT NULL,
  `irrigation_system` VARCHAR(100) NOT NULL DEFAULT 'قطره‌ای تحت فشار',
  `irrigation_period` VARCHAR(100) NOT NULL DEFAULT '۲۴ روزه',
  `latitude` DECIMAL(10,7) NULL DEFAULT NULL,
  `longitude` DECIMAL(10,7) NULL DEFAULT NULL,
  `osm_url` VARCHAR(500) NULL DEFAULT NULL,
  `google_map_url` VARCHAR(500) NULL DEFAULT NULL,
  `location` VARCHAR(255) NULL DEFAULT NULL,
  `crop_type` VARCHAR(100) NULL DEFAULT 'پسته',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lands_owner_id` (`owner_id`),
  KEY `idx_lands_water_source_id` (`water_source_id`),
  KEY `idx_lands_updated_at` (`updated_at`),
  KEY `idx_lands_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_lands_owner` FOREIGN KEY (`owner_id`) REFERENCES `owners` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_lands_water_source` FOREIGN KEY (`water_source_id`) REFERENCES `water_sources` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_lands_area` CHECK (`area_hectares` >= 0),
  CONSTRAINT `chk_lands_lat` CHECK (`latitude` IS NULL OR (`latitude` >= -90.0000000 AND `latitude` <= 90.0000000)),
  CONSTRAINT `chk_lands_lng` CHECK (`longitude` IS NULL OR (`longitude` >= -180.0000000 AND `longitude` <= 180.0000000))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۶. جدول بازدیدها و پایش‌های کارشناسی باغات (visits)
-- شامل تمام فیلدهای پایش آفات، بیماری‌ها، ناهنجاری‌ها و داده‌های هواشناسی
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `visits` (
  `id` VARCHAR(36) NOT NULL,
  `land_id` VARCHAR(36) NOT NULL,
  `visit_date` DATE NOT NULL,
  `crop_year_status` VARCHAR(50) NULL DEFAULT NULL,
  `growth_stage` VARCHAR(100) NULL DEFAULT NULL,
  -- آفات حشره‌ای
  `psyllid` VARCHAR(100) NULL DEFAULT NULL,
  `psylla_density` VARCHAR(100) NULL DEFAULT NULL,
  `stinkbug_status` VARCHAR(100) NULL DEFAULT NULL,
  `twig_borer_status` VARCHAR(100) NULL DEFAULT NULL,
  `seed_wasp_status` VARCHAR(100) NULL DEFAULT NULL,
  `trunk_borer_status` VARCHAR(100) NULL DEFAULT NULL,
  `leopard_moth_status` VARCHAR(100) NULL DEFAULT NULL,
  `carob_moth_status` VARCHAR(100) NULL DEFAULT NULL,
  `scale_insect_status` VARCHAR(100) NULL DEFAULT NULL,
  `gall_aphid_status` VARCHAR(100) NULL DEFAULT NULL,
  `aphid_status` VARCHAR(100) NULL DEFAULT NULL,
  `leafminer_status` VARCHAR(100) NULL DEFAULT NULL,
  `other_pests` TEXT NULL DEFAULT NULL,
  -- کنه‌ها
  `spider_mite_status` VARCHAR(100) NULL DEFAULT NULL,
  `other_folivorous_mites_status` VARCHAR(100) NULL DEFAULT NULL,
  `mite_status` VARCHAR(100) NULL DEFAULT NULL,
  -- بیماری‌های قارچی
  `verticillium_status` VARCHAR(100) NULL DEFAULT NULL,
  `gummosis` VARCHAR(100) NULL DEFAULT NULL,
  `dieback` VARCHAR(100) NULL DEFAULT NULL,
  `alternaria_status` VARCHAR(100) NULL DEFAULT NULL,
  `aspergillus_status` VARCHAR(100) NULL DEFAULT NULL,
  `septoria_status` VARCHAR(100) NULL DEFAULT NULL,
  `armillaria_status` VARCHAR(100) NULL DEFAULT NULL,
  `powdery_mildew_status` VARCHAR(100) NULL DEFAULT NULL,
  `botrytis_status` VARCHAR(100) NULL DEFAULT NULL,
  `root_rot_status` VARCHAR(100) NULL DEFAULT NULL,
  -- بیماری‌های باکتریایی
  `bacterial_blight_status` VARCHAR(100) NULL DEFAULT NULL,
  `crown_gall_status` VARCHAR(100) NULL DEFAULT NULL,
  `canker_status` VARCHAR(100) NULL DEFAULT NULL,
  -- فیتوپلاسما، ویروس و نماتد
  `witches_broom_status` VARCHAR(100) NULL DEFAULT NULL,
  `root_knot_nematode_status` VARCHAR(100) NULL DEFAULT NULL,
  -- عوارض و ناهنجاری‌های غیرزنده
  `salinity_injury` VARCHAR(100) NULL DEFAULT NULL,
  `spring_frost_status` VARCHAR(100) NULL DEFAULT NULL,
  `blanking_and_non_splitting_status` VARCHAR(100) NULL DEFAULT NULL,
  `zinc_boron_deficiency_status` VARCHAR(100) NULL DEFAULT NULL,
  `sunburn_status` VARCHAR(100) NULL DEFAULT NULL,
  `wind_damage` VARCHAR(100) NULL DEFAULT NULL,
  -- وضعیت درخت
  `tree_vigor` VARCHAR(100) NULL DEFAULT NULL,
  `fruit_load` VARCHAR(100) NULL DEFAULT NULL,
  `early_splitting` VARCHAR(100) NULL DEFAULT NULL,
  `blanking_rate` VARCHAR(100) NULL DEFAULT NULL,
  -- تغذیه، علف هرز و آبیاری
  `irrigation_status` VARCHAR(100) NULL DEFAULT NULL,
  `soil_moisture` VARCHAR(100) NULL DEFAULT NULL,
  `nutrient_deficiency` TEXT NULL DEFAULT NULL,
  `weed_status` VARCHAR(100) NULL DEFAULT NULL,
  -- اطلاعات هواشناسی در زمان بازدید
  `temperature` DECIMAL(5,2) NULL DEFAULT NULL,
  `humidity` DECIMAL(5,2) NULL DEFAULT NULL,
  `wind_speed` DECIMAL(5,2) NULL DEFAULT NULL,
  `weather_condition` VARCHAR(100) NULL DEFAULT NULL,
  -- تکمیلی و مدیریتی
  `visit_duration_min` INT NULL DEFAULT NULL,
  `photos_taken` INT NOT NULL DEFAULT 0,
  `ipm_applied` TEXT NULL DEFAULT NULL,
  `lab_sample_taken` TINYINT(1) NOT NULL DEFAULT 0,
  `next_visit_date` DATE NULL DEFAULT NULL,
  `private_note` TEXT NULL DEFAULT NULL,
  `expert_recommendation` TEXT NULL DEFAULT NULL,
  `is_approved` TINYINT(1) NOT NULL DEFAULT 0,
  `converted_to_task_id` VARCHAR(36) NULL DEFAULT NULL,
  `converted_at` DATETIME NULL DEFAULT NULL,
  `created_offline` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_visits_land_id` (`land_id`),
  KEY `idx_visits_visit_date` (`visit_date`),
  KEY `idx_visits_is_approved` (`is_approved`),
  KEY `idx_visits_updated_at` (`updated_at`),
  KEY `idx_visits_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_visits_land` FOREIGN KEY (`land_id`) REFERENCES `lands` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۷. جدول تصاویر بازدیدها (visit_photos)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `visit_photos` (
  `id` VARCHAR(36) NOT NULL,
  `visit_id` VARCHAR(36) NOT NULL,
  `file_path` VARCHAR(500) NOT NULL,
  `caption` VARCHAR(255) NULL DEFAULT NULL,
  `taken_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_visit_photos_visit_id` (`visit_id`),
  KEY `idx_visit_photos_updated_at` (`updated_at`),
  KEY `idx_visit_photos_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_visit_photos_visit` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۸. جدول آزمایش‌های تخصصی خاک و برگ (lab_analyses)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `lab_analyses` (
  `id` VARCHAR(36) NOT NULL,
  `land_id` VARCHAR(36) NOT NULL,
  `water_source_id` VARCHAR(36) NULL DEFAULT NULL,
  `analysis_date` DATE NOT NULL,
  `sample_depth` VARCHAR(80) NULL DEFAULT NULL,
  `lab_name` VARCHAR(150) NULL DEFAULT NULL,
  `test_types` JSON NULL DEFAULT NULL,
  `selected_params` JSON NULL DEFAULT NULL,
  `water_values` JSON NULL DEFAULT NULL,
  `soil_values` JSON NULL DEFAULT NULL,
  `leaf_values` JSON NULL DEFAULT NULL,
  -- آنالیز خاک
  `soil_ec` DECIMAL(8,2) NULL DEFAULT NULL,
  `soil_ph` DECIMAL(4,2) NULL DEFAULT NULL,
  `soil_texture` VARCHAR(100) NULL DEFAULT NULL,
  `soil_tnv` DECIMAL(6,2) NULL DEFAULT NULL,
  `soil_oc` DECIMAL(6,2) NULL DEFAULT NULL,
  `soil_sar` DECIMAL(8,2) NULL DEFAULT NULL,
  -- آنالیز برگ
  `leaf_n` DECIMAL(6,2) NULL DEFAULT NULL,
  `leaf_p` DECIMAL(6,2) NULL DEFAULT NULL,
  `leaf_ref_k` DECIMAL(6,2) NULL DEFAULT NULL,
  `leaf_fe` DECIMAL(8,2) NULL DEFAULT NULL,
  `leaf_zn` DECIMAL(8,2) NULL DEFAULT NULL,
  `leaf_b` DECIMAL(8,2) NULL DEFAULT NULL,
  `leaf_interpretation` TEXT NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lab_analyses_land_id` (`land_id`),
  KEY `idx_lab_analyses_date` (`analysis_date`),
  KEY `idx_lab_analyses_updated_at` (`updated_at`),
  KEY `idx_lab_analyses_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_lab_analyses_land` FOREIGN KEY (`land_id`) REFERENCES `lands` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_lab_soil_ec` CHECK (`soil_ec` IS NULL OR `soil_ec` >= 0),
  CONSTRAINT `chk_lab_soil_ph` CHECK (`soil_ph` IS NULL OR (`soil_ph` >= 0 AND `soil_ph` <= 14.00)),
  CONSTRAINT `chk_lab_soil_sar` CHECK (`soil_sar` IS NULL OR `soil_sar` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۹. جدول فایل‌ها و ضمائم آزمایشگاه (lab_attachments)
-- ذخیره فایل‌های PDF و تصویر روی سرور دیسک به جای دیتابیس
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `lab_attachments` (
  `id` VARCHAR(36) NOT NULL,
  `lab_analysis_id` VARCHAR(36) NOT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(100) NOT NULL,
  `file_path` VARCHAR(500) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lab_attachments_analysis_id` (`lab_analysis_id`),
  KEY `idx_lab_attachments_updated_at` (`updated_at`),
  KEY `idx_lab_attachments_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_lab_attachments_analysis` FOREIGN KEY (`lab_analysis_id`) REFERENCES `lab_analyses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۰. جدول وظایف و دستورالعمل‌های باغبانی (tasks)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tasks` (
  `id` VARCHAR(36) NOT NULL,
  `land_id` VARCHAR(36) NOT NULL,
  `visit_id` VARCHAR(36) NULL DEFAULT NULL,
  `source_recommendation` TEXT NULL DEFAULT NULL,
  `visit_date` DATE NULL DEFAULT NULL,
  `category` ENUM('pest_control', 'nutrition', 'agronomy') NOT NULL,
  `operation_type` VARCHAR(40) NULL DEFAULT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL DEFAULT NULL,
  `due_date` DATE NULL DEFAULT NULL,
  `created_by` VARCHAR(36) NOT NULL,
  `created_by_name` VARCHAR(150) NULL DEFAULT NULL,
  `farmer_done` TINYINT(1) NOT NULL DEFAULT 0,
  `farmer_done_at` DATETIME NULL DEFAULT NULL,
  `farmer_note` TEXT NULL DEFAULT NULL,
  `is_confirmed` TINYINT(1) NOT NULL DEFAULT 0,
  `confirmed_by` VARCHAR(36) NULL DEFAULT NULL,
  `confirmed_by_name` VARCHAR(150) NULL DEFAULT NULL,
  `confirmed_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_tasks_land_id` (`land_id`),
  KEY `idx_tasks_visit_id` (`visit_id`),
  KEY `idx_tasks_farmer_done` (`farmer_done`),
  KEY `idx_tasks_updated_at` (`updated_at`),
  KEY `idx_tasks_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_tasks_land` FOREIGN KEY (`land_id`) REFERENCES `lands` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_tasks_visit` FOREIGN KEY (`visit_id`) REFERENCES `visits` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۱. جدول پیام‌ها و مکاتبات (messages)
-- شامل مسیر تصویر پیوست و تاریخچه DATETIME
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `messages` (
  `id` VARCHAR(36) NOT NULL,
  `owner_id` VARCHAR(36) NOT NULL,
  `sender_role` ENUM('admin', 'operator', 'expert', 'farmer', 'lab') NOT NULL,
  `sender_id` VARCHAR(36) NOT NULL,
  `sender_name` VARCHAR(150) NULL DEFAULT NULL,
  `text` TEXT NULL DEFAULT NULL,
  `image_path` VARCHAR(500) NULL DEFAULT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_messages_owner_id` (`owner_id`),
  KEY `idx_messages_sender_id` (`sender_id`),
  KEY `idx_messages_is_read` (`is_read`),
  KEY `idx_messages_created_at` (`created_at`),
  KEY `idx_messages_updated_at` (`updated_at`),
  KEY `idx_messages_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_messages_owner` FOREIGN KEY (`owner_id`) REFERENCES `owners` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۲. جدول جداول پایه و واژگان تخصصی (lookups)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `lookups` (
  `id` VARCHAR(36) NOT NULL,
  `category` VARCHAR(60) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `code` VARCHAR(60) NULL DEFAULT NULL,
  `scientific_name` VARCHAR(200) NULL DEFAULT NULL,
  `description` TEXT NULL DEFAULT NULL,
  `recommended_stage` VARCHAR(100) NULL DEFAULT NULL,
  `tag` VARCHAR(100) NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lookups_category` (`category`),
  KEY `idx_lookups_is_active` (`is_active`),
  KEY `idx_lookups_sort_order` (`sort_order`),
  KEY `idx_lookups_updated_at` (`updated_at`),
  KEY `idx_lookups_is_deleted` (`is_deleted`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۳. جدول انواع عملیات باغبانی (op_types)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `op_types` (
  `id` VARCHAR(36) NOT NULL,
  `label` VARCHAR(150) NOT NULL,
  `category` ENUM('material-based', 'labor-based') NOT NULL,
  `icon_name` VARCHAR(60) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_op_types_category` (`category`),
  KEY `idx_op_types_updated_at` (`updated_at`),
  KEY `idx_op_types_is_deleted` (`is_deleted`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۴. جدول ثبت عملیات و هزینه‌های اجرایی باغ (operations)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `operations` (
  `id` VARCHAR(36) NOT NULL,
  `land_id` VARCHAR(36) NOT NULL,
  `date` DATE NOT NULL,
  `type_id` VARCHAR(36) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL DEFAULT NULL,
  `materials_used` TEXT NULL DEFAULT NULL,
  `cost` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_operations_land_id` (`land_id`),
  KEY `idx_operations_date` (`date`),
  KEY `idx_operations_type_id` (`type_id`),
  KEY `idx_operations_updated_at` (`updated_at`),
  KEY `idx_operations_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_operations_land` FOREIGN KEY (`land_id`) REFERENCES `lands` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_operations_cost` CHECK (`cost` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۵. جدول محصولات بازار و نهاده‌ها (market_products)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `market_products` (
  `id` VARCHAR(36) NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `type_id` VARCHAR(36) NOT NULL,
  `brand` VARCHAR(150) NULL DEFAULT NULL,
  `description` TEXT NULL DEFAULT NULL,
  `usage_guide` TEXT NULL DEFAULT NULL,
  `source` ENUM('manual', 'ai') NOT NULL DEFAULT 'manual',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_market_products_type_id` (`type_id`),
  KEY `idx_market_products_updated_at` (`updated_at`),
  KEY `idx_market_products_is_deleted` (`is_deleted`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۶. جدول مشاوره‌ها و تصاویر ارسالی کلینیک گیاه‌پزشکی (consultations)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `consultations` (
  `id` VARCHAR(36) NOT NULL,
  `farmer_id` VARCHAR(36) NOT NULL,
  `land_id` VARCHAR(36) NULL DEFAULT NULL,
  `image_url` VARCHAR(500) NULL DEFAULT NULL,
  `message` TEXT NOT NULL,
  `ai_preliminary_analysis` TEXT NULL DEFAULT NULL,
  `expert_response` TEXT NULL DEFAULT NULL,
  `status` ENUM('pending', 'responded') NOT NULL DEFAULT 'pending',
  `consultation_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_consultations_farmer_id` (`farmer_id`),
  KEY `idx_consultations_land_id` (`land_id`),
  KEY `idx_consultations_status` (`status`),
  KEY `idx_consultations_updated_at` (`updated_at`),
  KEY `idx_consultations_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_consultations_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `owners` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_consultations_land` FOREIGN KEY (`land_id`) REFERENCES `lands` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۷. جدول تنظیمات سیستمی و هوش مصنوعی (app_settings)
-- کلیدهای حساس و API Keys در متغیرهای محیطی باقی می‌مانند
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `app_settings` (
  `key_name` VARCHAR(100) NOT NULL,
  `value_text` LONGTEXT NULL DEFAULT NULL,
  `description` VARCHAR(255) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`key_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۸. جدول توکن‌های نشست و احراز هویت (auth_tokens)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `auth_tokens` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) NOT NULL,
  `token_hash` VARCHAR(255) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `revoked` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_auth_tokens_user_id` (`user_id`),
  KEY `idx_auth_tokens_token_hash` (`token_hash`),
  KEY `idx_auth_tokens_expires_at` (`expires_at`),
  KEY `idx_auth_tokens_updated_at` (`updated_at`),
  KEY `idx_auth_tokens_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_auth_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۱۹. جدول تاریخچه لاگ‌های همگام‌سازی آفلاین و دلتا (sync_logs)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sync_logs` (
  `id` VARCHAR(36) NOT NULL,
  `device_id` VARCHAR(100) NOT NULL,
  `user_id` VARCHAR(36) NULL DEFAULT NULL,
  `action` VARCHAR(50) NOT NULL,
  `table_name` VARCHAR(50) NOT NULL,
  `record_id` VARCHAR(36) NOT NULL,
  `status` VARCHAR(30) NOT NULL,
  `details` TEXT NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sync_logs_device_id` (`device_id`),
  KEY `idx_sync_logs_table_record` (`table_name`, `record_id`),
  KEY `idx_sync_logs_status` (`status`),
  KEY `idx_sync_logs_created_at` (`created_at`),
  KEY `idx_sync_logs_updated_at` (`updated_at`),
  KEY `idx_sync_logs_is_deleted` (`is_deleted`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۲۰. جدول سفارشات فروشگاه نهاده‌ها (store_orders)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `store_orders` (
  `id` VARCHAR(36) NOT NULL,
  `store_order_id` VARCHAR(100) NOT NULL,
  `invoice_number` VARCHAR(100) NULL DEFAULT NULL,
  `owner_id` VARCHAR(36) NOT NULL,
  `land_id` VARCHAR(36) NULL DEFAULT NULL,
  `total_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `currency` VARCHAR(20) NOT NULL DEFAULT 'IRT',
  `status` VARCHAR(50) NOT NULL DEFAULT 'completed',
  `raw_signature_ok` TINYINT(1) NOT NULL DEFAULT 1,
  `received_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_store_orders_store_order_id` (`store_order_id`),
  KEY `idx_store_orders_owner_id` (`owner_id`),
  KEY `idx_store_orders_land_id` (`land_id`),
  KEY `idx_store_orders_received_at` (`received_at`),
  KEY `idx_store_orders_updated_at` (`updated_at`),
  KEY `idx_store_orders_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_store_orders_owner` FOREIGN KEY (`owner_id`) REFERENCES `owners` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_store_orders_land` FOREIGN KEY (`land_id`) REFERENCES `lands` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۲۱. جدول اقلام سفارشات فروشگاه و اتصال به وظیفه (store_order_items)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `store_order_items` (
  `id` VARCHAR(36) NOT NULL,
  `order_id` VARCHAR(36) NOT NULL,
  `product_id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `quantity` DECIMAL(10,2) NOT NULL DEFAULT 1.00,
  `unit` VARCHAR(50) NOT NULL DEFAULT 'عدد',
  `unit_price` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `task_id` VARCHAR(36) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_store_order_items_order_id` (`order_id`),
  KEY `idx_store_order_items_task_id` (`task_id`),
  KEY `idx_store_order_items_product_id` (`product_id`),
  KEY `idx_store_order_items_updated_at` (`updated_at`),
  KEY `idx_store_order_items_is_deleted` (`is_deleted`),
  CONSTRAINT `fk_store_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `store_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_store_order_items_task` FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۲۲. جدول کش کاتالوگ فروشگاه با انقضا (store_products_cache)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `store_products_cache` (
  `product_id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(200) NOT NULL,
  `price` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `stock` INT NOT NULL DEFAULT 0,
  `synced_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`product_id`),
  KEY `idx_store_products_synced_at` (`synced_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- ۲۳. جدول لاگ ممیزی و امنیتی درخواست‌های یکپارچه‌سازی (integration_audit_log)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `integration_audit_log` (
  `id` VARCHAR(36) NOT NULL,
  `endpoint` VARCHAR(100) NOT NULL,
  `ip` VARCHAR(60) NOT NULL,
  `status_code` INT NOT NULL,
  `owner_id` VARCHAR(36) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_integration_audit_endpoint` (`endpoint`),
  KEY `idx_integration_audit_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- درج داده‌های اولیه (Idempotent Seeds)
-- کاربران پیش‌فرض با هش رمز عبور bcrypt (رمز اولیه: 123)
-- ------------------------------------------------------------------------------
INSERT INTO `users` (`id`, `username`, `password_hash`, `name`, `role`, `is_active`, `is_first_login`, `subscription_status`, `subscription_plan`, `subscription_starts_at`, `subscription_ends_at`) VALUES
('1', 'admin', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'مدیر کل سامانه باغات پسته', 'admin', 1, 0, 'active', 'annual', NOW(), DATE_ADD(NOW(), INTERVAL 365 DAY)),
('2', 'operator1', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'مهندس رمضانی (اپراتور سامانه)', 'operator', 1, 0, 'active', 'quarterly', NOW(), DATE_ADD(NOW(), INTERVAL 90 DAY)),
('3', 'expert1', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'دکتر کریمی (متخصص گیاه‌پزشکی پسته)', 'expert', 1, 0, 'active', 'annual', NOW(), DATE_ADD(NOW(), INTERVAL 365 DAY)),
('101', '09131234567', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'حاج علی رضایی', 'farmer', 1, 0, 'trial', 'trial', NOW(), DATE_ADD(NOW(), INTERVAL 14 DAY)),
('102', '09129876543', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'مهندس محمد حسینی', 'farmer', 1, 0, 'trial', 'trial', NOW(), DATE_ADD(NOW(), INTERVAL 14 DAY)),
('103', '09133445566', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'محمدرضا سلطانی', 'farmer', 1, 0, 'trial', 'trial', NOW(), DATE_ADD(NOW(), INTERVAL 14 DAY))
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `role` = VALUES(`role`);

-- تنظیمات اولیه هوش مصنوعی و کلینیک
INSERT INTO `app_settings` (`key_name`, `value_text`, `description`) VALUES
('ai_enabled', 'true', 'فعال‌سازی دستیار هوشمند و کلینیک گیاه‌پزشکی'),
('lab_extraction_enabled', 'true', 'استخراج خودکار نتایج برگ و خاک از تصویر'),
('provider', 'local_smart', 'موتور هوش مصنوعی (local_smart یا gemini)'),
('clinic_advisor_enabled', 'true', 'تحلیل هوشمند تصویر برگ و میوه پسته'),
('store_api_url', 'https://shop.avinia.ir', 'آدرس API فروشگاه نهاده‌های کشاورزی'),
('auto_sync_orders', 'true', 'همگام‌سازی خودکار سفارش‌های تسویه شده با هزینه‌ها'),
('last_sync_at', '', 'زمان آخرین همگام‌سازی کاتالوگ و سفارش‌ها')
ON DUPLICATE KEY UPDATE `value_text` = VALUES(`value_text`);

SET FOREIGN_KEY_CHECKS = 1;
