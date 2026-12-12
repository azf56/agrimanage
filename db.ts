import mysql, { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { jalaliToGregorian, gregorianToJalali, formatJalali, toPersianNumbers } from './jalaliDate';
import {
  User,
  SubscriptionStatus,
  Owner,
  WaterSource,
  Land,
  Visit,
  LabAnalysis,
  Task,
  Message,
  LookupItem,
  OpType,
  Operation,
  MarketProduct,
  Consultation
} from './types';

dotenv.config();

// ==============================================================================
// 1. Connection Pool & Configuration
// Reads exclusively from environment variables: MYSQL_HOST, MYSQL_PORT, etc.
// ==============================================================================

const MYSQL_HOST = process.env.MYSQL_HOST;
const MYSQL_PORT = process.env.MYSQL_PORT ? parseInt(process.env.MYSQL_PORT, 10) : 3306;
const MYSQL_DATABASE = process.env.MYSQL_DATABASE;
const MYSQL_USER = process.env.MYSQL_USER;
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD;

export function isMySQLConfigured(): boolean {
  return Boolean(MYSQL_HOST && MYSQL_DATABASE && MYSQL_USER);
}

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    if (!isMySQLConfigured()) {
      throw new Error('تنظیمات پایگاه داده MySQL در متغیرهای محیطی یافت نشد.');
    }
    pool = mysql.createPool({
      host: MYSQL_HOST,
      port: MYSQL_PORT,
      user: MYSQL_USER,
      password: MYSQL_PASSWORD,
      database: MYSQL_DATABASE,
      waitForConnections: true,
      connectionLimit: 15,
      maxIdle: 10,
      idleTimeout: 60000,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
      charset: 'utf8mb4'
    });
  }
  return pool;
}

export async function testConnection(): Promise<{ success: boolean; message: string; version?: string }> {
  if (!isMySQLConfigured()) {
    return { success: false, message: 'متغیرهای محیطی MySQL تنظیم نشده‌اند.' };
  }
  try {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>('SELECT VERSION() AS ver, DATABASE() AS db');
    const ver = rows[0]?.ver || 'Unknown';
    const db = rows[0]?.db || MYSQL_DATABASE;
    return {
      success: true,
      message: `اتصال با موفقیت برقرار شد. دیتابیس: ${db}`,
      version: ver
    };
  } catch (err: any) {
    return {
      success: false,
      message: `خطای اتصال به MySQL: ${err.message || 'ناشناخته'}`
    };
  }
}

// ==============================================================================
// 2. Date Conversion Helpers
// Converts Persian date strings to standard Gregorian SQL DATE/DATETIME on write,
// and formats back to Persian strings on API read.
// ==============================================================================

export function toGregorianDate(val: any): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (!str) return null;

  // Convert Persian/Arabic digits to English
  const eng = str
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());

  // Already Gregorian YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(eng)) {
    return eng.slice(0, 10);
  }

  // Solar Hijri format: YYYY/MM/DD or YYYY-MM-DD (years 1300-1499)
  const match = eng.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (match) {
    const jy = parseInt(match[1], 10);
    const jm = parseInt(match[2], 10);
    const jd = parseInt(match[3], 10);
    if (jy >= 1300 && jy <= 1500) {
      try {
        const { year, month, day } = jalaliToGregorian(jy, jm, jd);
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      } catch {
        return null;
      }
    }
  }

  return null;
}

export function toGregorianDateTime(val: any): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    return val.toISOString().slice(0, 19).replace('T', ' ');
  }
  const str = String(val).trim();
  if (!str) return null;

  const eng = str
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());

  // Standard ISO / SQL datetime
  if (/^\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}/.test(eng)) {
    return eng.slice(0, 19).replace('T', ' ');
  }

  // Gregorian date-only YYYY-MM-DD (year >= 1900)
  if (/^(19|20)\d{2}-\d{2}-\d{2}$/.test(eng)) {
    return `${eng} 00:00:00`;
  }

  // Solar Hijri with time e.g. "1404/02/16 10:30"
  const match = eng.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[\sT](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (match) {
    const jy = parseInt(match[1], 10);
    const jm = parseInt(match[2], 10);
    const jd = parseInt(match[3], 10);
    const hh = match[4] ? String(match[4]).padStart(2, '0') : '00';
    const mm = match[5] ? String(match[5]).padStart(2, '0') : '00';
    const ss = match[6] ? String(match[6]).padStart(2, '0') : '00';

    if (jy >= 1300 && jy <= 1500) {
      try {
        const { year, month, day } = jalaliToGregorian(jy, jm, jd);
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${hh}:${mm}:${ss}`;
      } catch {
        return null;
      }
    }
  }

  return null;
}

export function toJalaliString(val: any): string {
  if (!val) return '';
  if (val instanceof Date) {
    const j = gregorianToJalali(val.getFullYear(), val.getMonth() + 1, val.getDate());
    return formatJalali(j, true);
  }
  const str = String(val).trim();
  if (!str) return '';

  // Already Persian formatted
  if (str.startsWith('۱۴') || str.startsWith('۱۳')) {
    return str;
  }

  // Parse YYYY-MM-DD
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const gy = parseInt(match[1], 10);
    const gm = parseInt(match[2], 10);
    const gd = parseInt(match[3], 10);
    if (gy > 1900) {
      const j = gregorianToJalali(gy, gm, gd);
      return formatJalali(j, true);
    }
  }

  return str;
}

// Generate standard 36-char UUID or preserve existing ID
export function ensureId(id?: string): string {
  if (id && String(id).trim().length > 0) return String(id).trim();
  // Generate random RFC4122 v4 compliant UUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Helper to convert empty string / undefined to null for SQL columns
function cleanVal(v: any) {
  if (v === undefined || v === '') return null;
  return v;
}

// ==============================================================================
// 3. Repositories
// ==============================================================================

// ------------------------------------------------------------------------------
// Users Repository
// ------------------------------------------------------------------------------
function mapUserRow(r: RowDataPacket): User {
  return {
    id: r.id,
    username: r.username,
    name: r.name,
    role: r.role,
    ownerId: r.owner_id || undefined,
    isFirstLogin: Boolean(r.is_first_login),
    subscriptionStatus: (r.subscription_status || 'none') as SubscriptionStatus,
    subscriptionPlan: r.subscription_plan || null,
    subscriptionStartsAt: r.subscription_starts_at ? new Date(r.subscription_starts_at).toISOString() : null,
    subscriptionEndsAt: r.subscription_ends_at ? new Date(r.subscription_ends_at).toISOString() : null
  };
}

export const UsersRepo = {
  async getAll(): Promise<User[]> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT u.id, u.username, u.name, u.role, u.is_active, u.is_first_login,
              u.subscription_status, u.subscription_plan, u.subscription_starts_at, u.subscription_ends_at,
              o.id AS owner_id
       FROM users u
       LEFT JOIN owners o ON o.user_id = u.id AND o.is_deleted = 0
       WHERE u.is_deleted = 0
       ORDER BY u.created_at ASC`
    );
    return rows.map(mapUserRow);
  },

  async findById(id: string): Promise<User | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT u.id, u.username, u.name, u.role, u.is_active, u.is_first_login,
              u.subscription_status, u.subscription_plan, u.subscription_starts_at, u.subscription_ends_at,
              o.id AS owner_id
       FROM users u
       LEFT JOIN owners o ON o.user_id = u.id AND o.is_deleted = 0
       WHERE u.id = ? AND u.is_deleted = 0
       LIMIT 1`,
      [id]
    );
    if (!rows.length) return null;
    return mapUserRow(rows[0]);
  },

  async findByUsername(username: string): Promise<(User & { passwordHash: string }) | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT u.id, u.username, u.password_hash, u.name, u.role, u.is_active, u.is_first_login,
              u.subscription_status, u.subscription_plan, u.subscription_starts_at, u.subscription_ends_at,
              o.id AS owner_id
       FROM users u
       LEFT JOIN owners o ON o.user_id = u.id AND o.is_deleted = 0
       WHERE u.username = ? AND u.is_deleted = 0
       LIMIT 1`,
      [username.trim()]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      ...mapUserRow(r),
      passwordHash: r.password_hash
    };
  },

  async verifyPassword(plain: string, hash: string): Promise<boolean> {
    if (!plain || !hash) return false;
    // Support bcrypt
    if (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$')) {
      return bcrypt.compareSync(plain, hash);
    }
    // Backward compatibility for raw passwords in migration
    return plain === hash;
  },

  async create(user: {
    id?: string;
    username: string;
    password?: string;
    passwordHash?: string;
    name: string;
    role?: string;
    isFirstLogin?: boolean;
    subscriptionStatus?: SubscriptionStatus;
    subscriptionPlan?: string | null;
    subscriptionStartsAt?: string | null;
    subscriptionEndsAt?: string | null;
  }): Promise<User> {
    const p = getPool();
    const id = ensureId(user.id);
    const hash = user.passwordHash || (user.password ? bcrypt.hashSync(user.password, 10) : bcrypt.hashSync('123', 10));
    const subStatus: SubscriptionStatus = user.subscriptionStatus || 'none';
    const subPlan = cleanVal(user.subscriptionPlan);
    const subStart = toGregorianDateTime(user.subscriptionStartsAt);
    const subEnd = toGregorianDateTime(user.subscriptionEndsAt);

    await p.query(
      `INSERT INTO users (id, username, password_hash, name, role, is_first_login, subscription_status, subscription_plan, subscription_starts_at, subscription_ends_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), role = VALUES(role), is_deleted = 0`,
      [id, user.username, hash, user.name, user.role || 'farmer', user.isFirstLogin ? 1 : 0, subStatus, subPlan, subStart, subEnd]
    );
    return {
      id,
      username: user.username,
      name: user.name,
      role: (user.role as any) || 'farmer',
      isFirstLogin: Boolean(user.isFirstLogin),
      subscriptionStatus: subStatus,
      subscriptionPlan: subPlan,
      subscriptionStartsAt: user.subscriptionStartsAt || null,
      subscriptionEndsAt: user.subscriptionEndsAt || null
    };
  },

  async update(id: string, fields: Partial<User & { password?: string }>): Promise<void> {
    const p = getPool();
    const updates: string[] = [];
    const values: any[] = [];

    if (fields.name !== undefined) {
      updates.push('name = ?');
      values.push(fields.name);
    }
    if (fields.role !== undefined) {
      updates.push('role = ?');
      values.push(fields.role);
    }
    if (fields.password !== undefined && fields.password) {
      updates.push('password_hash = ?');
      values.push(bcrypt.hashSync(fields.password, 10));
    }
    if (fields.isFirstLogin !== undefined) {
      updates.push('is_first_login = ?');
      values.push(fields.isFirstLogin ? 1 : 0);
    }
    if (fields.subscriptionStatus !== undefined) {
      updates.push('subscription_status = ?');
      values.push(fields.subscriptionStatus);
    }
    if (fields.subscriptionPlan !== undefined) {
      updates.push('subscription_plan = ?');
      values.push(cleanVal(fields.subscriptionPlan));
    }
    if (fields.subscriptionStartsAt !== undefined) {
      updates.push('subscription_starts_at = ?');
      values.push(fields.subscriptionStartsAt ? toGregorianDateTime(fields.subscriptionStartsAt) : null);
    }
    if (fields.subscriptionEndsAt !== undefined) {
      updates.push('subscription_ends_at = ?');
      values.push(fields.subscriptionEndsAt ? toGregorianDateTime(fields.subscriptionEndsAt) : null);
    }

    if (!updates.length) return;
    values.push(id);
    await p.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE users SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

// ------------------------------------------------------------------------------
// Owners Repository
// ------------------------------------------------------------------------------
export function normalizeMobile(m?: string | null): string {
  if (!m) return '';
  const eng = m.toString()
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
  const clean = eng.replace(/[\s\-\+]/g, '');
  if (clean.startsWith('0098')) return '0' + clean.slice(4);
  if (clean.startsWith('98') && clean.length === 12) return '0' + clean.slice(2);
  if (!clean.startsWith('0') && clean.length === 10) return '0' + clean;
  return clean;
}

export const OwnersRepo = {
  async getAll(since?: string): Promise<Owner[]> {
    const p = getPool();
    let sql = `SELECT * FROM owners WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY created_at ASC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      name: r.name,
      nationalId: r.national_id || '',
      mobile: r.mobile,
      phone: r.phone || '',
      userId: r.user_id || undefined,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined
    }));
  },

  async getById(id: string): Promise<Owner | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(`SELECT * FROM owners WHERE id = ? AND is_deleted = 0 LIMIT 1`, [id]);
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      name: r.name,
      nationalId: r.national_id || '',
      mobile: r.mobile,
      phone: r.phone || '',
      userId: r.user_id || undefined,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined
    };
  },

  async findByMobile(mobile: string): Promise<Owner | null> {
    const p = getPool();
    const normMobile = normalizeMobile(mobile);
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT * FROM owners WHERE (mobile = ? OR mobile = ?) AND is_deleted = 0 LIMIT 1`,
      [normMobile, mobile.trim()]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      name: r.name,
      nationalId: r.national_id || '',
      mobile: r.mobile,
      phone: r.phone || '',
      userId: r.user_id || undefined
    };
  },

  async findByNationalId(nationalId: string): Promise<Owner | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT * FROM owners WHERE national_id = ? AND is_deleted = 0 LIMIT 1`,
      [nationalId.trim()]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      name: r.name,
      nationalId: r.national_id || '',
      mobile: r.mobile,
      phone: r.phone || '',
      userId: r.user_id || undefined
    };
  },

  async findByMobileOrNationalId(mobile?: string, nationalId?: string): Promise<Owner | null> {
    const p = getPool();
    const conds: string[] = [];
    const params: any[] = [];
    if (mobile) {
      const normMobile = normalizeMobile(mobile);
      conds.push('(mobile = ? OR mobile = ?)');
      params.push(normMobile, mobile.trim());
    }
    if (nationalId) {
      conds.push('national_id = ?');
      params.push(nationalId.trim());
    }
    if (!conds.length) return null;

    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT * FROM owners WHERE (${conds.join(' OR ')}) AND is_deleted = 0 LIMIT 1`,
      params
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      name: r.name,
      nationalId: r.national_id || '',
      mobile: r.mobile,
      phone: r.phone || '',
      userId: r.user_id || undefined
    };
  },

  async create(o: Partial<Owner>): Promise<Owner> {
    const p = getPool();
    const id = ensureId(o.id);
    const normMobile = normalizeMobile(o.mobile);
    await p.query(
      `INSERT INTO owners (id, name, national_id, mobile, phone, user_id)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), national_id = VALUES(national_id), mobile = VALUES(mobile), phone = VALUES(phone), user_id = VALUES(user_id), is_deleted = 0`,
      [id, o.name || '', cleanVal(o.nationalId), normMobile, cleanVal(o.phone), cleanVal(o.userId)]
    );
    return {
      id,
      name: o.name || '',
      nationalId: o.nationalId || '',
      mobile: normMobile,
      phone: o.phone,
      userId: o.userId
    };
  },

  async update(id: string, fields: Partial<Owner>): Promise<void> {
    const p = getPool();
    const updates: string[] = [];
    const values: any[] = [];

    if (fields.name !== undefined) { updates.push('name = ?'); values.push(fields.name); }
    if (fields.nationalId !== undefined) { updates.push('national_id = ?'); values.push(cleanVal(fields.nationalId)); }
    if (fields.mobile !== undefined) { updates.push('mobile = ?'); values.push(normalizeMobile(fields.mobile)); }
    if (fields.phone !== undefined) { updates.push('phone = ?'); values.push(cleanVal(fields.phone)); }
    if (fields.userId !== undefined) { updates.push('user_id = ?'); values.push(cleanVal(fields.userId)); }

    if (!updates.length) return;
    values.push(id);
    await p.query(`UPDATE owners SET ${updates.join(', ')} WHERE id = ?`, values);
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE owners SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

// ------------------------------------------------------------------------------
// Water Sources & Water Analyses Repository
// ------------------------------------------------------------------------------
export const WaterSourcesRepo = {
  async getAll(since?: string): Promise<WaterSource[]> {
    const p = getPool();
    let sql = `
      SELECT ws.*,
             wa.ec AS water_ec, wa.ph AS water_ph, wa.sar AS water_sar
      FROM water_sources ws
      LEFT JOIN (
        SELECT wa1.water_source_id, wa1.ec, wa1.ph, wa1.sar
        FROM water_analyses wa1
        INNER JOIN (
          SELECT water_source_id, MAX(created_at) AS max_created
          FROM water_analyses
          WHERE is_deleted = 0
          GROUP BY water_source_id
        ) wa2 ON wa1.water_source_id = wa2.water_source_id AND wa1.created_at = wa2.max_created
      ) wa ON wa.water_source_id = ws.id
      WHERE ws.is_deleted = 0
    `;
    const params: any[] = [];
    if (since) {
      sql += ` AND ws.updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY ws.created_at ASC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      name: r.name,
      wellDepth: r.well_depth !== null ? Number(r.well_depth) : undefined,
      flowRate: r.flow_rate || undefined,
      waterEc: r.water_ec !== null ? String(r.water_ec) : undefined,
      waterPh: r.water_ph !== null ? String(r.water_ph) : undefined,
      waterSar: r.water_sar !== null ? String(r.water_sar) : undefined,
      latitude: r.latitude !== null ? Number(r.latitude) : undefined,
      longitude: r.longitude !== null ? Number(r.longitude) : undefined
    }));
  },

  async getById(id: string): Promise<WaterSource | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT ws.*, wa.ec AS water_ec, wa.ph AS water_ph, wa.sar AS water_sar
       FROM water_sources ws
       LEFT JOIN (
         SELECT water_source_id, ec, ph, sar FROM water_analyses
         WHERE water_source_id = ? AND is_deleted = 0 ORDER BY created_at DESC LIMIT 1
       ) wa ON wa.water_source_id = ws.id
       WHERE ws.id = ? AND ws.is_deleted = 0 LIMIT 1`,
      [id, id]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      name: r.name,
      wellDepth: r.well_depth !== null ? Number(r.well_depth) : undefined,
      flowRate: r.flow_rate || undefined,
      waterEc: r.water_ec !== null ? String(r.water_ec) : undefined,
      waterPh: r.water_ph !== null ? String(r.water_ph) : undefined,
      waterSar: r.water_sar !== null ? String(r.water_sar) : undefined,
      latitude: r.latitude !== null ? Number(r.latitude) : undefined,
      longitude: r.longitude !== null ? Number(r.longitude) : undefined
    };
  },

  async create(ws: Partial<WaterSource & { ownerId?: string }>): Promise<WaterSource> {
    const p = getPool();
    const id = ensureId(ws.id);
    await p.query(
      `INSERT INTO water_sources (id, owner_id, name, well_depth, flow_rate, latitude, longitude)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), well_depth = VALUES(well_depth), flow_rate = VALUES(flow_rate), latitude = VALUES(latitude), longitude = VALUES(longitude), is_deleted = 0`,
      [
        id,
        cleanVal(ws.ownerId),
        ws.name || 'منبع آب',
        cleanVal(ws.wellDepth),
        cleanVal(ws.flowRate),
        cleanVal(ws.latitude),
        cleanVal(ws.longitude)
      ]
    );

    // Save water analysis record if quality parameters provided
    if (ws.waterEc !== undefined || ws.waterPh !== undefined || ws.waterSar !== undefined) {
      await WaterAnalysesRepo.create({
        waterSourceId: id,
        ec: ws.waterEc ? Number(String(ws.waterEc).replace(/[^\d.]/g, '')) : undefined,
        ph: ws.waterPh ? Number(String(ws.waterPh).replace(/[^\d.]/g, '')) : undefined,
        sar: ws.waterSar ? Number(String(ws.waterSar).replace(/[^\d.]/g, '')) : undefined
      });
    }

    return {
      id,
      name: ws.name || 'منبع آب',
      wellDepth: ws.wellDepth,
      flowRate: ws.flowRate,
      waterEc: ws.waterEc,
      waterPh: ws.waterPh,
      waterSar: ws.waterSar,
      latitude: ws.latitude,
      longitude: ws.longitude
    };
  },

  async update(id: string, fields: Partial<WaterSource>): Promise<void> {
    const p = getPool();
    const updates: string[] = [];
    const values: any[] = [];

    if (fields.name !== undefined) { updates.push('name = ?'); values.push(fields.name); }
    if (fields.wellDepth !== undefined) { updates.push('well_depth = ?'); values.push(cleanVal(fields.wellDepth)); }
    if (fields.flowRate !== undefined) { updates.push('flow_rate = ?'); values.push(cleanVal(fields.flowRate)); }
    if (fields.latitude !== undefined) { updates.push('latitude = ?'); values.push(cleanVal(fields.latitude)); }
    if (fields.longitude !== undefined) { updates.push('longitude = ?'); values.push(cleanVal(fields.longitude)); }

    if (updates.length) {
      values.push(id);
      await p.query(`UPDATE water_sources SET ${updates.join(', ')} WHERE id = ?`, values);
    }

    // Insert new analysis row if quality fields changed
    if (fields.waterEc !== undefined || fields.waterPh !== undefined || fields.waterSar !== undefined) {
      await WaterAnalysesRepo.create({
        waterSourceId: id,
        ec: fields.waterEc ? Number(String(fields.waterEc).replace(/[^\d.]/g, '')) : undefined,
        ph: fields.waterPh ? Number(String(fields.waterPh).replace(/[^\d.]/g, '')) : undefined,
        sar: fields.waterSar ? Number(String(fields.waterSar).replace(/[^\d.]/g, '')) : undefined
      });
    }
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE water_sources SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

export const WaterAnalysesRepo = {
  async create(wa: { waterSourceId: string; analysisDate?: string; ec?: number; ph?: number; sar?: number; notes?: string }): Promise<void> {
    const p = getPool();
    const id = ensureId();
    const gDate = toGregorianDate(wa.analysisDate) || new Date().toISOString().slice(0, 10);
    await p.query(
      `INSERT INTO water_analyses (id, water_source_id, analysis_date, ec, ph, sar, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, wa.waterSourceId, gDate, cleanVal(wa.ec), cleanVal(wa.ph), cleanVal(wa.sar), cleanVal(wa.notes)]
    );
  }
};

// ------------------------------------------------------------------------------
// Lands Repository
// ------------------------------------------------------------------------------
export const LandsRepo = {
  async getAll(since?: string): Promise<Land[]> {
    const p = getPool();
    let sql = `SELECT * FROM lands WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY created_at ASC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      name: r.name,
      title: r.title || r.name,
      areaHectares: Number(r.area_hectares) || 0,
      area: Number(r.area_hectares) || 0,
      ownerId: r.owner_id,
      farmerId: r.owner_id,
      waterSourceId: r.water_source_id || undefined,
      pistachioRootstock: r.pistachio_rootstock,
      plantingYear: r.planting_year || undefined,
      irrigationSystem: r.irrigation_system,
      irrigationPeriod: r.irrigation_period,
      latitude: r.latitude !== null ? Number(r.latitude) : undefined,
      longitude: r.longitude !== null ? Number(r.longitude) : undefined,
      osmUrl: r.osm_url || undefined,
      googleMapUrl: r.google_map_url || undefined,
      location: r.location || undefined,
      cropType: r.crop_type || 'پسته'
    }));
  },

  async getById(id: string): Promise<Land | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(`SELECT * FROM lands WHERE id = ? AND is_deleted = 0 LIMIT 1`, [id]);
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      name: r.name,
      title: r.title || r.name,
      areaHectares: Number(r.area_hectares) || 0,
      area: Number(r.area_hectares) || 0,
      ownerId: r.owner_id,
      farmerId: r.owner_id,
      waterSourceId: r.water_source_id || undefined,
      pistachioRootstock: r.pistachio_rootstock,
      plantingYear: r.planting_year || undefined,
      irrigationSystem: r.irrigation_system,
      irrigationPeriod: r.irrigation_period,
      latitude: r.latitude !== null ? Number(r.latitude) : undefined,
      longitude: r.longitude !== null ? Number(r.longitude) : undefined,
      osmUrl: r.osm_url || undefined,
      googleMapUrl: r.google_map_url || undefined,
      location: r.location || undefined,
      cropType: r.crop_type || 'پسته'
    };
  },

  async findByOwnerId(ownerId: string): Promise<Land[]> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT * FROM lands WHERE owner_id = ? AND is_deleted = 0 ORDER BY created_at ASC`,
      [ownerId]
    );
    return rows.map(r => ({
      id: r.id,
      name: r.name,
      title: r.title || r.name,
      areaHectares: Number(r.area_hectares) || 0,
      area: Number(r.area_hectares) || 0,
      ownerId: r.owner_id,
      farmerId: r.owner_id,
      waterSourceId: r.water_source_id || undefined,
      pistachioRootstock: r.pistachio_rootstock,
      plantingYear: r.planting_year || undefined,
      irrigationSystem: r.irrigation_system,
      irrigationPeriod: r.irrigation_period,
      latitude: r.latitude !== null ? Number(r.latitude) : undefined,
      longitude: r.longitude !== null ? Number(r.longitude) : undefined,
      osmUrl: r.osm_url || undefined,
      googleMapUrl: r.google_map_url || undefined,
      location: r.location || undefined,
      cropType: r.crop_type || 'پسته'
    }));
  },

  async create(l: Partial<Land>): Promise<Land> {
    const p = getPool();
    const id = ensureId(l.id);
    const ownerId = l.ownerId || l.farmerId || '1';
    await p.query(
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
        id,
        l.name || l.title || 'قطعه باغ',
        cleanVal(l.title || l.name),
        l.areaHectares ?? l.area ?? 0,
        ownerId,
        cleanVal(l.waterSourceId),
        l.pistachioRootstock || 'اکبری',
        cleanVal(l.plantingYear),
        l.irrigationSystem || 'قطره‌ای',
        l.irrigationPeriod || '۲۴ روزه',
        cleanVal(l.latitude),
        cleanVal(l.longitude),
        cleanVal(l.osmUrl),
        cleanVal(l.googleMapUrl),
        cleanVal(l.location),
        l.cropType || 'پسته'
      ]
    );

    return {
      id,
      name: l.name || l.title || 'قطعه باغ',
      title: l.title || l.name,
      areaHectares: Number(l.areaHectares ?? l.area ?? 0),
      ownerId,
      waterSourceId: l.waterSourceId,
      pistachioRootstock: l.pistachioRootstock || 'اکبری',
      plantingYear: l.plantingYear,
      irrigationSystem: l.irrigationSystem || 'قطره‌ای',
      irrigationPeriod: l.irrigationPeriod || '۲۴ روزه',
      latitude: l.latitude,
      longitude: l.longitude,
      osmUrl: l.osmUrl,
      googleMapUrl: l.googleMapUrl,
      location: l.location,
      cropType: l.cropType || 'پسته'
    };
  },

  async update(id: string, fields: Partial<Land>): Promise<void> {
    const p = getPool();
    const updates: string[] = [];
    const values: any[] = [];

    if (fields.name !== undefined) { updates.push('name = ?'); values.push(fields.name); }
    if (fields.title !== undefined) { updates.push('title = ?'); values.push(fields.title); }
    if (fields.areaHectares !== undefined || fields.area !== undefined) {
      updates.push('area_hectares = ?');
      values.push(fields.areaHectares ?? fields.area);
    }
    if (fields.ownerId !== undefined || fields.farmerId !== undefined) {
      updates.push('owner_id = ?');
      values.push(fields.ownerId || fields.farmerId);
    }
    if (fields.waterSourceId !== undefined) { updates.push('water_source_id = ?'); values.push(cleanVal(fields.waterSourceId)); }
    if (fields.pistachioRootstock !== undefined) { updates.push('pistachio_rootstock = ?'); values.push(fields.pistachioRootstock); }
    if (fields.plantingYear !== undefined) { updates.push('planting_year = ?'); values.push(cleanVal(fields.plantingYear)); }
    if (fields.irrigationSystem !== undefined) { updates.push('irrigation_system = ?'); values.push(fields.irrigationSystem); }
    if (fields.irrigationPeriod !== undefined) { updates.push('irrigation_period = ?'); values.push(fields.irrigationPeriod); }
    if (fields.latitude !== undefined) { updates.push('latitude = ?'); values.push(cleanVal(fields.latitude)); }
    if (fields.longitude !== undefined) { updates.push('longitude = ?'); values.push(cleanVal(fields.longitude)); }
    if (fields.osmUrl !== undefined) { updates.push('osm_url = ?'); values.push(cleanVal(fields.osmUrl)); }
    if (fields.googleMapUrl !== undefined) { updates.push('google_map_url = ?'); values.push(cleanVal(fields.googleMapUrl)); }
    if (fields.location !== undefined) { updates.push('location = ?'); values.push(cleanVal(fields.location)); }
    if (fields.cropType !== undefined) { updates.push('crop_type = ?'); values.push(fields.cropType); }

    if (!updates.length) return;
    values.push(id);
    await p.query(`UPDATE lands SET ${updates.join(', ')} WHERE id = ?`, values);
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE lands SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

// ------------------------------------------------------------------------------
// Visits Repository
// ------------------------------------------------------------------------------
export const VisitsRepo = {
  async getAll(since?: string): Promise<Visit[]> {
    const p = getPool();
    let sql = `SELECT * FROM visits WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY visit_date DESC, created_at DESC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => mapVisitRowToEntity(r));
  },

  async getById(id: string): Promise<Visit | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(`SELECT * FROM visits WHERE id = ? AND is_deleted = 0 LIMIT 1`, [id]);
    if (!rows.length) return null;
    return mapVisitRowToEntity(rows[0]);
  },

  async create(v: Partial<Visit>): Promise<Visit> {
    const p = getPool();
    const id = ensureId(v.id);
    const gVisitDate = toGregorianDate(v.visitDate) || new Date().toISOString().slice(0, 10);
    const gNextVisitDate = toGregorianDate(v.nextVisitDate);
    const gConvertedAt = toGregorianDateTime(v.convertedAt);

    await p.query(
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
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?
      )
      ON DUPLICATE KEY UPDATE
        visit_date = VALUES(visit_date), growth_stage = VALUES(growth_stage),
        expert_recommendation = VALUES(expert_recommendation), is_approved = VALUES(is_approved), is_deleted = 0`,
      [
        id, v.landId || '1', gVisitDate, cleanVal(v.cropYearStatus), cleanVal(v.growthStage),
        cleanVal(v.psyllid), cleanVal(v.psyllaDensity), cleanVal(v.stinkbugStatus), cleanVal(v.twigBorerStatus), cleanVal(v.seedWaspStatus),
        cleanVal(v.trunkBorerStatus), cleanVal(v.leopardMothStatus), cleanVal(v.carobMothStatus), cleanVal(v.scaleInsectStatus),
        cleanVal(v.gallAphidStatus), cleanVal(v.aphidStatus), cleanVal(v.leafminerStatus), cleanVal(v.otherPests),
        cleanVal(v.spiderMiteStatus), cleanVal(v.otherFolivorousMitesStatus), cleanVal(v.miteStatus),
        cleanVal(v.verticilliumStatus), cleanVal(v.gummosis), cleanVal(v.dieback), cleanVal(v.alternariaStatus), cleanVal(v.aspergillusStatus),
        cleanVal(v.septoriaStatus), cleanVal(v.armillariaStatus), cleanVal(v.powderyMildewStatus), cleanVal(v.botrytisStatus),
        cleanVal(v.rootRotStatus), cleanVal(v.bacterialBlightStatus), cleanVal(v.crownGallStatus), cleanVal(v.cankerStatus),
        cleanVal(v.witchesBroomStatus), cleanVal(v.rootKnotNematodeStatus),
        cleanVal(v.salinityInjury), cleanVal(v.springFrostStatus), cleanVal(v.blankingAndNonSplittingStatus),
        cleanVal(v.zincBoronDeficiencyStatus), cleanVal(v.sunburnStatus), cleanVal(v.windDamage),
        cleanVal(v.treeVigor), cleanVal(v.fruitLoad), cleanVal(v.earlySplitting), cleanVal(v.blankingRate),
        cleanVal(v.irrigationStatus), cleanVal(v.soilMoisture), cleanVal(v.nutrientDeficiency), cleanVal(v.weedStatus),
        cleanVal(v.temperature), cleanVal(v.humidity), cleanVal(v.windSpeed), cleanVal(v.weatherCondition),
        cleanVal(v.visitDurationMin), v.photosTaken || 0, cleanVal(v.ipmApplied), v.labSampleTaken ? 1 : 0,
        gNextVisitDate, cleanVal(v.privateNote), cleanVal(v.expertRecommendation), v.isApproved ? 1 : 0,
        cleanVal(v.convertedToTaskId), gConvertedAt, 0
      ]
    );

    return {
      ...(v as Visit),
      id,
      visitDate: v.visitDate || toJalaliString(gVisitDate),
      isApproved: Boolean(v.isApproved)
    };
  },

  async update(id: string, fields: Partial<Visit>): Promise<void> {
    const p = getPool();
    const updates: string[] = [];
    const values: any[] = [];

    const fieldMap: Record<string, string> = {
      landId: 'land_id',
      visitDate: 'visit_date',
      cropYearStatus: 'crop_year_status',
      growthStage: 'growth_stage',
      psyllid: 'psyllid',
      psyllaDensity: 'psylla_density',
      stinkbugStatus: 'stinkbug_status',
      twigBorerStatus: 'twig_borer_status',
      seedWaspStatus: 'seed_wasp_status',
      trunkBorerStatus: 'trunk_borer_status',
      leopardMothStatus: 'leopard_moth_status',
      carobMothStatus: 'carob_moth_status',
      scaleInsectStatus: 'scale_insect_status',
      gallAphidStatus: 'gall_aphid_status',
      aphidStatus: 'aphid_status',
      leafminerStatus: 'leafminer_status',
      otherPests: 'other_pests',
      spiderMiteStatus: 'spider_mite_status',
      otherFolivorousMitesStatus: 'other_folivorous_mites_status',
      miteStatus: 'mite_status',
      verticilliumStatus: 'verticillium_status',
      gummosis: 'gummosis',
      dieback: 'dieback',
      alternariaStatus: 'alternaria_status',
      aspergillusStatus: 'aspergillus_status',
      septoriaStatus: 'septoria_status',
      armillariaStatus: 'armillaria_status',
      powderyMildewStatus: 'powdery_mildew_status',
      botrytisStatus: 'botrytis_status',
      rootRotStatus: 'root_rot_status',
      bacterialBlightStatus: 'bacterial_blight_status',
      crownGallStatus: 'crown_gall_status',
      cankerStatus: 'canker_status',
      witchesBroomStatus: 'witches_broom_status',
      rootKnotNematodeStatus: 'root_knot_nematode_status',
      salinityInjury: 'salinity_injury',
      springFrostStatus: 'spring_frost_status',
      blankingAndNonSplittingStatus: 'blanking_and_non_splitting_status',
      zincBoronDeficiencyStatus: 'zinc_boron_deficiency_status',
      sunburnStatus: 'sunburn_status',
      windDamage: 'wind_damage',
      treeVigor: 'tree_vigor',
      fruitLoad: 'fruit_load',
      earlySplitting: 'early_splitting',
      blankingRate: 'blanking_rate',
      irrigationStatus: 'irrigation_status',
      soilMoisture: 'soil_moisture',
      nutrientDeficiency: 'nutrient_deficiency',
      weedStatus: 'weed_status',
      temperature: 'temperature',
      humidity: 'humidity',
      windSpeed: 'wind_speed',
      weatherCondition: 'weather_condition',
      visitDurationMin: 'visit_duration_min',
      photosTaken: 'photos_taken',
      ipmApplied: 'ipm_applied',
      labSampleTaken: 'lab_sample_taken',
      nextVisitDate: 'next_visit_date',
      privateNote: 'private_note',
      expertRecommendation: 'expert_recommendation',
      isApproved: 'is_approved',
      convertedToTaskId: 'converted_to_task_id',
      convertedAt: 'converted_at'
    };

    for (const [key, col] of Object.entries(fieldMap)) {
      if ((fields as any)[key] !== undefined) {
        let val = (fields as any)[key];
        if (key === 'visitDate' || key === 'nextVisitDate') {
          val = toGregorianDate(val);
        } else if (key === 'convertedAt') {
          val = toGregorianDateTime(val);
        } else if (key === 'isApproved' || key === 'labSampleTaken') {
          val = val ? 1 : 0;
        } else {
          val = cleanVal(val);
        }
        updates.push(`${col} = ?`);
        values.push(val);
      }
    }

    if (!updates.length) return;
    values.push(id);
    await p.query(`UPDATE visits SET ${updates.join(', ')} WHERE id = ?`, values);
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE visits SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

function mapVisitRowToEntity(r: RowDataPacket): Visit {
  return {
    id: r.id,
    landId: r.land_id,
    visitDate: toJalaliString(r.visit_date),
    cropYearStatus: r.crop_year_status || undefined,
    growthStage: r.growth_stage || undefined,
    psyllid: r.psyllid || undefined,
    psyllaDensity: r.psylla_density || undefined,
    stinkbugStatus: r.stinkbug_status || undefined,
    twigBorerStatus: r.twig_borer_status || undefined,
    seedWaspStatus: r.seed_wasp_status || undefined,
    trunkBorerStatus: r.trunk_borer_status || undefined,
    leopardMothStatus: r.leopard_moth_status || undefined,
    carobMothStatus: r.carob_moth_status || undefined,
    scaleInsectStatus: r.scale_insect_status || undefined,
    gallAphidStatus: r.gall_aphid_status || undefined,
    aphidStatus: r.aphid_status || undefined,
    leafminerStatus: r.leafminer_status || undefined,
    otherPests: r.other_pests || undefined,
    spiderMiteStatus: r.spider_mite_status || undefined,
    otherFolivorousMitesStatus: r.other_folivorous_mites_status || undefined,
    miteStatus: r.mite_status || undefined,
    verticilliumStatus: r.verticillium_status || undefined,
    gummosis: r.gummosis || undefined,
    dieback: r.dieback || undefined,
    alternariaStatus: r.alternaria_status || undefined,
    aspergillusStatus: r.aspergillus_status || undefined,
    septoriaStatus: r.septoria_status || undefined,
    armillariaStatus: r.armillaria_status || undefined,
    powderyMildewStatus: r.powdery_mildew_status || undefined,
    botrytisStatus: r.botrytis_status || undefined,
    rootRotStatus: r.root_rot_status || undefined,
    bacterialBlightStatus: r.bacterial_blight_status || undefined,
    crownGallStatus: r.crown_gall_status || undefined,
    cankerStatus: r.canker_status || undefined,
    witchesBroomStatus: r.witches_broom_status || undefined,
    rootKnotNematodeStatus: r.root_knot_nematode_status || undefined,
    salinityInjury: r.salinity_injury || undefined,
    springFrostStatus: r.spring_frost_status || undefined,
    blankingAndNonSplittingStatus: r.blanking_and_non_splitting_status || undefined,
    zincBoronDeficiencyStatus: r.zinc_boron_deficiency_status || undefined,
    sunburnStatus: r.sunburn_status || undefined,
    windDamage: r.wind_damage || undefined,
    treeVigor: r.tree_vigor || undefined,
    fruitLoad: r.fruit_load || undefined,
    earlySplitting: r.early_splitting || undefined,
    blankingRate: r.blanking_rate || undefined,
    irrigationStatus: r.irrigation_status || undefined,
    soilMoisture: r.soil_moisture || undefined,
    nutrientDeficiency: r.nutrient_deficiency || undefined,
    weedStatus: r.weed_status || undefined,
    temperature: r.temperature !== null ? Number(r.temperature) : undefined,
    humidity: r.humidity !== null ? Number(r.humidity) : undefined,
    windSpeed: r.wind_speed !== null ? Number(r.wind_speed) : undefined,
    weatherCondition: r.weather_condition || undefined,
    visitDurationMin: r.visit_duration_min || undefined,
    photosTaken: r.photos_taken || 0,
    ipmApplied: r.ipm_applied || undefined,
    labSampleTaken: Boolean(r.lab_sample_taken),
    nextVisitDate: r.next_visit_date ? toJalaliString(r.next_visit_date) : undefined,
    privateNote: r.private_note || undefined,
    expertRecommendation: r.expert_recommendation || undefined,
    isApproved: Boolean(r.is_approved),
    convertedToTaskId: r.converted_to_task_id || undefined,
    convertedAt: r.converted_at ? toJalaliString(r.converted_at) : undefined
  };
}

// ------------------------------------------------------------------------------
// Lab Analyses Repository
// ------------------------------------------------------------------------------
const parseJsonSafe = <T,>(raw: any): T | undefined => {
  if (raw === null || raw === undefined || raw === '') return undefined;
  if (typeof raw === 'object') return raw as T;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }
  return undefined;
};

const stringifyJsonCol = (val: unknown): string | null => {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') return val;
  return JSON.stringify(val);
};

export const LabAnalysesRepo = {
  async getAll(since?: string): Promise<LabAnalysis[]> {
    const p = getPool();
    let sql = `SELECT * FROM lab_analyses WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY analysis_date DESC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      landId: r.land_id,
      waterSourceId: r.water_source_id || undefined,
      analysisDate: toJalaliString(r.analysis_date),
      sampleDepth: r.sample_depth || undefined,
      labName: r.lab_name || undefined,
      testTypes: parseJsonSafe<LabAnalysis['testTypes']>(r.test_types),
      selectedParams: parseJsonSafe<string[]>(r.selected_params),
      waterValues: parseJsonSafe<Record<string, string | number>>(r.water_values),
      soilValues: parseJsonSafe<Record<string, string | number>>(r.soil_values),
      leafValues: parseJsonSafe<Record<string, string | number>>(r.leaf_values),
      soilEc: r.soil_ec !== null ? Number(r.soil_ec) : undefined,
      soilPh: r.soil_ph !== null ? Number(r.soil_ph) : undefined,
      soilTexture: r.soil_texture || undefined,
      soilTnv: r.soil_tnv !== null ? Number(r.soil_tnv) : undefined,
      soilOc: r.soil_oc !== null ? Number(r.soil_oc) : undefined,
      soilSar: r.soil_sar !== null ? Number(r.soil_sar) : undefined,
      leafN: r.leaf_n !== null ? Number(r.leaf_n) : undefined,
      leafP: r.leaf_p !== null ? Number(r.leaf_p) : undefined,
      leafRefK: r.leaf_ref_k !== null ? Number(r.leaf_ref_k) : undefined,
      leafFe: r.leaf_fe !== null ? Number(r.leaf_fe) : undefined,
      leafZn: r.leaf_zn !== null ? Number(r.leaf_zn) : undefined,
      leafB: r.leaf_b !== null ? Number(r.leaf_b) : undefined,
      leafInterpretation: r.leaf_interpretation || undefined
    }));
  },

  async create(la: Partial<LabAnalysis>): Promise<LabAnalysis> {
    const p = getPool();
    const id = ensureId(la.id);
    const gDate = toGregorianDate(la.analysisDate) || new Date().toISOString().slice(0, 10);
    await p.query(
      `INSERT INTO lab_analyses (
        id, land_id, water_source_id, analysis_date, sample_depth, lab_name,
        test_types, selected_params, water_values, soil_values, leaf_values,
        soil_ec, soil_ph, soil_texture, soil_tnv, soil_oc, soil_sar,
        leaf_n, leaf_p, leaf_ref_k, leaf_fe, leaf_zn, leaf_b,
        leaf_interpretation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        water_source_id = VALUES(water_source_id),
        analysis_date = VALUES(analysis_date),
        sample_depth = VALUES(sample_depth),
        lab_name = VALUES(lab_name),
        test_types = VALUES(test_types),
        selected_params = VALUES(selected_params),
        water_values = VALUES(water_values),
        soil_values = VALUES(soil_values),
        leaf_values = VALUES(leaf_values),
        is_deleted = 0`,
      [
        id, la.landId || '1', cleanVal(la.waterSourceId), gDate, cleanVal(la.sampleDepth), cleanVal(la.labName),
        stringifyJsonCol(la.testTypes), stringifyJsonCol(la.selectedParams),
        stringifyJsonCol(la.waterValues), stringifyJsonCol(la.soilValues), stringifyJsonCol(la.leafValues),
        cleanVal(la.soilEc), cleanVal(la.soilPh), cleanVal(la.soilTexture),
        cleanVal(la.soilTnv), cleanVal(la.soilOc), cleanVal(la.soilSar),
        cleanVal(la.leafN), cleanVal(la.leafP), cleanVal(la.leafRefK),
        cleanVal(la.leafFe), cleanVal(la.leafZn), cleanVal(la.leafB),
        cleanVal(la.leafInterpretation)
      ]
    );

    return {
      ...(la as LabAnalysis),
      id,
      analysisDate: la.analysisDate || toJalaliString(gDate)
    };
  },

  async update(id: string, fields: Partial<LabAnalysis>): Promise<void> {
    const p = getPool();
    const updates: string[] = [];
    const values: any[] = [];

    const fieldMap: Record<string, string> = {
      landId: 'land_id',
      waterSourceId: 'water_source_id',
      sampleDepth: 'sample_depth',
      labName: 'lab_name',
      soilEc: 'soil_ec',
      soilPh: 'soil_ph',
      soilTexture: 'soil_texture',
      soilTnv: 'soil_tnv',
      soilOc: 'soil_oc',
      soilSar: 'soil_sar',
      leafN: 'leaf_n',
      leafP: 'leaf_p',
      leafRefK: 'leaf_ref_k',
      leafFe: 'leaf_fe',
      leafZn: 'leaf_zn',
      leafB: 'leaf_b',
      leafInterpretation: 'leaf_interpretation'
    };

    const jsonFieldMap: Record<string, string> = {
      testTypes: 'test_types',
      selectedParams: 'selected_params',
      waterValues: 'water_values',
      soilValues: 'soil_values',
      leafValues: 'leaf_values'
    };

    if (fields.analysisDate !== undefined) {
      updates.push('analysis_date = ?');
      values.push(toGregorianDate(fields.analysisDate));
    }

    for (const [key, col] of Object.entries(fieldMap)) {
      if ((fields as any)[key] !== undefined) {
        updates.push(`${col} = ?`);
        values.push(cleanVal((fields as any)[key]));
      }
    }

    for (const [key, col] of Object.entries(jsonFieldMap)) {
      if ((fields as any)[key] !== undefined) {
        updates.push(`${col} = ?`);
        values.push(stringifyJsonCol((fields as any)[key]));
      }
    }

    if (!updates.length) return;
    values.push(id);
    await p.query(`UPDATE lab_analyses SET ${updates.join(', ')} WHERE id = ?`, values);
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE lab_analyses SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

// ------------------------------------------------------------------------------
// Tasks Repository
// ------------------------------------------------------------------------------
export const TasksRepo = {
  async getAll(since?: string): Promise<Task[]> {
    const p = getPool();
    let sql = `SELECT * FROM tasks WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY created_at DESC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      landId: r.land_id,
      visitId: r.visit_id || undefined,
      sourceRecommendation: r.source_recommendation || undefined,
      visitDate: r.visit_date ? toJalaliString(r.visit_date) : undefined,
      category: r.category,
      title: r.title,
      description: r.description || undefined,
      dueDate: r.due_date ? toJalaliString(r.due_date) : undefined,
      createdBy: r.created_by,
      createdByName: r.created_by_name || undefined,
      createdAt: toJalaliString(r.created_at),
      farmerDone: Boolean(r.farmer_done),
      farmerDoneAt: r.farmer_done_at ? toJalaliString(r.farmer_done_at) : undefined,
      farmerNote: r.farmer_note || undefined,
      isConfirmed: Boolean(r.is_confirmed),
      confirmedBy: r.confirmed_by || undefined,
      confirmedByName: r.confirmed_by_name || undefined,
      confirmedAt: r.confirmed_at ? toJalaliString(r.confirmed_at) : undefined
    }));
  },

  async create(t: Partial<Task>): Promise<Task> {
    const p = getPool();
    const id = ensureId(t.id);
    const gVisitDate = toGregorianDate(t.visitDate);
    const gDueDate = toGregorianDate(t.dueDate);
    const gFarmerDoneAt = toGregorianDateTime(t.farmerDoneAt);
    const gConfirmedAt = toGregorianDateTime(t.confirmedAt);

    await p.query(
      `INSERT INTO tasks (
        id, land_id, visit_id, source_recommendation, visit_date,
        category, title, description, due_date,
        created_by, created_by_name,
        farmer_done, farmer_done_at, farmer_note,
        is_confirmed, confirmed_by, confirmed_by_name, confirmed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), farmer_done = VALUES(farmer_done), is_deleted = 0`,
      [
        id, t.landId || '1', cleanVal(t.visitId), cleanVal(t.sourceRecommendation), gVisitDate,
        t.category || 'pest_control', t.title || 'وظیفه باغبانی', cleanVal(t.description), gDueDate,
        t.createdBy || '1', cleanVal(t.createdByName),
        t.farmerDone ? 1 : 0, gFarmerDoneAt, cleanVal(t.farmerNote),
        t.isConfirmed ? 1 : 0, cleanVal(t.confirmedBy), cleanVal(t.confirmedByName), gConfirmedAt
      ]
    );

    return {
      ...(t as Task),
      id,
      category: t.category || 'pest_control',
      title: t.title || 'وظیفه باغبانی',
      createdBy: t.createdBy || '1',
      createdAt: t.createdAt || toJalaliString(new Date()),
      farmerDone: Boolean(t.farmerDone),
      isConfirmed: Boolean(t.isConfirmed)
    };
  },

  async update(id: string, fields: Partial<Task>): Promise<void> {
    const p = getPool();
    const updates: string[] = [];
    const values: any[] = [];

    if (fields.title !== undefined) { updates.push('title = ?'); values.push(fields.title); }
    if (fields.description !== undefined) { updates.push('description = ?'); values.push(cleanVal(fields.description)); }
    if (fields.category !== undefined) { updates.push('category = ?'); values.push(fields.category); }
    if (fields.dueDate !== undefined) { updates.push('due_date = ?'); values.push(toGregorianDate(fields.dueDate)); }
    if (fields.farmerDone !== undefined) { updates.push('farmer_done = ?'); values.push(fields.farmerDone ? 1 : 0); }
    if (fields.farmerDoneAt !== undefined) { updates.push('farmer_done_at = ?'); values.push(toGregorianDateTime(fields.farmerDoneAt)); }
    if (fields.farmerNote !== undefined) { updates.push('farmer_note = ?'); values.push(cleanVal(fields.farmerNote)); }
    if (fields.isConfirmed !== undefined) { updates.push('is_confirmed = ?'); values.push(fields.isConfirmed ? 1 : 0); }
    if (fields.confirmedBy !== undefined) { updates.push('confirmed_by = ?'); values.push(cleanVal(fields.confirmedBy)); }
    if (fields.confirmedByName !== undefined) { updates.push('confirmed_by_name = ?'); values.push(cleanVal(fields.confirmedByName)); }
    if (fields.confirmedAt !== undefined) { updates.push('confirmed_at = ?'); values.push(toGregorianDateTime(fields.confirmedAt)); }

    if (!updates.length) return;
    values.push(id);
    await p.query(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`, values);
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE tasks SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

// ------------------------------------------------------------------------------
// Messages Repository
// ------------------------------------------------------------------------------
export const MessagesRepo = {
  async getAll(since?: string): Promise<Message[]> {
    const p = getPool();
    let sql = `SELECT * FROM messages WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY created_at ASC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      ownerId: r.owner_id,
      senderRole: r.sender_role,
      senderId: r.sender_id,
      senderName: r.sender_name || undefined,
      text: r.text || undefined,
      imagePath: r.image_path || undefined,
      createdAt: toJalaliString(r.created_at),
      isRead: Boolean(r.is_read)
    }));
  },

  async create(m: Partial<Message>): Promise<Message> {
    const p = getPool();
    const id = ensureId(m.id);
    const gCreatedAt = toGregorianDateTime(m.createdAt) || new Date().toISOString().slice(0, 19).replace('T', ' ');

    await p.query(
      `INSERT INTO messages (id, owner_id, sender_role, sender_id, sender_name, text, image_path, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE text = VALUES(text), is_read = VALUES(is_read), is_deleted = 0`,
      [
        id,
        m.ownerId || '1',
        m.senderRole || 'expert',
        m.senderId || '1',
        cleanVal(m.senderName),
        cleanVal(m.text),
        cleanVal(m.imagePath),
        m.isRead ? 1 : 0,
        gCreatedAt
      ]
    );

    return {
      id,
      ownerId: m.ownerId || '1',
      senderRole: m.senderRole || 'expert',
      senderId: m.senderId || '1',
      senderName: m.senderName,
      text: m.text,
      imagePath: m.imagePath,
      createdAt: m.createdAt || toJalaliString(gCreatedAt),
      isRead: Boolean(m.isRead)
    };
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE messages SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

// ------------------------------------------------------------------------------
// Lookups Repository
// ------------------------------------------------------------------------------
export const LookupsRepo = {
  async getAll(since?: string): Promise<LookupItem[]> {
    const p = getPool();
    let sql = `SELECT * FROM lookups WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY category ASC, sort_order ASC, title ASC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      category: r.category as any,
      title: r.title,
      code: r.code || undefined,
      scientificName: r.scientific_name || undefined,
      description: r.description || undefined,
      recommendedStage: r.recommended_stage || undefined,
      tag: r.tag || undefined,
      isActive: Boolean(r.is_active),
      order: r.sort_order
    }));
  },

  async create(item: Partial<LookupItem>): Promise<LookupItem> {
    const p = getPool();
    const id = ensureId(item.id);
    await p.query(
      `INSERT INTO lookups (id, category, title, code, scientific_name, description, recommended_stage, tag, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), is_active = VALUES(is_active), is_deleted = 0`,
      [
        id, item.category || 'fertilizers', item.title || '', cleanVal(item.code), cleanVal(item.scientificName),
        cleanVal(item.description), cleanVal(item.recommendedStage), cleanVal(item.tag),
        item.isActive !== false ? 1 : 0, item.order || 0
      ]
    );
    return {
      id,
      category: item.category || 'fertilizers',
      title: item.title || '',
      code: item.code,
      scientificName: item.scientificName,
      description: item.description,
      recommendedStage: item.recommendedStage,
      tag: item.tag,
      isActive: item.isActive !== false,
      order: item.order || 0
    };
  },

  async update(id: string, fields: Partial<LookupItem>): Promise<void> {
    const p = getPool();
    const updates: string[] = [];
    const values: any[] = [];

    if (fields.title !== undefined) { updates.push('title = ?'); values.push(fields.title); }
    if (fields.category !== undefined) { updates.push('category = ?'); values.push(fields.category); }
    if (fields.code !== undefined) { updates.push('code = ?'); values.push(cleanVal(fields.code)); }
    if (fields.scientificName !== undefined) { updates.push('scientific_name = ?'); values.push(cleanVal(fields.scientificName)); }
    if (fields.recommendedStage !== undefined) { updates.push('recommended_stage = ?'); values.push(cleanVal(fields.recommendedStage)); }
    if (fields.tag !== undefined) { updates.push('tag = ?'); values.push(cleanVal(fields.tag)); }
    if (fields.description !== undefined) { updates.push('description = ?'); values.push(cleanVal(fields.description)); }
    if (fields.isActive !== undefined) { updates.push('is_active = ?'); values.push(fields.isActive ? 1 : 0); }
    if (fields.order !== undefined) { updates.push('sort_order = ?'); values.push(fields.order); }

    if (!updates.length) return;
    values.push(id);
    await p.query(`UPDATE lookups SET ${updates.join(', ')} WHERE id = ?`, values);
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE lookups SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

// ------------------------------------------------------------------------------
// Operations Repository
// ------------------------------------------------------------------------------
export const OperationsRepo = {
  async getAll(since?: string): Promise<Operation[]> {
    const p = getPool();
    let sql = `SELECT * FROM operations WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY date DESC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      landId: r.land_id,
      date: toJalaliString(r.date),
      typeId: r.type_id,
      title: r.title,
      description: r.description || '',
      materialsUsed: r.materials_used || undefined,
      cost: Number(r.cost) || 0
    }));
  },

  async create(op: Partial<Operation>): Promise<Operation> {
    const p = getPool();
    const id = ensureId(op.id);
    const gDate = toGregorianDate(op.date) || new Date().toISOString().slice(0, 10);
    await p.query(
      `INSERT INTO operations (id, land_id, date, type_id, title, description, materials_used, cost)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), cost = VALUES(cost), is_deleted = 0`,
      [id, op.landId || '1', gDate, op.typeId || '1', op.title || 'عملیات باغبانی', cleanVal(op.description), cleanVal(op.materialsUsed), op.cost || 0]
    );
    return {
      id,
      landId: op.landId || '1',
      date: op.date || toJalaliString(gDate),
      typeId: op.typeId || '1',
      title: op.title || 'عملیات باغبانی',
      description: op.description || '',
      materialsUsed: op.materialsUsed,
      cost: Number(op.cost) || 0
    };
  },

  async delete(id: string): Promise<void> {
    const p = getPool();
    await p.query(`UPDATE operations SET is_deleted = 1, deleted_at = NOW() WHERE id = ?`, [id]);
  }
};

// ------------------------------------------------------------------------------
// OpTypes Repository
// ------------------------------------------------------------------------------
export const OpTypesRepo = {
  async getAll(since?: string): Promise<OpType[]> {
    const p = getPool();
    let sql = `SELECT * FROM op_types WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      label: r.label,
      category: r.category,
      iconName: r.icon_name
    }));
  },

  async create(ot: Partial<OpType>): Promise<OpType> {
    const p = getPool();
    const id = ensureId(ot.id);
    await p.query(
      `INSERT INTO op_types (id, label, category, icon_name)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE label = VALUES(label), is_deleted = 0`,
      [id, ot.label || '', ot.category || 'material-based', ot.iconName || 'Wrench']
    );
    return {
      id,
      label: ot.label || '',
      category: ot.category || 'material-based',
      iconName: ot.iconName || 'Wrench'
    };
  }
};

// ------------------------------------------------------------------------------
// Market Products Repository
// ------------------------------------------------------------------------------
export const MarketProductsRepo = {
  async getAll(since?: string): Promise<MarketProduct[]> {
    const p = getPool();
    let sql = `SELECT * FROM market_products WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      name: r.name,
      typeId: r.type_id,
      brand: r.brand || '',
      description: r.description || '',
      usageGuide: r.usage_guide || '',
      source: r.source || 'manual'
    }));
  },

  async create(mp: Partial<MarketProduct>): Promise<MarketProduct> {
    const p = getPool();
    const id = ensureId(mp.id);
    await p.query(
      `INSERT INTO market_products (id, name, type_id, brand, description, usage_guide, source)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), is_deleted = 0`,
      [id, mp.name || '', mp.typeId || '1', cleanVal(mp.brand), cleanVal(mp.description), cleanVal(mp.usageGuide), mp.source || 'manual']
    );
    return {
      id,
      name: mp.name || '',
      typeId: mp.typeId || '1',
      brand: mp.brand || '',
      description: mp.description || '',
      usageGuide: mp.usageGuide || '',
      source: mp.source || 'manual'
    };
  }
};

// ------------------------------------------------------------------------------
// Consultations Repository
// ------------------------------------------------------------------------------
export const ConsultationsRepo = {
  async getAll(since?: string): Promise<Consultation[]> {
    const p = getPool();
    let sql = `SELECT * FROM consultations WHERE is_deleted = 0`;
    const params: any[] = [];
    if (since) {
      sql += ` AND updated_at > ?`;
      params.push(since);
    }
    sql += ` ORDER BY consultation_time DESC`;
    const [rows] = await p.query<RowDataPacket[]>(sql, params);
    return rows.map(r => ({
      id: r.id,
      farmerId: r.farmer_id,
      landId: r.land_id || undefined,
      imageUrl: r.image_url || '',
      message: r.message,
      aiPreliminaryAnalysis: r.ai_preliminary_analysis || undefined,
      expertResponse: r.expert_response || undefined,
      status: r.status,
      timestamp: new Date(r.consultation_time).getTime()
    }));
  },

  async create(c: Partial<Consultation>): Promise<Consultation> {
    const p = getPool();
    const id = ensureId(c.id);
    await p.query(
      `INSERT INTO consultations (id, farmer_id, land_id, image_url, message, ai_preliminary_analysis, expert_response, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE message = VALUES(message), expert_response = VALUES(expert_response), status = VALUES(status), is_deleted = 0`,
      [
        id, c.farmerId || '1', cleanVal(c.landId), cleanVal(c.imageUrl),
        c.message || '', cleanVal(c.aiPreliminaryAnalysis), cleanVal(c.expertResponse),
        c.status || 'pending'
      ]
    );
    return {
      id,
      farmerId: c.farmerId || '1',
      landId: c.landId,
      imageUrl: c.imageUrl || '',
      message: c.message || '',
      aiPreliminaryAnalysis: c.aiPreliminaryAnalysis,
      expertResponse: c.expertResponse,
      status: c.status || 'pending',
      timestamp: c.timestamp || Date.now()
    };
  }
};

// ------------------------------------------------------------------------------
// App Settings Repository
// ------------------------------------------------------------------------------
export const AppSettingsRepo = {
  async get(key: string): Promise<string | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(`SELECT value_text FROM app_settings WHERE key_name = ? LIMIT 1`, [key]);
    return rows.length ? rows[0].value_text : null;
  },

  async getAll(): Promise<Record<string, string>> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(`SELECT key_name, value_text FROM app_settings`);
    const res: Record<string, string> = {};
    for (const r of rows) {
      res[r.key_name] = r.value_text;
    }
    return res;
  },

  async set(key: string, value: string, description?: string): Promise<void> {
    const p = getPool();
    await p.query(
      `INSERT INTO app_settings (key_name, value_text, description)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE value_text = VALUES(value_text), description = COALESCE(VALUES(description), description)`,
      [key, value, cleanVal(description)]
    );
  }
};

// ------------------------------------------------------------------------------
// Batch Sync Push Runner
// ------------------------------------------------------------------------------
export async function executeBatchSyncPush(queue: any[], deviceId: string): Promise<string[]> {
  const p = getPool();
  const appliedIds: string[] = [];

  for (const item of queue) {
    const { id, table, action, recordId, data } = item;
    const targetId = recordId || data?.id;

    try {
      if (table === 'lands') {
        if (action === 'delete') await LandsRepo.delete(targetId);
        else if (action === 'update') await LandsRepo.update(targetId, data);
        else await LandsRepo.create(data);
      } else if (table === 'visits') {
        if (action === 'delete') await VisitsRepo.delete(targetId);
        else if (action === 'update') await VisitsRepo.update(targetId, data);
        else await VisitsRepo.create(data);
      } else if (table === 'tasks') {
        if (action === 'delete') await TasksRepo.delete(targetId);
        else if (action === 'update') await TasksRepo.update(targetId, data);
        else await TasksRepo.create(data);
      } else if (table === 'owners') {
        if (action === 'delete') await OwnersRepo.delete(targetId);
        else if (action === 'update') await OwnersRepo.update(targetId, data);
        else await OwnersRepo.create(data);
      } else if (table === 'water_sources' || table === 'waterSources') {
        if (action === 'delete') await WaterSourcesRepo.delete(targetId);
        else if (action === 'update') await WaterSourcesRepo.update(targetId, data);
        else await WaterSourcesRepo.create(data);
      } else if (table === 'lab_analyses' || table === 'labAnalyses') {
        if (action === 'delete') await LabAnalysesRepo.delete(targetId);
        else if (action === 'update') await LabAnalysesRepo.update(targetId, data);
        else await LabAnalysesRepo.create(data);
      } else if (table === 'messages') {
        if (action === 'delete') await MessagesRepo.delete(targetId);
        else await MessagesRepo.create(data);
      } else if (table === 'operations') {
        if (action === 'delete') await OperationsRepo.delete(targetId);
        else await OperationsRepo.create(data);
      }

      appliedIds.push(id);

      // Log success to sync_logs
      await p.query(
        `INSERT INTO sync_logs (id, device_id, action, table_name, record_id, status)
         VALUES (?, ?, ?, ?, ?, 'success')`,
        [ensureId(), deviceId || 'unknown', action || 'insert', table, String(targetId)]
      );
    } catch (err: any) {
      console.error(`Sync error on item ${id}:`, err);
      // Log failure to sync_logs
      await p.query(
        `INSERT INTO sync_logs (id, device_id, action, table_name, record_id, status, details)
         VALUES (?, ?, ?, ?, ?, 'error', ?)`,
        [ensureId(), deviceId || 'unknown', action || 'insert', table, String(targetId), err.message]
      );
    }
  }

  return appliedIds;
}

// ------------------------------------------------------------------------------
// Store Orders Repository (Idempotent order sync)
// ------------------------------------------------------------------------------
export const StoreOrdersRepo = {
  async findByStoreOrderId(storeOrderId: string): Promise<any | null> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT so.*, l.name AS land_name, o.name AS owner_name
       FROM store_orders so
       LEFT JOIN lands l ON l.id = so.land_id
       LEFT JOIN owners o ON o.id = so.owner_id
       WHERE so.store_order_id = ? AND so.is_deleted = 0
       LIMIT 1`,
      [storeOrderId]
    );
    if (!rows.length) return null;
    const r = rows[0];

    const [itemRows] = await p.query<RowDataPacket[]>(
      `SELECT * FROM store_order_items WHERE order_id = ? AND is_deleted = 0`,
      [r.id]
    );

    return {
      id: r.id,
      storeOrderId: r.store_order_id,
      invoiceNumber: r.invoice_number || undefined,
      ownerId: r.owner_id,
      ownerName: r.owner_name,
      landId: r.land_id,
      landName: r.land_name,
      totalAmount: Number(r.total_amount),
      currency: r.currency,
      status: r.status,
      rawSignatureOk: Boolean(r.raw_signature_ok),
      receivedAt: r.received_at,
      items: itemRows.map(i => ({
        id: i.id,
        productId: i.product_id,
        name: i.name,
        quantity: Number(i.quantity),
        unit: i.unit,
        unitPrice: Number(i.unit_price),
        taskId: i.task_id || undefined
      }))
    };
  },

  async create(order: {
    storeOrderId: string;
    invoiceNumber?: string;
    ownerId: string;
    landId?: string;
    totalAmount: number;
    currency?: string;
    status?: string;
    rawSignatureOk?: boolean;
    items: Array<{ productId?: string; name: string; quantity: number; unit?: string; price?: number; taskId?: string }>;
  }): Promise<{ id: string; storeOrderId: string; operationId?: string }> {
    const p = getPool();
    const id = ensureId();

    await p.query(
      `INSERT INTO store_orders (
        id, store_order_id, invoice_number, owner_id, land_id,
        total_amount, currency, status, raw_signature_ok
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        order.storeOrderId,
        cleanVal(order.invoiceNumber),
        order.ownerId,
        cleanVal(order.landId),
        order.totalAmount || 0,
        order.currency || 'IRT',
        order.status || 'completed',
        order.rawSignatureOk !== false ? 1 : 0
      ]
    );

    for (const item of (order.items || [])) {
      const itemId = ensureId();
      await p.query(
        `INSERT INTO store_order_items (
          id, order_id, product_id, name, quantity, unit, unit_price, task_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          itemId,
          id,
          item.productId || 'UNKNOWN',
          item.name,
          item.quantity || 1,
          item.unit || 'واحد',
          item.price || 0,
          cleanVal(item.taskId)
        ]
      );
    }

    // Also record operation entry for orchard ledger
    const opId = 'store_sync_' + order.storeOrderId;
    if (order.landId) {
      const itemsSummary = (order.items || []).map(i => `${i.name} (${i.quantity} ${i.unit || 'واحد'})`).join('، ');
      await OperationsRepo.create({
        id: opId,
        landId: order.landId,
        typeId: 'store_procurement',
        title: `خرید مستقیم نهاده از فروشگاه (فاکتور #${order.invoiceNumber || order.storeOrderId})`,
        description: `ثبت سفارش تسویه شده آنلاین - اقلام: ${itemsSummary}`,
        materialsUsed: itemsSummary,
        cost: order.totalAmount
      });
    }

    return { id, storeOrderId: order.storeOrderId, operationId: opId };
  }
};

// ------------------------------------------------------------------------------
// Store Products Cache Repository
// ------------------------------------------------------------------------------
export const StoreProductsCacheRepo = {
  async getAll(): Promise<any[]> {
    const p = getPool();
    const [rows] = await p.query<RowDataPacket[]>(
      `SELECT * FROM store_products_cache ORDER BY name ASC`
    );
    return rows.map(r => ({
      id: r.product_id,
      name: r.name,
      pricePerUnit: Number(r.price),
      stockCount: r.stock,
      inStock: r.stock > 0,
      syncedAt: r.synced_at
    }));
  },

  async upsertBatch(products: Array<{ id: string; name: string; pricePerUnit: number; stockCount?: number }>): Promise<void> {
    const p = getPool();
    for (const prod of products) {
      await p.query(
        `INSERT INTO store_products_cache (product_id, name, price, stock, synced_at)
         VALUES (?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE name = VALUES(name), price = VALUES(price), stock = VALUES(stock), synced_at = NOW()`,
        [prod.id, prod.name, prod.pricePerUnit || 0, prod.stockCount || 0]
      );
    }
  }
};

// ------------------------------------------------------------------------------
// Integration Audit Log Repository
// ------------------------------------------------------------------------------
export const IntegrationAuditLogRepo = {
  async log(endpoint: string, ip: string, statusCode: number, ownerId?: string): Promise<void> {
    try {
      const p = getPool();
      await p.query(
        `INSERT INTO integration_audit_log (id, endpoint, ip, status_code, owner_id)
         VALUES (?, ?, ?, ?, ?)`,
        [ensureId(), endpoint, ip || '127.0.0.1', statusCode, cleanVal(ownerId)]
      );
    } catch (err: any) {
      console.error('Audit log error:', err.message);
    }
  }
};

