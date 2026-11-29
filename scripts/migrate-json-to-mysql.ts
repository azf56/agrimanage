import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {
  isMySQLConfigured,
  getPool,
  testConnection,
  toGregorianDate,
  toGregorianDateTime,
  ensureId
} from '../db';

dotenv.config();

interface MigrationStats {
  table: string;
  transferred: number;
  skipped: number;
  errors: string[];
}

async function runMigration() {
  console.log('================================================================');
  console.log('   آغاز انتقال داده‌ها از agri_storage.json به پایگاه داده MySQL');
  console.log('================================================================\n');

  if (!isMySQLConfigured()) {
    console.error('❌ خطا: متغیرهای محیطی اتصال به MySQL تنظیم نشده‌اند.');
    console.error('لطفاً متغیرهای زیر را در فایل .env یا متغیرهای محیطی هاست تنظیم کنید:');
    console.error('  - MYSQL_HOST\n  - MYSQL_PORT (پیش‌فرض ۳۳۰۶)\n  - MYSQL_DATABASE\n  - MYSQL_USER\n  - MYSQL_PASSWORD\n');
    process.exit(1);
  }

  const connTest = await testConnection();
  if (!connTest.success) {
    console.error(`❌ خطا در اتصال به MySQL: ${connTest.message}`);
    process.exit(1);
  }

  console.log(`✅ ${connTest.message} (نسخه سرور: ${connTest.version})\n`);

  const storageFilePath = path.join(process.cwd(), 'agri_storage.json');
  if (!fs.existsSync(storageFilePath)) {
    console.error(`❌ فایل ذخیره‌ساز ${storageFilePath} یافت نشد.`);
    process.exit(1);
  }

  const rawJson = fs.readFileSync(storageFilePath, 'utf8');
  let data: any;
  try {
    data = JSON.parse(rawJson);
  } catch (err: any) {
    console.error('❌ خطا در پارس کردن فایل JSON:', err.message);
    process.exit(1);
  }

  const pool = getPool();
  const stats: Record<string, MigrationStats> = {};

  function initStats(table: string) {
    stats[table] = { table, transferred: 0, skipped: 0, errors: [] };
  }

  // ----------------------------------------------------------------------------
  // 1. Users Migration (with bcrypt password hashing)
  // ----------------------------------------------------------------------------
  initStats('users');
  console.log('⏳ در حال انتقال کاربران (users) و هش کردن رمزها با bcrypt...');
  const users = data.users || [];
  for (const u of users) {
    try {
      if (!u.id || !u.username) {
        stats.users.skipped++;
        stats.users.errors.push(`کاربر فاقد شناسه یا نام کاربری: ${JSON.stringify(u)}`);
        continue;
      }

      // Hash password with bcrypt
      let passwordHash = u.password_hash;
      if (!passwordHash) {
        const plainPassword = u.password || '123';
        passwordHash = bcrypt.hashSync(plainPassword, 10);
      }

      await pool.query(
        `INSERT INTO users (id, username, password_hash, name, role, is_active, is_first_login)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name), role = VALUES(role), password_hash = VALUES(password_hash), is_deleted = 0`,
        [
          String(u.id),
          String(u.username).trim(),
          passwordHash,
          u.name || 'کاربر سامانه',
          u.role || 'farmer',
          u.isActive !== false ? 1 : 0,
          u.isFirstLogin ? 1 : 0
        ]
      );
      stats.users.transferred++;
    } catch (err: any) {
      stats.users.skipped++;
      stats.users.errors.push(`کاربر ${u.username}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // 2. Owners Migration
  // ----------------------------------------------------------------------------
  initStats('owners');
  console.log('⏳ در حال انتقال مالکان و باغداران (owners)...');
  const owners = data.owners || [];
  for (const o of owners) {
    try {
      if (!o.id || !o.name) {
        stats.owners.skipped++;
        stats.owners.errors.push(`مالک فاقد شناسه یا نام: ${JSON.stringify(o)}`);
        continue;
      }

      await pool.query(
        `INSERT INTO owners (id, name, national_id, mobile, phone, user_id)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name), national_id = VALUES(national_id), mobile = VALUES(mobile),
           phone = VALUES(phone), user_id = VALUES(user_id), is_deleted = 0`,
        [
          String(o.id),
          String(o.name).trim(),
          o.nationalId ? String(o.nationalId).trim() : null,
          o.mobile ? String(o.mobile).trim() : '',
          o.phone ? String(o.phone).trim() : null,
          o.userId ? String(o.userId) : null
        ]
      );
      stats.owners.transferred++;
    } catch (err: any) {
      stats.owners.skipped++;
      stats.owners.errors.push(`مالک ${o.name}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // 3. Water Sources & Water Analyses (Normalized)
  // ----------------------------------------------------------------------------
  initStats('water_sources');
  initStats('water_analyses');
  console.log('⏳ در حال انتقال منابع آب (water_sources) و تفکیک تاریخچه آنالیز آب (water_analyses)...');
  const waterSources = data.water_sources || data.waterSources || [];
  for (const ws of waterSources) {
    try {
      if (!ws.id || !ws.name) {
        stats.water_sources.skipped++;
        stats.water_sources.errors.push(`منبع آب فاقد شناسه یا نام: ${JSON.stringify(ws)}`);
        continue;
      }

      const wellDepth = ws.wellDepth !== undefined && ws.wellDepth !== null ? Number(ws.wellDepth) : null;
      const lat = ws.latitude !== undefined && ws.latitude !== null ? Number(ws.latitude) : null;
      const lng = ws.longitude !== undefined && ws.longitude !== null ? Number(ws.longitude) : null;

      await pool.query(
        `INSERT INTO water_sources (id, owner_id, name, well_depth, flow_rate, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name), well_depth = VALUES(well_depth), flow_rate = VALUES(flow_rate),
           latitude = VALUES(latitude), longitude = VALUES(longitude), is_deleted = 0`,
        [
          String(ws.id),
          ws.ownerId ? String(ws.ownerId) : null,
          String(ws.name).trim(),
          wellDepth,
          ws.flowRate ? String(ws.flowRate) : null,
          lat,
          lng
        ]
      );
      stats.water_sources.transferred++;

      // Separate Water Quality metrics into water_analyses table
      const ec = ws.waterEc ? Number(String(ws.waterEc).replace(/[^\d.]/g, '')) : null;
      const ph = ws.waterPh ? Number(String(ws.waterPh).replace(/[^\d.]/g, '')) : null;
      const sar = ws.waterSar ? Number(String(ws.waterSar).replace(/[^\d.]/g, '')) : null;

      if (ec !== null || ph !== null || sar !== null) {
        const analysisId = ensureId();
        await pool.query(
          `INSERT INTO water_analyses (id, water_source_id, analysis_date, ec, ph, sar, notes)
           VALUES (?, ?, CURDATE(), ?, ?, ?, ?)`,
          [analysisId, String(ws.id), ec, ph, sar, 'انتقال اولیه مشخصات کیفی منبع آب از فایل ذخیره‌ساز']
        );
        stats.water_analyses.transferred++;
      }
    } catch (err: any) {
      stats.water_sources.skipped++;
      stats.water_sources.errors.push(`منبع آب ${ws.name}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // 4. Lands Migration
  // ----------------------------------------------------------------------------
  initStats('lands');
  console.log('⏳ در حال انتقال قطعات باغات پسته (lands)...');
  const lands = data.lands || [];
  for (const l of lands) {
    try {
      if (!l.id || !l.name) {
        stats.lands.skipped++;
        stats.lands.errors.push(`قطعه باغ فاقد شناسه یا نام: ${JSON.stringify(l)}`);
        continue;
      }

      const area = Number(l.areaHectares ?? l.area ?? 0);
      const ownerId = String(l.ownerId || l.farmerId || '1');
      const waterSourceId = l.waterSourceId ? String(l.waterSourceId) : null;
      const lat = l.latitude !== undefined && l.latitude !== null ? Number(l.latitude) : null;
      const lng = l.longitude !== undefined && l.longitude !== null ? Number(l.longitude) : null;

      await pool.query(
        `INSERT INTO lands (
          id, name, title, area_hectares, owner_id, water_source_id,
          pistachio_rootstock, planting_year, irrigation_system, irrigation_period,
          latitude, longitude, osm_url, google_map_url, location, crop_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          name = VALUES(name), title = VALUES(title), area_hectares = VALUES(area_hectares),
          owner_id = VALUES(owner_id), water_source_id = VALUES(water_source_id),
          pistachio_rootstock = VALUES(pistachio_rootstock), planting_year = VALUES(planting_year),
          irrigation_system = VALUES(irrigation_system), irrigation_period = VALUES(irrigation_period),
          latitude = VALUES(latitude), longitude = VALUES(longitude),
          osm_url = VALUES(osm_url), google_map_url = VALUES(google_map_url),
          location = VALUES(location), crop_type = VALUES(crop_type), is_deleted = 0`,
        [
          String(l.id),
          String(l.name || l.title).trim(),
          l.title ? String(l.title).trim() : String(l.name).trim(),
          area,
          ownerId,
          waterSourceId,
          l.pistachioRootstock ? String(l.pistachioRootstock).trim() : 'اکبری',
          l.plantingYear ? Number(l.plantingYear) : null,
          l.irrigationSystem ? String(l.irrigationSystem).trim() : 'قطره‌ای',
          l.irrigationPeriod ? String(l.irrigationPeriod).trim() : '۲۴ روزه',
          lat,
          lng,
          l.osmUrl ? String(l.osmUrl) : null,
          l.googleMapUrl ? String(l.googleMapUrl) : null,
          l.location ? String(l.location) : null,
          l.cropType ? String(l.cropType) : 'پسته'
        ]
      );
      stats.lands.transferred++;
    } catch (err: any) {
      stats.lands.skipped++;
      stats.lands.errors.push(`قطعه ${l.name}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // 5. Visits Migration (Gregorian Date Conversion)
  // ----------------------------------------------------------------------------
  initStats('visits');
  console.log('⏳ در حال انتقال پایش‌ها و بازدیدها (visits) و تبدیل تاریخ‌های شمسی به میلادی...');
  const visits = data.visits || [];
  for (const v of visits) {
    try {
      if (!v.id || !v.landId) {
        stats.visits.skipped++;
        stats.visits.errors.push(`بازدید فاقد شناسه یا شناسه باغ: ${JSON.stringify(v)}`);
        continue;
      }

      const gVisitDate = toGregorianDate(v.visitDate) || new Date().toISOString().slice(0, 10);
      const gNextVisitDate = toGregorianDate(v.nextVisitDate);
      const gConvertedAt = toGregorianDateTime(v.convertedAt);

      await pool.query(
        `INSERT INTO visits (
          id, land_id, visit_date, crop_year_status, growth_stage,
          psyllid, psylla_density, stinkbug_status, twig_borer_status, seed_wasp_status,
          trunk_borer_status, leopard_moth_status, carob_moth_status, scale_insect_status,
          gall_aphid_status, aphid_status, leafminer_status, other_pests,
          spider_mite_status, other_folivorous_mites_status, mite_status,
          verticillium_status, gummosis, dieback, alternaria_status, aspergillus_status,
          septoria_status, armillaria_status, powdery_mildew_status, botrytis_status,
          root_rot_status, bacterial_blight_status, crown_gall_status, canker_status,
          witches_broom_status, root_knot_nematode_status,
          salinity_injury, spring_frost_status, blanking_and_non_splitting_status,
          zinc_boron_deficiency_status, sunburn_status, wind_damage,
          tree_vigor, fruit_load, early_splitting, blanking_rate,
          irrigation_status, soil_moisture, nutrient_deficiency, weed_status,
          temperature, humidity, wind_speed, weather_condition,
          visit_duration_min, photos_taken, ipm_applied, lab_sample_taken,
          next_visit_date, private_note, expert_recommendation, is_approved,
          converted_to_task_id, converted_at, created_offline
        ) VALUES (
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?
        )
        ON DUPLICATE KEY UPDATE
          visit_date = VALUES(visit_date), expert_recommendation = VALUES(expert_recommendation),
          is_approved = VALUES(is_approved), is_deleted = 0`,
        [
          String(v.id), String(v.landId), gVisitDate, v.cropYearStatus || null, v.growthStage || null,
          v.psyllid || null, v.psyllaDensity || null, v.stinkbugStatus || null, v.twigBorerStatus || null, v.seedWaspStatus || null,
          v.trunkBorerStatus || null, v.leopardMothStatus || null, v.carobMothStatus || null, v.scaleInsectStatus || null,
          v.gallAphidStatus || null, v.aphidStatus || null, v.leafminerStatus || null, v.otherPests || null,
          v.spiderMiteStatus || null, v.otherFolivorousMitesStatus || null, v.miteStatus || null,
          v.verticilliumStatus || null, v.gummosis || null, v.dieback || null, v.alternariaStatus || null, v.aspergillusStatus || null,
          v.septoriaStatus || null, v.armillariaStatus || null, v.powderyMildewStatus || null, v.botrytisStatus || null,
          v.rootRotStatus || null, v.bacterialBlightStatus || null, v.crownGallStatus || null, v.cankerStatus || null,
          v.witchesBroomStatus || null, v.rootKnotNematodeStatus || null,
          v.salinityInjury || null, v.springFrostStatus || null, v.blankingAndNonSplittingStatus || null,
          v.zincBoronDeficiencyStatus || null, v.sunburnStatus || null, v.windDamage || null,
          v.treeVigor || null, v.fruitLoad || null, v.earlySplitting || null, v.blankingRate || null,
          v.irrigationStatus || null, v.soilMoisture || null, v.nutrientDeficiency || null, v.weedStatus || null,
          v.temperature !== undefined ? Number(v.temperature) : null,
          v.humidity !== undefined ? Number(v.humidity) : null,
          v.windSpeed !== undefined ? Number(v.windSpeed) : null,
          v.weatherCondition || null,
          v.visitDurationMin !== undefined ? Number(v.visitDurationMin) : null,
          v.photosTaken ? Number(v.photosTaken) : 0,
          v.ipmApplied || null,
          v.labSampleTaken ? 1 : 0,
          gNextVisitDate,
          v.privateNote || null,
          v.expertRecommendation || null,
          v.isApproved ? 1 : 0,
          v.convertedToTaskId ? String(v.convertedToTaskId) : null,
          gConvertedAt,
          0
        ]
      );
      stats.visits.transferred++;
    } catch (err: any) {
      stats.visits.skipped++;
      stats.visits.errors.push(`بازدید ${v.id}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // 6. Lab Analyses & Attachments
  // ----------------------------------------------------------------------------
  initStats('lab_analyses');
  initStats('lab_attachments');
  console.log('⏳ در حال انتقال آزمایش‌های خاک و برگ (lab_analyses) و استخراج ضمائم به دیسک...');
  const labAnalyses = data.lab_analyses || data.labAnalyses || [];
  const uploadsDir = path.join(process.cwd(), 'uploads', 'lab_attachments');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  for (const la of labAnalyses) {
    try {
      if (!la.id || !la.landId) {
        stats.lab_analyses.skipped++;
        stats.lab_analyses.errors.push(`آزمایش فاقد شناسه یا شناسه باغ: ${JSON.stringify(la)}`);
        continue;
      }

      const gDate = toGregorianDate(la.analysisDate) || new Date().toISOString().slice(0, 10);
      await pool.query(
        `INSERT INTO lab_analyses (
          id, land_id, analysis_date,
          soil_ec, soil_ph, soil_texture, soil_tnv, soil_oc, soil_sar,
          leaf_n, leaf_p, leaf_ref_k, leaf_fe, leaf_zn, leaf_b,
          leaf_interpretation
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE analysis_date = VALUES(analysis_date), is_deleted = 0`,
        [
          String(la.id), String(la.landId), gDate,
          la.soilEc !== undefined ? Number(la.soilEc) : null,
          la.soilPh !== undefined ? Number(la.soilPh) : null,
          la.soilTexture || null,
          la.soilTnv !== undefined ? Number(la.soilTnv) : null,
          la.soilOc !== undefined ? Number(la.soilOc) : null,
          la.soilSar !== undefined ? Number(la.soilSar) : null,
          la.leafN !== undefined ? Number(la.leafN) : null,
          la.leafP !== undefined ? Number(la.leafP) : null,
          la.leafRefK !== undefined ? Number(la.leafRefK) : null,
          la.leafFe !== undefined ? Number(la.leafFe) : null,
          la.leafZn !== undefined ? Number(la.leafZn) : null,
          la.leafB !== undefined ? Number(la.leafB) : null,
          la.leafInterpretation || null
        ]
      );
      stats.lab_analyses.transferred++;

      // If base64 attachment exists, write to disk and register in lab_attachments table
      if (la.attachment && la.attachment.data) {
        try {
          const rawBase64 = la.attachment.data.replace(/^data:[^;]+;base64,/, '');
          const buffer = Buffer.from(rawBase64, 'base64');
          const ext = la.attachment.type?.includes('pdf') ? '.pdf' : '.png';
          const fileName = `${la.id}_${Date.now()}${ext}`;
          const diskPath = path.join(uploadsDir, fileName);
          fs.writeFileSync(diskPath, buffer);

          const attachmentId = ensureId();
          await pool.query(
            `INSERT INTO lab_attachments (id, lab_analysis_id, file_name, mime_type, file_path)
             VALUES (?, ?, ?, ?, ?)`,
            [attachmentId, String(la.id), la.attachment.name || fileName, la.attachment.type || 'application/octet-stream', `/uploads/lab_attachments/${fileName}`]
          );
          stats.lab_attachments.transferred++;
        } catch (attErr: any) {
          stats.lab_attachments.skipped++;
          stats.lab_attachments.errors.push(`پیوست آزمایش ${la.id}: ${attErr.message}`);
        }
      }
    } catch (err: any) {
      stats.lab_analyses.skipped++;
      stats.lab_analyses.errors.push(`آزمایش ${la.id}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // 7. Tasks Migration
  // ----------------------------------------------------------------------------
  initStats('tasks');
  console.log('⏳ در حال انتقال دستورالعمل‌ها و وظایف (tasks)...');
  const tasks = data.tasks || [];
  for (const t of tasks) {
    try {
      if (!t.id || !t.title) {
        stats.tasks.skipped++;
        stats.tasks.errors.push(`وظیفه فاقد شناسه یا عنوان: ${JSON.stringify(t)}`);
        continue;
      }

      const gVisitDate = toGregorianDate(t.visitDate);
      const gDueDate = toGregorianDate(t.dueDate);
      const gFarmerDoneAt = toGregorianDateTime(t.farmerDoneAt);
      const gConfirmedAt = toGregorianDateTime(t.confirmedAt);

      await pool.query(
        `INSERT INTO tasks (
          id, land_id, visit_id, source_recommendation, visit_date,
          category, title, description, due_date,
          created_by, created_by_name,
          farmer_done, farmer_done_at, farmer_note,
          is_confirmed, confirmed_by, confirmed_by_name, confirmed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE title = VALUES(title), is_deleted = 0`,
        [
          String(t.id), String(t.landId || '1'), t.visitId ? String(t.visitId) : null,
          t.sourceRecommendation || null, gVisitDate,
          t.category || 'pest_control', String(t.title).trim(), t.description || null, gDueDate,
          String(t.createdBy || '1'), t.createdByName || null,
          t.farmerDone ? 1 : 0, gFarmerDoneAt, t.farmerNote || null,
          t.isConfirmed ? 1 : 0, t.confirmedBy ? String(t.confirmedBy) : null, t.confirmedByName || null, gConfirmedAt
        ]
      );
      stats.tasks.transferred++;
    } catch (err: any) {
      stats.tasks.skipped++;
      stats.tasks.errors.push(`وظیفه ${t.id}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // 8. Messages Migration
  // ----------------------------------------------------------------------------
  initStats('messages');
  console.log('⏳ در حال انتقال پیام‌ها و مکاتبات (messages)...');
  const messages = data.messages || [];
  for (const m of messages) {
    try {
      if (!m.id) {
        stats.messages.skipped++;
        continue;
      }

      const gCreatedAt = toGregorianDateTime(m.createdAt) || new Date().toISOString().slice(0, 19).replace('T', ' ');
      await pool.query(
        `INSERT INTO messages (id, owner_id, sender_role, sender_id, sender_name, text, image_path, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE text = VALUES(text), is_deleted = 0`,
        [
          String(m.id), String(m.ownerId || '1'), m.senderRole || 'expert', String(m.senderId || '1'),
          m.senderName || null, m.text || null, m.imagePath || null, m.isRead ? 1 : 0, gCreatedAt
        ]
      );
      stats.messages.transferred++;
    } catch (err: any) {
      stats.messages.skipped++;
      stats.messages.errors.push(`پیام ${m.id}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // 9. Lookups, OpTypes, Operations, Products, Consultations
  // ----------------------------------------------------------------------------
  initStats('lookups');
  console.log('⏳ در حال انتقال پایه‌ها و اصطلاحات (lookups)...');
  const lookups = data.lookups || [];
  for (const lk of lookups) {
    try {
      if (!lk.id || !lk.title) {
        stats.lookups.skipped++;
        continue;
      }
      await pool.query(
        `INSERT INTO lookups (id, category, title, code, scientific_name, description, recommended_stage, tag, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE title = VALUES(title), is_deleted = 0`,
        [
          String(lk.id), lk.category || 'fertilizers', String(lk.title).trim(),
          lk.code || null, lk.scientificName || null, lk.description || null,
          lk.recommendedStage || null, lk.tag || null, lk.isActive !== false ? 1 : 0, lk.order || 0
        ]
      );
      stats.lookups.transferred++;
    } catch (err: any) {
      stats.lookups.skipped++;
      stats.lookups.errors.push(`آیتم پایه ${lk.title}: ${err.message}`);
    }
  }

  initStats('operations');
  console.log('⏳ در حال انتقال عملیات و هزینه‌ها (operations)...');
  const operations = data.operations || [];
  for (const op of operations) {
    try {
      if (!op.id || !op.title) {
        stats.operations.skipped++;
        continue;
      }
      const gDate = toGregorianDate(op.date) || new Date().toISOString().slice(0, 10);
      await pool.query(
        `INSERT INTO operations (id, land_id, date, type_id, title, description, materials_used, cost)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE title = VALUES(title), cost = VALUES(cost), is_deleted = 0`,
        [
          String(op.id), String(op.landId || '1'), gDate, String(op.typeId || '1'),
          String(op.title).trim(), op.description || '', op.materialsUsed || null, Number(op.cost || 0)
        ]
      );
      stats.operations.transferred++;
    } catch (err: any) {
      stats.operations.skipped++;
      stats.operations.errors.push(`عملیات ${op.id}: ${err.message}`);
    }
  }

  // ----------------------------------------------------------------------------
  // Final Migration Report
  // ----------------------------------------------------------------------------
  console.log('\n================================================================');
  console.log('              گزارش نهایی انتقال داده‌ها (Migration Report)     ');
  console.log('================================================================');
  console.log('جدول                 | منتقل‌شده (Transferred) | رد شده (Skipped)');
  console.log('---------------------|--------------------------|-----------------');

  let totalTransferred = 0;
  let totalSkipped = 0;

  for (const [tbl, st] of Object.entries(stats)) {
    totalTransferred += st.transferred;
    totalSkipped += st.skipped;
    const namePad = tbl.padEnd(20, ' ');
    const transPad = String(st.transferred).padStart(24, ' ');
    const skipPad = String(st.skipped).padStart(15, ' ');
    console.log(`${namePad} | ${transPad} | ${skipPad}`);
  }

  console.log('---------------------|--------------------------|-----------------');
  console.log(`مجموع کل             | ${String(totalTransferred).padStart(24, ' ')} | ${String(totalSkipped).padStart(15, ' ')}`);
  console.log('================================================================\n');

  const errorTables = Object.values(stats).filter(s => s.errors.length > 0);
  if (errorTables.length > 0) {
    console.log('⚠️ خطاهای رخ‌داده در حین انتقال رکوردهای ردشده:');
    for (const et of errorTables) {
      console.log(`\n• جدول [${et.table}]:`);
      et.errors.slice(0, 5).forEach(e => console.log(`   - ${e}`));
      if (et.errors.length > 5) {
        console.log(`   ... و ${et.errors.length - 5} خطای دیگر.`);
      }
    }
  } else {
    console.log('🎉 تمام رکوردها با موفقیت، بدون خطا و با رعایت استانداردهای جامع منتقل گردیدند.');
  }

  await pool.end();
  process.exit(0);
}

runMigration().catch(err => {
  console.error('Fatal Migration Error:', err);
  process.exit(1);
});
