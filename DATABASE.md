# مستندات پایگاه داده سامانه مدیریت باغات پسته (AgriManage Pistachio)

این مستند تشریح‌کننده معماری کامل پایگاه داده رابطه‌ای MySQL / MariaDB (نسخه ۵.۷+ و ۸.۰+) طراحی شده برای هاست‌های لینوکسی cPanel با موتور ذخیره‌سازی **InnoDB** و کدگذاری **utf8mb4_unicode_ci** می‌باشد.

---

## نمودار موجودیت-ارتباط (ER Diagram)

```mermaid
erDiagram
    users ||--o| owners : "user_id (1-to-1)"
    users ||--o{ auth_tokens : "user_id"
    owners ||--o{ lands : "owner_id"
    owners ||--o{ water_sources : "owner_id"
    owners ||--o{ messages : "owner_id"
    owners ||--o{ consultations : "farmer_id"

    water_sources ||--o{ water_analyses : "water_source_id (تاریخچه آزمایش)"
    water_sources ||--o{ lands : "water_source_id (تامین آب)"

    owners ||--o{ store_orders : "owner_id"
    lands ||--o{ store_orders : "land_id"
    store_orders ||--o{ store_order_items : "order_id"
    tasks ||--o{ store_order_items : "task_id"
    owners ||--o{ integration_audit_log : "owner_id"

    lands ||--o{ visits : "land_id"
    lands ||--o{ lab_analyses : "land_id"
    lands ||--o{ tasks : "land_id"
    lands ||--o{ operations : "land_id"
    lands ||--o{ consultations : "land_id"

    visits ||--o{ visit_photos : "visit_id"
    visits ||--o{ tasks : "visit_id (دستورالعمل صادره)"

    lab_analyses ||--o{ lab_attachments : "lab_analysis_id (فایل روی دیسک)"

    users {
        VARCHAR_36 id PK
        VARCHAR_100 username UK
        VARCHAR_255 password_hash
        VARCHAR_150 name
        ENUM role
        TINYINT_1 is_active
        TINYINT_1 is_first_login
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
        DATETIME deleted_at
    }

    owners {
        VARCHAR_36 id PK
        VARCHAR_150 name
        VARCHAR_20 national_id
        VARCHAR_30 mobile UK
        VARCHAR_30 phone
        VARCHAR_36 user_id FK "UK"
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
        DATETIME deleted_at
    }

    water_sources {
        VARCHAR_36 id PK
        VARCHAR_36 owner_id FK
        VARCHAR_150 name
        DECIMAL well_depth
        VARCHAR_100 flow_rate
        DECIMAL latitude
        DECIMAL longitude
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
        DATETIME deleted_at
    }

    water_analyses {
        VARCHAR_36 id PK
        VARCHAR_36 water_source_id FK
        DATE analysis_date
        DECIMAL ec "CHECK >= 0"
        DECIMAL ph "CHECK 0-14"
        DECIMAL sar "CHECK >= 0"
        TEXT notes
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    lands {
        VARCHAR_36 id PK
        VARCHAR_200 name
        VARCHAR_200 title
        DECIMAL area_hectares "CHECK >= 0"
        VARCHAR_36 owner_id FK
        VARCHAR_36 water_source_id FK
        VARCHAR_150 pistachio_rootstock
        INT planting_year
        VARCHAR_100 irrigation_system
        VARCHAR_100 irrigation_period
        DECIMAL latitude "CHECK -90 to 90"
        DECIMAL longitude "CHECK -180 to 180"
        VARCHAR_500 osm_url
        VARCHAR_500 google_map_url
        VARCHAR_255 location
        VARCHAR_100 crop_type
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    visits {
        VARCHAR_36 id PK
        VARCHAR_36 land_id FK
        DATE visit_date
        VARCHAR_50 crop_year_status
        VARCHAR_100 growth_stage
        VARCHAR_100 psyllid
        VARCHAR_100 psylla_density
        VARCHAR_100 stinkbug_status
        VARCHAR_100 twig_borer_status
        VARCHAR_100 seed_wasp_status
        VARCHAR_100 trunk_borer_status
        VARCHAR_100 leopard_moth_status
        VARCHAR_100 carob_moth_status
        VARCHAR_100 scale_insect_status
        VARCHAR_100 gall_aphid_status
        VARCHAR_100 spider_mite_status
        VARCHAR_100 verticillium_status
        VARCHAR_100 gummosis
        VARCHAR_100 dieback
        VARCHAR_100 alternaria_status
        VARCHAR_100 aspergillus_status
        DECIMAL temperature
        DECIMAL humidity
        DECIMAL wind_speed
        VARCHAR_100 weather_condition
        TEXT expert_recommendation
        TINYINT_1 is_approved
        VARCHAR_36 converted_to_task_id
        TINYINT_1 created_offline
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    visit_photos {
        VARCHAR_36 id PK
        VARCHAR_36 visit_id FK
        VARCHAR_500 file_path
        VARCHAR_255 caption
        DATETIME taken_at
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    lab_analyses {
        VARCHAR_36 id PK
        VARCHAR_36 land_id FK
        DATE analysis_date
        DECIMAL soil_ec "CHECK >= 0"
        DECIMAL soil_ph "CHECK 0-14"
        VARCHAR_100 soil_texture
        DECIMAL soil_tnv
        DECIMAL soil_oc
        DECIMAL soil_sar "CHECK >= 0"
        DECIMAL leaf_n
        DECIMAL leaf_p
        DECIMAL leaf_ref_k
        DECIMAL leaf_fe
        DECIMAL leaf_zn
        DECIMAL leaf_b
        TEXT leaf_interpretation
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    lab_attachments {
        VARCHAR_36 id PK
        VARCHAR_36 lab_analysis_id FK
        VARCHAR_255 file_name
        VARCHAR_100 mime_type
        VARCHAR_500 file_path
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    tasks {
        VARCHAR_36 id PK
        VARCHAR_36 land_id FK
        VARCHAR_36 visit_id FK
        TEXT source_recommendation
        DATE visit_date
        ENUM category
        VARCHAR_255 title
        TEXT description
        DATE due_date
        VARCHAR_36 created_by
        TINYINT_1 farmer_done
        DATETIME farmer_done_at
        TINYINT_1 is_confirmed
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    messages {
        VARCHAR_36 id PK
        VARCHAR_36 owner_id FK
        ENUM sender_role
        VARCHAR_36 sender_id
        VARCHAR_150 sender_name
        TEXT text
        VARCHAR_500 image_path
        TINYINT_1 is_read
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    lookups {
        VARCHAR_36 id PK
        VARCHAR_60 category
        VARCHAR_200 title
        VARCHAR_60 code
        VARCHAR_200 scientific_name
        TEXT description
        TINYINT_1 is_active
        INT sort_order
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    operations {
        VARCHAR_36 id PK
        VARCHAR_36 land_id FK
        DATE date
        VARCHAR_36 type_id
        VARCHAR_255 title
        TEXT description
        DECIMAL cost "CHECK >= 0"
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    app_settings {
        VARCHAR_100 key_name PK
        LONGTEXT value_text
        VARCHAR_255 description
        DATETIME created_at
        DATETIME updated_at
    }

    auth_tokens {
        VARCHAR_36 id PK
        VARCHAR_36 user_id FK
        VARCHAR_255 token_hash
        DATETIME expires_at
        TINYINT_1 revoked
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }

    sync_logs {
        VARCHAR_36 id PK
        VARCHAR_100 device_id
        VARCHAR_36 user_id
        VARCHAR_50 action
        VARCHAR_50 table_name
        VARCHAR_36 record_id
        VARCHAR_30 status
        TEXT details
        DATETIME created_at
        DATETIME updated_at
        TINYINT_1 is_deleted
    }
```

---

## ویژگی‌ها و قواعد فنی طراحی

1. **شناسه‌های یکتا (Primary Keys):**
   - تمامی جداول از نوع `VARCHAR(36)` برای فیلد `id` استفاده می‌کنند که سازگاری ۱۰۰٪ با شناسه آفلاین UUID در مرورگر وب و کلاینت موبایل (Dexie/IndexedDB) دارد.

2. **کلیدهای خارجی (Foreign Keys):**
   - ارتباط بین جداول با `FOREIGN KEY` واقعی و قیود `ON DELETE CASCADE` یا `ON DELETE SET NULL` پیاده‌سازی شده تا یکپارچگی ارجاعی (Referential Integrity) حفظ شود.
   - ارتباط کاربر و مالک کاملاً یک‌طرفه و از طریق فیلد `owners.user_id` با ایندکس یکتا (UNIQUE) است.

3. **تاریخ‌ها و زمان‌ها (Dates & Timestamps):**
   - تمامی تاریخ‌ها در پایگاه داده از نوع میلادی استاندارد `DATE` یا `DATETIME` ذخیره می‌شوند.
   - لایه Repository در `db.ts` تاریخ‌های شمسی را در زمان درج به میلادی تبدیل کرده و در زمان ارسال به کلاینت، طبق JalaliDate خروجی می‌دهد تا رفتار فرانت‌اند هیچ تغییری نکند.

4. **حذف نرم (Soft Delete) و همگام‌سازی دلتا (Delta Sync):**
   - هر جدول دارای فیلدهای `created_at`، `updated_at`، `is_deleted` و `deleted_at` است.
   - روی فیلد `updated_at` تمامی جداول ایندکس قرار داده شده تا درخواست‌های همگام‌سازی آفلاین موبایل (`/api/sync/pull?since=...`) به صورت بهینه و در کسری از ثانیه اجرا شوند.

5. **قیود اعتبارسنجی (CHECK Constraints):**
   - پی‌اچ خاک و آب: `CHECK (ph >= 0 AND ph <= 14)`
   - مساحت قطعات و هدایت الکتریکی: `CHECK (area_hectares >= 0)` و `CHECK (ec >= 0)`
   - هزینه‌های اجرایی: `CHECK (cost >= 0)`
   - مختصات جغرافیایی: `CHECK (latitude BETWEEN -90 AND 90)` و `CHECK (longitude BETWEEN -180 AND 180)`

6. **امنیت رمزهای عبور:**
   - رمزهای عبور با الگوریتم امن **bcrypt** با Salt استاندارد هش شده و ذخیره می‌گردند.

---

## متغیرهای محیطی اتصال در cPanel

### ۱. اتصال به PostgreSQL (اولویت اول و پیش‌فرض)

برای اتصال سایت به دیتابیس PostgreSQL در cPanel، متغیرهای زیر را در فایل `.env` (در پوشه `repositories/agrimanage`) یا در بخش **Setup Node.js App → Environment variables** تنظیم و سپس برنامه را **Restart** کنید:

```env
PGHOST=localhost
PGPORT=5432
PGDATABASE=mjzgukzg_agrimanage
PGUSER=your_postgres_username
PGPASSWORD=your_postgres_password
PGSSL=false
```

- پس از اتصال موفق، جداول اصلی سامانه به صورت خودکار (Idempotent) ساخته می‌شوند. در صورت نیاز به اجرای دستی اسکیما، فایل `cpanel_postgres_schema.sql` نیز در ریشه مخزن آماده است.

### ۲. اتصال به MySQL (جایگزین اختیاری)

چنانچه متغیرهای PostgreSQL تنظیم نباشند، سرور متغیرهای MySQL را بررسی می‌کند:

```env
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=yourcpanel_agrimanage
MYSQL_USER=yourcpanel_dbuser
MYSQL_PASSWORD=your_secure_db_password
```

چنانچه هیچ‌کدام از متغیرهای فوق تنظیم نباشند، سرور به طور خودکار و بدون ایجاد وقفه به حالت محلی (`agri_storage.json`) تغییر وضعیت می‌دهد.
