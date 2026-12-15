-- ==============================================================================
-- سامانه جامع مدیریت هوشمند باغات پسته (AgriManage Pistachio)
-- ساختار کامل پایگاه داده PostgreSQL جهت اجرا در cPanel (phpPgAdmin / psql)
-- پایگاه داده هدف: mjzgukzg_agrimanage | هاست: localhost | پورت: 5432
-- ویژگی‌ها: Idempotent، پشتیبانی کامل از UTF-8 فارسی، Soft Delete، Version و Delta Sync
-- ==============================================================================

BEGIN;

-- تابع مشترک به‌روزرسانی خودکار ستون updated_at
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE p.proname = 'set_updated_at'
      AND n.nspname = current_schema()
  ) THEN
    CREATE FUNCTION set_updated_at()
    RETURNS TRIGGER AS $func$
    BEGIN
      NEW.updated_at = NOW();
      RETURN NEW;
    END;
    $func$ LANGUAGE plpgsql;
  END IF;
EXCEPTION
  WHEN unique_violation OR duplicate_function THEN
    NULL;
END;
$$;

-- --------------------------------------------------------
-- ۱. جدول کاربران و احراز هویت (users)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(150) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'farmer' CHECK (role IN ('admin', 'operator', 'expert', 'farmer', 'lab')),
  owner_id VARCHAR(36) DEFAULT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_first_login BOOLEAN NOT NULL DEFAULT FALSE,
  subscription_status VARCHAR(20) NOT NULL DEFAULT 'none' CHECK (subscription_status IN ('active', 'expired', 'trial', 'none')),
  subscription_plan VARCHAR(50) DEFAULT NULL,
  subscription_starts_at TIMESTAMPTZ DEFAULT NULL,
  subscription_ends_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);
CREATE INDEX IF NOT EXISTS idx_users_updated_at ON users (updated_at);
CREATE INDEX IF NOT EXISTS idx_users_is_deleted ON users (is_deleted);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- درج کاربران اولیه سامانه (هش bcrypt رمز پیش‌فرض 123 — در اولین ورود قابل تغییر است)
INSERT INTO users (id, username, password, name, role, owner_id, subscription_status, subscription_plan, subscription_starts_at, subscription_ends_at) VALUES
('1', 'admin', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'مدیر کل سامانه باغات پسته', 'admin', NULL, 'active', 'annual', NOW(), NOW() + INTERVAL '365 days'),
('2', 'operator1', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'مهندس رمضانی (اپراتور سامانه)', 'operator', NULL, 'active', 'quarterly', NOW(), NOW() + INTERVAL '90 days'),
('3', 'expert1', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'دکتر کریمی (متخصص گیاه‌پزشکی پسته)', 'expert', NULL, 'active', 'annual', NOW(), NOW() + INTERVAL '365 days'),
('101', '09131234567', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'حاج علی رضایی', 'farmer', '1', 'trial', 'trial', NOW(), NOW() + INTERVAL '14 days'),
('102', '09129876543', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'مهندس محمد حسینی', 'farmer', '2', 'trial', 'trial', NOW(), NOW() + INTERVAL '14 days'),
('103', '09133445566', '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm', 'محمدرضا سلطانی', 'farmer', '3', 'trial', 'trial', NOW(), NOW() + INTERVAL '14 days')
ON CONFLICT DO NOTHING;

-- --------------------------------------------------------
-- ۲. جدول مالکان و باغداران (owners)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS owners (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  national_id VARCHAR(20) DEFAULT NULL,
  mobile VARCHAR(30) NOT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  user_id VARCHAR(36) DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_owners_mobile ON owners (mobile);
CREATE INDEX IF NOT EXISTS idx_owners_national_id ON owners (national_id);
CREATE INDEX IF NOT EXISTS idx_owners_updated_at ON owners (updated_at);
CREATE INDEX IF NOT EXISTS idx_owners_is_deleted ON owners (is_deleted);

DROP TRIGGER IF EXISTS trg_owners_updated_at ON owners;
CREATE TRIGGER trg_owners_updated_at
BEFORE UPDATE ON owners
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۳. جدول منابع آب و چاه‌ها (water_sources)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS water_sources (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  well_depth NUMERIC(8,2) DEFAULT NULL,
  flow_rate VARCHAR(100) DEFAULT NULL,
  water_ec VARCHAR(30) DEFAULT NULL,
  water_ph VARCHAR(30) DEFAULT NULL,
  water_sar VARCHAR(30) DEFAULT NULL,
  latitude NUMERIC(10,7) DEFAULT NULL,
  longitude NUMERIC(10,7) DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_water_sources_updated_at ON water_sources (updated_at);
CREATE INDEX IF NOT EXISTS idx_water_sources_is_deleted ON water_sources (is_deleted);

DROP TRIGGER IF EXISTS trg_water_sources_updated_at ON water_sources;
CREATE TRIGGER trg_water_sources_updated_at
BEFORE UPDATE ON water_sources
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۴. جدول قطعات و باغات پسته (lands)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS lands (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  title VARCHAR(200) DEFAULT NULL,
  area_hectares NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  owner_id VARCHAR(36) NOT NULL,
  water_source_id VARCHAR(36) DEFAULT NULL,
  pistachio_rootstock VARCHAR(150) NOT NULL DEFAULT 'اکبری روی پایه بادامی',
  planting_year INTEGER DEFAULT 1385,
  irrigation_system VARCHAR(100) NOT NULL DEFAULT 'قطره‌ای تحت فشار',
  irrigation_period VARCHAR(60) NOT NULL DEFAULT '۲۴ روزه',
  latitude NUMERIC(10,7) DEFAULT NULL,
  longitude NUMERIC(10,7) DEFAULT NULL,
  osm_url VARCHAR(500) DEFAULT NULL,
  google_map_url VARCHAR(500) DEFAULT NULL,
  location VARCHAR(255) DEFAULT NULL,
  crop_type VARCHAR(100) DEFAULT 'پسته',
  prior_history JSONB DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_lands_owner_id ON lands (owner_id);
CREATE INDEX IF NOT EXISTS idx_lands_water_source_id ON lands (water_source_id);
CREATE INDEX IF NOT EXISTS idx_lands_updated_at ON lands (updated_at);
CREATE INDEX IF NOT EXISTS idx_lands_is_deleted ON lands (is_deleted);

DROP TRIGGER IF EXISTS trg_lands_updated_at ON lands;
CREATE TRIGGER trg_lands_updated_at
BEFORE UPDATE ON lands
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۵. جدول بازدیدها و پایش میدانی باغات (visits)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS visits (
  id VARCHAR(36) PRIMARY KEY,
  land_id VARCHAR(36) NOT NULL,
  visit_date VARCHAR(20) NOT NULL,
  crop_year_status VARCHAR(60) DEFAULT NULL,
  growth_stage VARCHAR(120) DEFAULT NULL,
  -- آفات حشره‌ای
  psyllid VARCHAR(150) DEFAULT NULL,
  psylla_density VARCHAR(100) DEFAULT NULL,
  stinkbug_status VARCHAR(150) DEFAULT NULL,
  twig_borer_status VARCHAR(150) DEFAULT NULL,
  seed_wasp_status VARCHAR(150) DEFAULT NULL,
  trunk_borer_status VARCHAR(150) DEFAULT NULL,
  leopard_moth_status VARCHAR(150) DEFAULT NULL,
  carob_moth_status VARCHAR(150) DEFAULT NULL,
  scale_insect_status VARCHAR(150) DEFAULT NULL,
  gall_aphid_status VARCHAR(150) DEFAULT NULL,
  aphid_status VARCHAR(150) DEFAULT NULL,
  leafminer_status VARCHAR(150) DEFAULT NULL,
  other_pests TEXT DEFAULT NULL,
  -- کنه‌ها
  spider_mite_status VARCHAR(150) DEFAULT NULL,
  other_folivorous_mites_status VARCHAR(150) DEFAULT NULL,
  mite_status VARCHAR(150) DEFAULT NULL,
  -- بیماری‌های قارچی
  verticillium_status VARCHAR(150) DEFAULT NULL,
  gummosis VARCHAR(150) DEFAULT NULL,
  dieback VARCHAR(150) DEFAULT NULL,
  alternaria_status VARCHAR(150) DEFAULT NULL,
  aspergillus_status VARCHAR(150) DEFAULT NULL,
  septoria_status VARCHAR(150) DEFAULT NULL,
  armillaria_status VARCHAR(150) DEFAULT NULL,
  powdery_mildew_status VARCHAR(150) DEFAULT NULL,
  botrytis_status VARCHAR(150) DEFAULT NULL,
  root_rot_status VARCHAR(150) DEFAULT NULL,
  -- بیماری‌های باکتریایی
  bacterial_blight_status VARCHAR(150) DEFAULT NULL,
  crown_gall_status VARCHAR(150) DEFAULT NULL,
  canker_status VARCHAR(150) DEFAULT NULL,
  -- فیتوپلاسما و نماتد
  witches_broom_status VARCHAR(150) DEFAULT NULL,
  root_knot_nematode_status VARCHAR(150) DEFAULT NULL,
  -- ناهنجاری‌های غیرزنده
  salinity_injury VARCHAR(150) DEFAULT NULL,
  spring_frost_status VARCHAR(150) DEFAULT NULL,
  blanking_and_non_splitting_status VARCHAR(150) DEFAULT NULL,
  zinc_boron_deficiency_status VARCHAR(150) DEFAULT NULL,
  sunburn_status VARCHAR(150) DEFAULT NULL,
  wind_damage VARCHAR(150) DEFAULT NULL,
  -- وضعیت درخت
  tree_vigor VARCHAR(100) DEFAULT NULL,
  fruit_load VARCHAR(100) DEFAULT NULL,
  early_splitting VARCHAR(100) DEFAULT NULL,
  blanking_rate VARCHAR(100) DEFAULT NULL,
  -- تغذیه، علف هرز و آبیاری
  irrigation_status VARCHAR(150) DEFAULT NULL,
  soil_moisture VARCHAR(100) DEFAULT NULL,
  nutrient_deficiency TEXT DEFAULT NULL,
  weed_status VARCHAR(150) DEFAULT NULL,
  -- اطلاعات هواشناسی
  temperature NUMERIC(5,2) DEFAULT NULL,
  humidity NUMERIC(5,2) DEFAULT NULL,
  wind_speed NUMERIC(5,2) DEFAULT NULL,
  weather_condition VARCHAR(100) DEFAULT NULL,
  -- تکمیلی و مدیریتی
  visit_duration_min INTEGER DEFAULT 45,
  photos_taken INTEGER NOT NULL DEFAULT 0,
  ipm_applied TEXT DEFAULT NULL,
  lab_sample_taken BOOLEAN NOT NULL DEFAULT FALSE,
  next_visit_date VARCHAR(20) DEFAULT NULL,
  private_note TEXT DEFAULT NULL,
  expert_recommendation TEXT DEFAULT NULL,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  converted_to_task_id VARCHAR(36) DEFAULT NULL,
  converted_at VARCHAR(30) DEFAULT NULL,
  created_offline BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_visits_land_id ON visits (land_id);
CREATE INDEX IF NOT EXISTS idx_visits_visit_date ON visits (visit_date);
CREATE INDEX IF NOT EXISTS idx_visits_updated_at ON visits (updated_at);
CREATE INDEX IF NOT EXISTS idx_visits_is_deleted ON visits (is_deleted);

DROP TRIGGER IF EXISTS trg_visits_updated_at ON visits;
CREATE TRIGGER trg_visits_updated_at
BEFORE UPDATE ON visits
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۶. جدول دستورالعمل‌ها و وظایف باغبانی (tasks)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id VARCHAR(36) PRIMARY KEY,
  land_id VARCHAR(36) NOT NULL,
  visit_id VARCHAR(36) DEFAULT NULL,
  source_recommendation TEXT DEFAULT NULL,
  visit_date VARCHAR(20) DEFAULT NULL,
  category VARCHAR(30) NOT NULL DEFAULT 'pest_control' CHECK (category IN ('pest_control', 'nutrition', 'agronomy')),
  operation_type VARCHAR(40) DEFAULT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT DEFAULT NULL,
  due_date VARCHAR(20) DEFAULT NULL,
  created_by VARCHAR(36) DEFAULT NULL,
  created_by_name VARCHAR(150) DEFAULT NULL,
  created_at VARCHAR(30) DEFAULT NULL,
  farmer_done BOOLEAN NOT NULL DEFAULT FALSE,
  farmer_done_at VARCHAR(30) DEFAULT NULL,
  farmer_note TEXT DEFAULT NULL,
  is_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_by VARCHAR(36) DEFAULT NULL,
  confirmed_by_name VARCHAR(150) DEFAULT NULL,
  confirmed_at VARCHAR(30) DEFAULT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS operation_type VARCHAR(40) DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_land_id ON tasks (land_id);
CREATE INDEX IF NOT EXISTS idx_tasks_visit_id ON tasks (visit_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (farmer_done, is_confirmed);
CREATE INDEX IF NOT EXISTS idx_tasks_updated_at ON tasks (updated_at);
CREATE INDEX IF NOT EXISTS idx_tasks_is_deleted ON tasks (is_deleted);

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON tasks;
CREATE TRIGGER trg_tasks_updated_at
BEFORE UPDATE ON tasks
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۷. جدول آزمایش‌های خاک و برگ (lab_analyses)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS lab_analyses (
  id VARCHAR(36) PRIMARY KEY,
  land_id VARCHAR(36) NOT NULL,
  water_source_id VARCHAR(36) DEFAULT NULL,
  analysis_date VARCHAR(20) NOT NULL,
  sample_depth VARCHAR(80) DEFAULT NULL,
  lab_name VARCHAR(150) DEFAULT NULL,
  test_types JSONB DEFAULT NULL,
  selected_params JSONB DEFAULT NULL,
  water_values JSONB DEFAULT NULL,
  soil_values JSONB DEFAULT NULL,
  leaf_values JSONB DEFAULT NULL,
  soil_ec NUMERIC(8,2) DEFAULT NULL,
  soil_ph NUMERIC(4,2) DEFAULT NULL,
  soil_texture VARCHAR(120) DEFAULT NULL,
  soil_tnv NUMERIC(6,2) DEFAULT NULL,
  soil_oc NUMERIC(6,2) DEFAULT NULL,
  soil_sar NUMERIC(8,2) DEFAULT NULL,
  leaf_n NUMERIC(6,2) DEFAULT NULL,
  leaf_p NUMERIC(6,2) DEFAULT NULL,
  leaf_ref_k NUMERIC(6,2) DEFAULT NULL,
  leaf_fe NUMERIC(8,2) DEFAULT NULL,
  leaf_zn NUMERIC(8,2) DEFAULT NULL,
  leaf_b NUMERIC(8,2) DEFAULT NULL,
  leaf_interpretation TEXT DEFAULT NULL,
  attachment JSONB DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

ALTER TABLE lab_analyses ADD COLUMN IF NOT EXISTS water_source_id VARCHAR(36) DEFAULT NULL;
ALTER TABLE lab_analyses ADD COLUMN IF NOT EXISTS sample_depth VARCHAR(80) DEFAULT NULL;
ALTER TABLE lab_analyses ADD COLUMN IF NOT EXISTS lab_name VARCHAR(150) DEFAULT NULL;
ALTER TABLE lab_analyses ADD COLUMN IF NOT EXISTS test_types JSONB DEFAULT NULL;
ALTER TABLE lab_analyses ADD COLUMN IF NOT EXISTS selected_params JSONB DEFAULT NULL;
ALTER TABLE lab_analyses ADD COLUMN IF NOT EXISTS water_values JSONB DEFAULT NULL;
ALTER TABLE lab_analyses ADD COLUMN IF NOT EXISTS soil_values JSONB DEFAULT NULL;
ALTER TABLE lab_analyses ADD COLUMN IF NOT EXISTS leaf_values JSONB DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_lab_analyses_land_id ON lab_analyses (land_id);
CREATE INDEX IF NOT EXISTS idx_lab_analyses_updated_at ON lab_analyses (updated_at);
CREATE INDEX IF NOT EXISTS idx_lab_analyses_is_deleted ON lab_analyses (is_deleted);

DROP TRIGGER IF EXISTS trg_lab_analyses_updated_at ON lab_analyses;
CREATE TRIGGER trg_lab_analyses_updated_at
BEFORE UPDATE ON lab_analyses
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۸. جدول پیام‌ها و مکاتبات (messages)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS messages (
  id VARCHAR(36) PRIMARY KEY,
  owner_id VARCHAR(36) NOT NULL,
  sender_role VARCHAR(20) NOT NULL CHECK (sender_role IN ('admin', 'operator', 'expert', 'farmer', 'lab')),
  sender_id VARCHAR(36) NOT NULL,
  sender_name VARCHAR(150) DEFAULT NULL,
  text TEXT DEFAULT NULL,
  image_path TEXT DEFAULT NULL,
  created_at VARCHAR(35) NOT NULL DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_messages_owner_id ON messages (owner_id);
CREATE INDEX IF NOT EXISTS idx_messages_updated_at ON messages (updated_at);
CREATE INDEX IF NOT EXISTS idx_messages_is_deleted ON messages (is_deleted);

DROP TRIGGER IF EXISTS trg_messages_updated_at ON messages;
CREATE TRIGGER trg_messages_updated_at
BEFORE UPDATE ON messages
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۹. جدول واژگان و اطلاعات پایه باغبانی (lookups)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS lookups (
  id VARCHAR(64) PRIMARY KEY,
  category VARCHAR(60) NOT NULL,
  title VARCHAR(200) NOT NULL,
  code VARCHAR(60) DEFAULT NULL,
  scientific_name VARCHAR(200) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  recommended_stage VARCHAR(120) DEFAULT NULL,
  tag VARCHAR(100) DEFAULT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_lookups_category ON lookups (category);
CREATE INDEX IF NOT EXISTS idx_lookups_updated_at ON lookups (updated_at);
CREATE INDEX IF NOT EXISTS idx_lookups_is_deleted ON lookups (is_deleted);

DROP TRIGGER IF EXISTS trg_lookups_updated_at ON lookups;
CREATE TRIGGER trg_lookups_updated_at
BEFORE UPDATE ON lookups
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۱۰. جدول انواع عملیات باغبانی (op_types)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS op_types (
  id VARCHAR(36) PRIMARY KEY,
  label VARCHAR(150) NOT NULL,
  category VARCHAR(30) NOT NULL DEFAULT 'material-based',
  icon_name VARCHAR(60) NOT NULL DEFAULT 'Wrench',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_op_types_updated_at ON op_types (updated_at);

DROP TRIGGER IF EXISTS trg_op_types_updated_at ON op_types;
CREATE TRIGGER trg_op_types_updated_at
BEFORE UPDATE ON op_types
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۱۱. جدول عملیات و هزینه‌های اجرایی باغ (operations)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS operations (
  id VARCHAR(64) PRIMARY KEY,
  land_id VARCHAR(36) NOT NULL,
  date VARCHAR(25) NOT NULL DEFAULT '',
  type_id VARCHAR(64) NOT NULL DEFAULT 'opt_1',
  title VARCHAR(255) NOT NULL,
  description TEXT DEFAULT NULL,
  materials_used TEXT DEFAULT NULL,
  cost NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_operations_land_id ON operations (land_id);
CREATE INDEX IF NOT EXISTS idx_operations_updated_at ON operations (updated_at);

DROP TRIGGER IF EXISTS trg_operations_updated_at ON operations;
CREATE TRIGGER trg_operations_updated_at
BEFORE UPDATE ON operations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۱۲. جدول محصولات بازار و نهاده‌ها (products)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  type_id VARCHAR(64) NOT NULL DEFAULT 'opt_1',
  brand VARCHAR(150) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  usage_guide TEXT DEFAULT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'manual',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_products_updated_at ON products (updated_at);

DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۱۳. جدول مشاوره‌های کلینیک گیاه‌پزشکی (consultations)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS consultations (
  id VARCHAR(36) PRIMARY KEY,
  farmer_id VARCHAR(36) NOT NULL,
  land_id VARCHAR(36) DEFAULT NULL,
  image_url TEXT DEFAULT NULL,
  message TEXT NOT NULL,
  ai_preliminary_analysis TEXT DEFAULT NULL,
  expert_response TEXT DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'responded')),
  timestamp BIGINT DEFAULT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_consultations_farmer_id ON consultations (farmer_id);
CREATE INDEX IF NOT EXISTS idx_consultations_updated_at ON consultations (updated_at);

DROP TRIGGER IF EXISTS trg_consultations_updated_at ON consultations;
CREATE TRIGGER trg_consultations_updated_at
BEFORE UPDATE ON consultations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------
-- ۱۴. جدول لاگ همگام‌سازی موبایل و سرور (sync_logs)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS sync_logs (
  id BIGSERIAL PRIMARY KEY,
  device_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(36) DEFAULT NULL,
  sync_type VARCHAR(20) NOT NULL CHECK (sync_type IN ('push', 'pull', 'full')),
  records_synced INTEGER NOT NULL DEFAULT 0,
  client_time VARCHAR(40) DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_device_id ON sync_logs (device_id);
CREATE INDEX IF NOT EXISTS idx_sync_logs_created_at ON sync_logs (created_at);

-- --------------------------------------------------------
-- ۱۵. جدول تنظیمات سیستمی و آستانه‌های اقلیمی (app_settings)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
  key_name VARCHAR(100) PRIMARY KEY,
  value_text TEXT DEFAULT NULL,
  description VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_app_settings_updated_at ON app_settings;
CREATE TRIGGER trg_app_settings_updated_at
BEFORE UPDATE ON app_settings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- همگام‌سازی خودکار باغداران موجود بدون حساب کاربری با جدول users
INSERT INTO users (id, username, password, name, role, owner_id, is_active, is_first_login, subscription_status, subscription_plan, subscription_starts_at, subscription_ends_at)
SELECT
  LEFT(COALESCE(NULLIF(o.user_id, ''), 'owner_user_' || o.id), 36),
  COALESCE(NULLIF(TRIM(o.mobile), ''), 'farmer_' || o.id),
  '$2b$10$nM03cdIKoMcXhk1OfwVFdu2AYTsqV9326YIGwN4GL.g91kjcub1Bm',
  o.name,
  'farmer',
  o.id,
  TRUE,
  TRUE,
  'trial',
  'trial',
  NOW(),
  NOW() + INTERVAL '14 days'
FROM owners o
WHERE COALESCE(o.is_deleted, FALSE) = FALSE
  AND NOT EXISTS (
    SELECT 1 FROM users u
    WHERE COALESCE(u.is_deleted, FALSE) = FALSE
      AND (u.owner_id = o.id OR u.id = o.user_id OR LOWER(u.username) = LOWER(TRIM(o.mobile)))
  )
ON CONFLICT DO NOTHING;

UPDATE owners o
SET user_id = u.id
FROM users u
WHERE COALESCE(o.is_deleted, FALSE) = FALSE
  AND COALESCE(u.is_deleted, FALSE) = FALSE
  AND (u.owner_id = o.id OR LOWER(u.username) = LOWER(TRIM(o.mobile)))
  AND COALESCE(o.user_id, '') <> u.id;

-- درج خودکار ۴۹ پارامتر استاندارد آزمایش آب، خاک و برگ پسته در جدول پایه lookups (در صورت نبود)
INSERT INTO lookups (id, category, title, code, scientific_name, description, recommended_stage, tag, is_active, display_order) VALUES
('wat_param_1', 'water_analysis_params', 'شوری کل آب (ECw)', 'waterEc', 'Electrical Conductivity (ECw)', 'مهم‌ترین شاخص ارزیابی کیفیت آب آبیاری برای پسته؛ در EC بالای ۸ رشد رویشی و پرشدن مغز کاهش می‌یابد.', 'مطلوب: کمتر از ۴ تا ۶ dS/m | بحرانی: بالاتر از ۸ تا ۱۰ dS/m', 'واحد: dS/m | شوری', TRUE, 1),
('wat_param_2', 'water_analysis_params', 'واکنش آب (pH)', 'waterPh', 'pH (Acidity/Alkalinity)', 'pH بالای ۸.۲ همراه با بی‌کربنات بالا موجب رسوب کربنات کلسیم در قطره‌چکان‌ها و کاهش حلالیت ریزمغذی‌ها می‌شود.', 'مطلوب: ۶.۵ تا ۸.۰ | حداکثر مجاز: ۸.۴', 'واحد: - | واکنش آب', TRUE, 2),
('wat_param_3', 'water_analysis_params', 'کل املاح محلول (TDS)', 'waterTds', 'Total Dissolved Solids (TDS)', 'مجموع غلظت تمام نمک‌های محلول در آب (تقریباً معادل ۶۴۰ × EC در آب‌های شیرین تا نیمه‌شور).', 'مطلوب: زیر ۱۵۰۰ | قابل تحمل پسته: تا ۳۵۰۰ تا ۴۰۰۰ ppm', 'واحد: ppm (mg/L) | املاح محلول', TRUE, 3),
('wat_param_4', 'water_analysis_params', 'نسبت جذب سدیم آب (SAR)', 'waterSar', 'Sodium Adsorption Ratio (SAR)', 'شاخص خطر تخریب ساختمان خاک و نفوذناپذیری سطحی در اثر غلبه یون سدیم بر کلسیم و منیزیم.', 'مطلوب: کمتر از ۸ | خطر نفوذپذیری خاک: بالاتر از ۱۲', 'واحد: (meq/L)^0.5 | سدیم‌پذیری', TRUE, 4),
('wat_param_5', 'water_analysis_params', 'کربنات سدیم باقیمانده (RSC)', 'waterRsc', 'Residual Sodium Carbonate (RSC)', 'مازاد کربنات و بی‌کربنات نسبت به کلسیم و منیزیم؛ RSC بالا باعث رسوب کلسیم و افزایش شدید SAR خاک می‌شود.', 'ایمن: زیر ۱.۲۵ | نامناسب و قلیایی‌کننده: بالای ۲.۵ meq/L', 'واحد: meq/L | کربنات سدیم باقیمانده', TRUE, 5),
('wat_param_6', 'water_analysis_params', 'کلسیم محلول آب (Ca²⁺)', 'waterCa', 'Calcium (Ca2+)', 'کاتیون تعدیل‌کننده شوری و سدیم‌پذیری؛ کمبود آن نسبت به منیزیم و سدیم به ریشه پسته آسیب می‌زند.', 'نسبت متعادل Ca/Mg حداقل ۲ به ۱ جهت تعدیل اثر سدیم', 'واحد: meq/L | کاتیون اصلی', TRUE, 6),
('wat_param_7', 'water_analysis_params', 'منیزیم محلول آب (Mg²⁺)', 'waterMg', 'Magnesium (Mg2+)', 'غلظت منیزیم بیش از کلسیم در آب آبیاری می‌تواند رقابت جذبی ایجاد کرده و ساختار خاک را سفت کند.', 'متوازن و کمتر از کلسیم (معمولاً ۲ تا ۱۰ meq/L)', 'واحد: meq/L | کاتیون اصلی', TRUE, 7),
('wat_param_8', 'water_analysis_params', 'سدیم محلول آب (Na⁺)', 'waterNa', 'Sodium (Na+)', 'تجمع سدیم در محلول خاک سبب سوختگی حاشیه برگ، بدشکلی بافت خاک و اختلال در جذب پتاسیم و کلسیم می‌شود.', 'مطلوب: کمتر از ۱۰ | بحرانی: بالای ۲۰ meq/L', 'واحد: meq/L | یون سمی', TRUE, 8),
('wat_param_9', 'water_analysis_params', 'کلرور آب (Cl⁻)', 'waterCl', 'Chloride (Cl-)', 'پسته به کلرور نسبتاً متحمل است اما غلظت بالا خصوصاً روی پایه بادامی باعث نکروز نوک و حاشیه برگ می‌شود.', 'مطلوب: کمتر از ۱۰ | حاشیه‌سوزی برگ بالای ۱۵ تا ۲۰ meq/L', 'واحد: meq/L | یون سمی', TRUE, 9),
('wat_param_10', 'water_analysis_params', 'بی‌کربنات آب (HCO₃⁻)', 'waterHco3', 'Bicarbonate (HCO3-)', 'عامل اصلی گرفتگی نازل‌های آبیاری قطره‌ای و القای کمبود آهن (کلروز آهکی) در باغات پسته.', 'مطلوب: زیر ۲.۵ تا ۳ | خطر رسوب قطره‌چکان بالای ۵ meq/L', 'واحد: meq/L | گرفتگی و قلیائیت', TRUE, 10),
('wat_param_11', 'water_analysis_params', 'کربنات آب (CO₃²⁻)', 'waterCo3', 'Carbonate (CO3^2-)', 'در آب‌های قلیایی با pH بالای ۸.۳ ظاهر شده و ریسک رسوب‌گذاری و سدیمی‌شدن خاک را تشدید می‌کند.', 'مطلوب: کمتر از ۱ meq/L (معمولاً در pH زیر ۸.۳ صفر است)', 'واحد: meq/L | قلیائیت', TRUE, 11),
('wat_param_12', 'water_analysis_params', 'سولفات آب (SO₄²⁻)', 'waterSo4', 'Sulfate (SO4^2-)', 'آنیون کم‌خطرتر نسبت به کلرور که در مقادیر بسیار بالا در تشکیل رسوب گچی یا شوری کل نقش دارد.', 'مطلوب: زیر ۱۰ تا ۱۵ meq/L', 'واحد: meq/L | آنیون', TRUE, 12),
('wat_param_13', 'water_analysis_params', 'بور آب آبیاری (B)', 'waterB', 'Boron (B)', 'درخت پسته یکی از مقاوم‌ترین گونه‌ها به بور است اما در آب‌های چاه بالای ۴ تا ۶ ppm علائم سوختگی حاشیه برگ ظاهر می‌شود.', 'مطلوب: کمتر از ۱.۵ تا ۲ | بحرانی: ۳ تا ۵ | سمیت شدید بالای ۱۰ ppm', 'واحد: ppm (mg/L) | ریزمغذی سمی', TRUE, 13),
('wat_param_14', 'water_analysis_params', 'نیترات آب (NO₃⁻)', 'waterNo3', 'Nitrate (NO3-)', 'نشان‌دهنده میزان نیتروژن موجود در آب آبیاری؛ در باغات با نیترات آب بالا باید دوز کود ازته کاهش یابد.', 'ایمن: کمتر از ۴۵ ppm (مقادیر بالا در محاسبه کود ازت کسر شود)', 'واحد: ppm (mg/L) | نیتروژن آب', TRUE, 14),
('wat_param_15', 'water_analysis_params', 'سختی کل آب (Total Hardness)', 'waterHardness', 'Total Hardness (CaCO3)', 'برآورد مجموع کلسیم و منیزیم بر حسب کربنات کلسیم برای مدیریت سیستم‌های آبیاری تحت فشار.', 'مطلوب: زیر ۳۰۰ ppm (مقادیر بالا نیازمند اسیدشویی دوره‌ای تیپ)', 'واحد: ppm CaCO3 | رسوب‌گذاری', TRUE, 15),
('soil_param_1', 'soil_analysis_params', 'شوری عصاره اشباع خاک (ECe)', 'soilEc', 'Electrical Conductivity (ECe)', 'معیار استاندارد شوری محیط ریشه در عصاره گِل اشباع؛ مبنای برنامه‌ریزی آبشویی زمستانه.', 'مطلوب پسته: ۲ تا ۶ | کاهش عملکرد بالای ۸ تا ۱۰ dS/m', 'واحد: dS/m | شوری', TRUE, 1),
('soil_param_2', 'soil_analysis_params', 'اسیدیته گِل اشباع (pH)', 'soilPh', 'Soil Paste pH', 'تعیین‌کننده حلالیت فسفر، آهن، روی و منگنز در خاک‌های آهکی باغات پسته.', 'مطلوب: ۷.۰ تا ۷.۸ | مشکل جذب ریزمغذی‌ها بالای ۸.۰', 'واحد: - | واکنش خاک', TRUE, 2),
('soil_param_3', 'soil_analysis_params', 'بافت خاک (Soil Texture)', 'soilTexture', 'USDA Soil Texture Class', 'ترکیب نسبی شن، سیلت و رس که دور آبیاری، ظرفیت نگهداری آب و روش کوددهی را تعیین می‌کند.', 'ایده‌آل پسته: شنی لومی تا لومی با زهکشی و تهویه مناسب', 'واحد: کلاس بافت | فیزیکی', TRUE, 3),
('soil_param_4', 'soil_analysis_params', 'درصد رطوبت اشباع (SP)', 'soilSp', 'Saturation Percentage (SP)', 'شاخصی غیرمستقیم برای سنگینی خاک و ظرفیت نگهداری رطوبت؛ مقادیر بالای ۵۰٪ نشانه بافت رسی سنگین است.', 'مطلوب باغات پسته: ۳۰ تا ۴۵ درصد (بافت سبک تا متوسط)', 'واحد: % | فیزیکی', TRUE, 4),
('soil_param_5', 'soil_analysis_params', 'آهک کل خاک (TNV / CaCO₃)', 'soilTnv', 'Total Neutralizing Value (TNV)', 'درصد مواد خنثی‌شونده (آهک) خاک که تثبیت فسفر و ریزمغذی‌ها را در خاک‌های مناطق پسته‌خیز افزایش می‌دهد.', 'مطلوب: ۱۰ تا ۲۰ درصد | بالای ۲۵٪ نیازمند گوگرد و کلات آهن', 'واحد: % | شیمیایی', TRUE, 5),
('soil_param_6', 'soil_analysis_params', 'کربن آلی خاک (OC)', 'soilOc', 'Organic Carbon (OC)', 'شاخص حاصلخیزی، فعالیت میکروبی و ظرفیت نگهداری آب و عناصر؛ در اغلب خاک‌های ایران پایین است.', 'حداقل مطلوب: ۰.۸ تا ۱.۲ درصد (کمتر از ۰.۵٪ فقیر)', 'واحد: % | ماده آلی', TRUE, 6),
('soil_param_7', 'soil_analysis_params', 'نسبت جذب سدیم خاک (SAR)', 'soilSar', 'Sodium Adsorption Ratio (SAR)', 'نشانگر خطر پراکندگی ذرات رس و سله‌بستن خاک در اثر تجمع سدیم نسبت به کلسیم و منیزیم.', 'مطلوب: کمتر از ۸ تا ۱۰ | سدیمی شدن خاک بالای ۱۳', 'واحد: (meq/L)^0.5 | سدیم‌پذیری', TRUE, 7),
('soil_param_8', 'soil_analysis_params', 'درصد سدیم تبادلی خاک (ESP)', 'soilEsp', 'Exchangeable Sodium Percentage (ESP)', 'سهم سدیم بر روی سطوح تبادل کاتیونی خاک؛ اصلاح آن پیش از آبشویی با گچ کشاورزی ضروری است.', 'ایمن: کمتر از ۱۰ تا ۱۵ درصد | بحرانی بالای ۱۵٪ (نیاز به گچ)', 'واحد: % | سدیمی بودن', TRUE, 8),
('soil_param_9', 'soil_analysis_params', 'ازت کل خاک (Total N)', 'soilN', 'Total Nitrogen (N)', 'ذخیره کل نیتروژن خاک که معمولاً با کربن آلی همبستگی مستقیم دارد.', 'مطلوب: ۰.۰۸ تا ۰.۱۵ درصد', 'واحد: % | ماکرو', TRUE, 9),
('soil_param_10', 'soil_analysis_params', 'فسفر قابل جذب خاک (P)', 'soilP', 'Available Phosphorus (Olsen-P)', 'فسفر قابل استفاده ریشه به روش اولسن؛ ضروری برای ریشه‌زایی، گل‌انگیزی و انتقال انرژی در درخت.', 'مطلوب پسته: ۱۲ تا ۲۰ ppm | کمبود زیر ۸ ppm', 'واحد: ppm (mg/kg) | ماکرو', TRUE, 10),
('soil_param_11', 'soil_analysis_params', 'پتاسیم قابل جذب خاک (K)', 'soilK', 'Available Potassium (K)', 'پتاسیم تبادلی خاک؛ عنصر کلیدی در پرشدن مغز، درصد خندانی پسته و مقاومت به گرما و شوری.', 'مطلوب پسته: ۲۰۰ تا ۳۵۰ ppm | کمبود شدید زیر ۱۵۰ ppm', 'واحد: ppm (mg/kg) | ماکرو', TRUE, 11),
('soil_param_12', 'soil_analysis_params', 'آهن قابل جذب خاک (DTPA-Fe)', 'soilFe', 'Available Iron (DTPA-Fe)', 'آهن قابل جذب در خاک‌های آهکی؛ کمبود آن در اوایل بهار سبب زردی برگ‌های جوان می‌شود.', 'مطلوب: ۵ تا ۱۰ ppm | کمبود زیر ۴ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 12),
('soil_param_13', 'soil_analysis_params', 'روی قابل جذب خاک (DTPA-Zn)', 'soilZn', 'Available Zinc (DTPA-Zn)', 'روی از کلیدی‌ترین ریزمغذی‌های پسته در تلقیح گل و پیشگیری از ریزبرگی و پوکی دانه است.', 'مطلوب: ۱.۵ تا ۳.۰ ppm | کمبود زیر ۰.۸ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 13),
('soil_param_14', 'soil_analysis_params', 'منگنز قابل جذب خاک (DTPA-Mn)', 'soilMn', 'Available Manganese (DTPA-Mn)', 'در فتوسنتز و فعال‌سازی آنزیم‌ها نقش دارد و در خاک‌های سبک و قلیایی دچار تثبیت می‌شود.', 'مطلوب: ۵ تا ۱۵ ppm | کمبود زیر ۲ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 14),
('soil_param_15', 'soil_analysis_params', 'مس قابل جذب خاک (DTPA-Cu)', 'soilCu', 'Available Copper (DTPA-Cu)', 'کمبود مس در پسته موجب بدشکلی برگ‌های انتهایی و سرخشکیدگی شاخه‌های جوان می‌شود.', 'مطلوب: ۰.۵ تا ۲.۰ ppm | کمبود زیر ۰.۲ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 15),
('soil_param_16', 'soil_analysis_params', 'بور قابل جذب خاک (Hot-Water B)', 'soilB', 'Available Boron (Hot Water B)', 'دامنه باریک بین کمبود و سمیت؛ نقش حیاتی در رشد لوله گرده و تشکیل میوه دارد.', 'مطلوب پسته: ۱ تا ۲.۵ ppm | مسمومیت بالای ۵ تا ۶ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 16),
('soil_param_17', 'soil_analysis_params', 'کلسیم عصاره اشباع (Soluble Ca²⁺)', 'soilCa', 'Soluble Calcium (Ca2+)', 'مقدار کلسیم محلول در عصاره گِل اشباع که برای محاسبه SAR و اصلاح خاک به کار می‌رود.', 'متناسب با EC برای خنثی‌سازی سمیت سدیم (معمولاً ۱۰ تا ۳۰ meq/L)', 'واحد: meq/L | کاتیون عصاره', TRUE, 17),
('soil_param_18', 'soil_analysis_params', 'منیزیم عصاره اشباع (Soluble Mg²⁺)', 'soilMg', 'Soluble Magnesium (Mg2+)', 'منیزیم محلول عصاره اشباع خاک جهت محاسبه نسبت کلسیم به منیزیم و SAR.', 'متوازن کمتر از کلسیم محلول', 'واحد: meq/L | کاتیون عصاره', TRUE, 18),
('soil_param_19', 'soil_analysis_params', 'سدیم عصاره اشباع (Soluble Na⁺)', 'soilNa', 'Soluble Sodium (Na+)', 'تعیین‌کننده فشار اسمزی و خطر سمیت سدیم در اطراف ریشه.', 'مطلوب: کمتر از ۲۵ meq/L (به‌ویژه در سال‌های نهال)', 'واحد: meq/L | کاتیون سمی', TRUE, 19),
('soil_param_20', 'soil_analysis_params', 'کلرور عصاره اشباع (Cl⁻)', 'soilCl', 'Soluble Chloride (Cl-)', 'بالا بودن کلر در ناحیه ریشه یکی از دلایل اصلی سوختگی حاشیه برگ در اواسط تابستان است.', 'مطلوب: کمتر از ۱۵ تا ۲۰ meq/L | سمیت برگ بالای ۳۰ meq/L', 'واحد: meq/L | آنیون سمی', TRUE, 20),
('soil_param_21', 'soil_analysis_params', 'بی‌کربنات عصاره اشباع (HCO₃⁻)', 'soilHco3', 'Soluble Bicarbonate (HCO3-)', 'بی‌کربنات بالا در محیط ریشه مانع جذب آهن توسط درخت شده و زردی شدید برگ ایجاد می‌کند.', 'مطلوب: زیر ۳ تا ۴ meq/L (کاهش جذب آهن در مقادیر بالا)', 'واحد: meq/L | آنیون قلیائیت', TRUE, 21),
('leaf_param_1', 'leaf_analysis_params', 'نیتروژن / ازت برگ (N)', 'leafN', 'Leaf Nitrogen (N)', 'شاخص رشد رویشی و تشکیل جوانه‌های بارده سال آینده؛ نمونه‌برداری استاندارد در نیمه دوم تیر تا مرداد.', 'مطلوب (تیر/مرداد): ۲.۲ تا ۲.۵٪ | کمبود زیر ۱.۸٪', 'واحد: % | ماکرو', TRUE, 1),
('leaf_param_2', 'leaf_analysis_params', 'فسفر برگ (P)', 'leafP', 'Leaf Phosphorus (P)', 'موثر در تشکیل مغز، انتقال کربوهیدرات‌ها و کاهش پوکی دانه پسته.', 'مطلوب: ۰.۱۴ تا ۰.۱۸٪ | کمبود زیر ۰.۱۲٪', 'واحد: % | ماکرو', TRUE, 2),
('leaf_param_3', 'leaf_analysis_params', 'پتاسیم برگ (K)', 'leafRefK', 'Leaf Potassium (K)', 'مهم‌ترین عنصر کیفی در افزایش درصد خندانی، وزن خشک دانه و کاهش لکه پوست استخوانی.', 'مطلوب: ۱.۶ تا ۲.۰٪ (سال بار) | کمبود زیر ۱.۲٪', 'واحد: % | ماکرو', TRUE, 3),
('leaf_param_4', 'leaf_analysis_params', 'کلسیم برگ (Ca)', 'leafCa', 'Leaf Calcium (Ca)', 'کاهش کلسیم بافت میوه و برگ ارتباط مستقیم با عارضه لکه پوست استخوانی و ترک‌خوردگی زودرس دارد.', 'مطلوب: ۱.۳ تا ۲.۵٪ | کمبود زیر ۱.۰٪ (لکه پوست استخوانی)', 'واحد: % | ثانویه', TRUE, 4),
('leaf_param_5', 'leaf_analysis_params', 'منیزیم برگ (Mg)', 'leafMg', 'Leaf Magnesium (Mg)', 'عنصر مرکزی کلروفیل؛ کمبود آن در باغات با مصرف بی‌رویه کودهای پتاسیمی دیده می‌شود.', 'مطلوب: ۰.۶ تا ۱.۲٪ | کمبود زیر ۰.۴٪', 'واحد: % | ثانویه', TRUE, 5),
('leaf_param_6', 'leaf_analysis_params', 'گوگرد برگ (S)', 'leafS', 'Leaf Sulfur (S)', 'ضروری برای سنتز پروتئین‌ها و روغن مغز پسته.', 'مطلوب: ۰.۱۸ تا ۰.۳۵٪', 'واحد: % | ثانویه', TRUE, 6),
('leaf_param_7', 'leaf_analysis_params', 'آهن برگ (Fe)', 'leafFe', 'Leaf Iron (Fe)', 'تفسیر آهن برگ باید همزمان با مشاهده علائم کلروز روی شاخساره انجام شود (آلودگی گردوخاک سطح برگ لحاظ گردد).', 'مطلوب: ۷۰ تا ۲۰۰ ppm | زردی رگبرگ زیر ۵۰ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 7),
('leaf_param_8', 'leaf_analysis_params', 'روی برگ (Zn)', 'leafZn', 'Leaf Zinc (Zn)', 'شایع‌ترین کمبود ریزمغذی در پسته؛ کمبود آن باعث ریزبرگی، جارویی شدن سرشاخه و ریزش خوشه می‌شود.', 'مطلوب: ۱۵ تا ۴۰ ppm | کمبود و ریزبرگی زیر ۱۰ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 8),
('leaf_param_9', 'leaf_analysis_params', 'بور برگ (B)', 'leafB', 'Leaf Boron (B)', 'پسته نیاز بالایی به بور برای تلقیح و کاهش پوکی دارد و همزمان در آب‌های شور مستعد سمیت بور است.', 'مطلوب: ۹۰ تا ۱۵۰ ppm | کمبود زیر ۶۰ | سمیت حاشیه برگ بالای ۲۰۰ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 9),
('leaf_param_10', 'leaf_analysis_params', 'منگنز برگ (Mn)', 'leafMn', 'Leaf Manganese (Mn)', 'مشارکت در سیستم آنزیمی و مقاومت درخت در برابر تنش‌های اکسیداتیو تابستان.', 'مطلوب: ۳۰ تا ۹۰ ppm | کمبود زیر ۲۰ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 10),
('leaf_param_11', 'leaf_analysis_params', 'مس برگ (Cu)', 'leafCu', 'Leaf Copper (Cu)', 'کمبود مس موجب افت استحکام بافت شاخه‌های جوان و کاهش کیفیت مغز می‌شود.', 'مطلوب: ۶ تا ۲۰ ppm | کمبود زیر ۴ ppm', 'واحد: ppm (mg/kg) | ریزمغذی', TRUE, 11),
('leaf_param_12', 'leaf_analysis_params', 'کلر برگ (Cl)', 'leafCl', 'Leaf Chloride (Cl)', 'شاخص قطعی میزان جذب و تجمع کلر ناشی از شوری آب و خاک در اندام هوایی.', 'ایمن: کمتر از ۰.۳٪ | سمیت و سوختگی حاشیه برگ بالای ۰.۵ تا ۰.۷٪', 'واحد: % | عنصر سمی', TRUE, 12),
('leaf_param_13', 'leaf_analysis_params', 'سدیم برگ (Na)', 'leafNa', 'Leaf Sodium (Na)', 'نشان‌دهنده انتقال سدیم به تاج درخت در اثر ضعف انتخاب‌پذیری پایه یا شوری شدید خاک.', 'ایمن: کمتر از ۰.۱۵٪ | مسمومیت سدیمی بالای ۰.۳ تا ۰.۵٪', 'واحد: % | عنصر سمی', TRUE, 13)
ON CONFLICT (id) DO NOTHING;

COMMIT;
