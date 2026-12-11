-- ==============================================================================
-- سامانه جامع مدیریت هوشمند باغات پسته (AgriManage Pistachio)
-- ساختار کامل پایگاه داده PostgreSQL جهت اجرا در cPanel (phpPgAdmin / psql)
-- پایگاه داده هدف: mjzgukzg_agrimanage | هاست: localhost | پورت: 5432
-- ویژگی‌ها: Idempotent، پشتیبانی کامل از UTF-8 فارسی، Soft Delete، Version و Delta Sync
-- ==============================================================================

BEGIN;

-- تابع مشترک به‌روزرسانی خودکار ستون updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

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
ON CONFLICT (id) DO NOTHING;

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
  analysis_date VARCHAR(20) NOT NULL,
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
ON CONFLICT (username) DO NOTHING;

UPDATE owners o
SET user_id = u.id
FROM users u
WHERE COALESCE(o.is_deleted, FALSE) = FALSE
  AND COALESCE(u.is_deleted, FALSE) = FALSE
  AND (u.owner_id = o.id OR LOWER(u.username) = LOWER(TRIM(o.mobile)))
  AND COALESCE(o.user_id, '') <> u.id;

COMMIT;
