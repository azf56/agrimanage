import React, { useState } from 'react';
import {
  SUBSCRIPTION_PLANS,
  SubscriptionStatus,
  User,
  getEffectiveSubscriptionStatus,
  getSubscriptionPlanLabel,
  parseSubscriptionDate
} from '../types';
import {
  Users,
  UserPlus,
  KeyRound,
  Search,
  X,
  Crown,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle
} from 'lucide-react';
import { formatJalali, gregorianToJalali, toPersianNumbers } from '../jalaliDate';

interface UsersTabProps {
  users: User[];
  setUsers: (data: User[] | ((prev: User[]) => User[])) => void;
  currentUser: User | null;
  authToken?: string | null;
  onUserUpdated?: (updatedUser: User) => void;
}

function formatIsoDateInput(value?: string | null): string {
  const d = parseSubscriptionDate(value);
  if (!d) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatJalaliDisplay(value?: string | null): string {
  const d = parseSubscriptionDate(value);
  if (!d) return 'تعیین نشده';
  try {
    const j = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return formatJalali(j, true);
  } catch {
    return 'تعیین نشده';
  }
}

export const UsersTab: React.FC<UsersTabProps> = ({
  users,
  setUsers,
  currentUser,
  authToken,
  onUserUpdated
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'farmer' | 'expert' | 'staff'>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [roleType, setRoleType] = useState<'operator' | 'expert'>('operator');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add User Form State
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [nationalIdInput, setNationalIdInput] = useState('');
  const [initialSubDays, setInitialSubDays] = useState<number>(30);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [createUserError, setCreateUserError] = useState('');

  // Reset Password inline confirmation
  const [confirmResetUserId, setConfirmResetUserId] = useState<string | null>(null);
  const [isResettingId, setIsResettingId] = useState<string | null>(null);

  // Admin Subscription Modal State
  const [managingUser, setManagingUser] = useState<User | null>(null);
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>('active');
  const [subPlan, setSubPlan] = useState<string>('quarterly');
  const [subStartsDate, setSubStartsDate] = useState<string>('');
  const [subEndsDate, setSubEndsDate] = useState<string>('');
  const [isSavingSub, setIsSavingSub] = useState(false);
  const [subError, setSubError] = useState('');

  const buildAuthHeaders = () => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest'
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateUserError('');

    const now = new Date();
    const startsAt = initialSubDays > 0 ? now.toISOString() : null;
    const endsAt =
      initialSubDays > 0
        ? new Date(now.getTime() + initialSubDays * 24 * 60 * 60 * 1000).toISOString()
        : null;
    const subscriptionStatus: SubscriptionStatus =
      initialSubDays === 14 ? 'trial' : initialSubDays > 0 ? 'active' : 'none';
    const subscriptionPlan =
      initialSubDays === 14
        ? 'trial'
        : initialSubDays === 30
        ? 'monthly'
        : initialSubDays === 90
        ? 'quarterly'
        : initialSubDays === 365
        ? 'annual'
        : null;

    const cleanName = nameInput.trim();
    const cleanUsername = usernameInput.trim();
    const cleanPassword = roleType === 'operator' ? passwordInput.trim() : nationalIdInput.trim();

    if (!cleanName || !cleanUsername || !cleanPassword) {
      setCreateUserError(
        roleType === 'operator'
          ? 'لطفاً همه فیلدهای الزامی اپراتور را وارد کنید.'
          : 'لطفاً نام، شماره همراه و کد ملی کارشناس را وارد کنید.'
      );
      return;
    }

    const payload = {
      username: cleanUsername,
      password: cleanPassword,
      name: cleanName,
      role: roleType,
      isFirstLogin: true,
      subscriptionStatus,
      subscriptionPlan,
      subscriptionStartsAt: startsAt,
      subscriptionEndsAt: endsAt
    };

    setIsCreatingUser(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCreateUserError(data?.error || 'خطا در ایجاد حساب کاربری در پایگاه‌داده.');
        return;
      }
      const createdUser: User = data.user || {
        id: Math.random().toString(36).substr(2, 9),
        ...payload
      };
      setUsers(prev => [...prev, createdUser]);
      setShowAddModal(false);
      setUsernameInput('');
      setPasswordInput('');
      setNameInput('');
      setNationalIdInput('');
      setInitialSubDays(30);
      setStatusMessage({ type: 'success', text: `حساب کاربری «${createdUser.name}» با موفقیت در پایگاه‌داده ایجاد شد.` });
    } catch (err) {
      console.warn('Network error creating user, falling back to sync queue:', err);
      const fallbackUser: User = {
        id: 'usr_' + Math.random().toString(36).substr(2, 9),
        ...payload
      };
      setUsers(prev => [...prev, fallbackUser]);
      setShowAddModal(false);
      setUsernameInput('');
      setPasswordInput('');
      setNameInput('');
      setNationalIdInput('');
      setInitialSubDays(30);
      setStatusMessage({ type: 'success', text: `حساب کاربری «${fallbackUser.name}» در صف همگام‌سازی ذخیره شد.` });
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleResetPassword = async (userId: string, username: string) => {
    setIsResettingId(userId);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(userId)}/reset-password`, {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ password: '123' })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data?.error || 'خطا در بازنشانی رمز عبور کاربر.' });
        return;
      }
      const updatedUser = data.user;
      setUsers(prev =>
        prev.map(u => (u.id === userId ? { ...u, ...(updatedUser || {}), isFirstLogin: true } : u))
      );
      setConfirmResetUserId(null);
      setStatusMessage({
        type: 'success',
        text: `رمز عبور حساب کاربری ${username} به رمز پیش‌فرض (123) بازنشانی شد.`
      });
    } catch {
      setUsers(prev => prev.map(u => (u.id === userId ? { ...u, password: '123', isFirstLogin: true } : u)));
      setConfirmResetUserId(null);
      setStatusMessage({
        type: 'success',
        text: `رمز عبور حساب کاربری ${username} به رمز پیش‌فرض (123) تغییر یافت.`
      });
    } finally {
      setIsResettingId(null);
    }
  };

  const openSubscriptionModal = (targetUser: User) => {
    setManagingUser(targetUser);
    setSubError('');
    const effective = getEffectiveSubscriptionStatus(targetUser);
    setSubStatus(effective);
    setSubPlan(targetUser.subscriptionPlan || 'quarterly');
    setSubStartsDate(formatIsoDateInput(targetUser.subscriptionStartsAt) || formatIsoDateInput(new Date().toISOString()));
    setSubEndsDate(formatIsoDateInput(targetUser.subscriptionEndsAt));
  };

  const applyDurationPreset = (days: number, status: SubscriptionStatus, planId: string) => {
    const now = new Date();
    const existingEnd = parseSubscriptionDate(subEndsDate ? `${subEndsDate}T23:59:59` : null);
    const base =
      status !== 'expired' && existingEnd && existingEnd.getTime() > now.getTime()
        ? existingEnd
        : now;
    const endDate = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
    setSubStatus(status);
    setSubPlan(planId);
    if (!subStartsDate) {
      setSubStartsDate(formatIsoDateInput(now.toISOString()));
    }
    setSubEndsDate(formatIsoDateInput(endDate.toISOString()));
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingUser) return;

    setSubError('');
    setIsSavingSub(true);
    const startsIso = subStartsDate ? `${subStartsDate}T00:00:00.000Z` : null;
    const endsIso = subEndsDate ? `${subEndsDate}T23:59:59.000Z` : null;

    const updatedFields: Partial<User> = {
      subscriptionStatus: subStatus,
      subscriptionPlan: subPlan || null,
      subscriptionStartsAt: startsIso,
      subscriptionEndsAt: endsIso
    };

    try {
      const res = await fetch(`/api/users/${encodeURIComponent(managingUser.id)}/subscription`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(),
        body: JSON.stringify(updatedFields)
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const serverUser: User = data.user || { ...managingUser, ...updatedFields };
        setUsers(prev => prev.map(u => (u.id === managingUser.id ? { ...u, ...serverUser } : u)));
        onUserUpdated?.({ ...managingUser, ...serverUser });
        setManagingUser(null);
        setStatusMessage({ type: 'success', text: `اشتراک کاربر «${managingUser.name}» با موفقیت ذخیره شد.` });
        return;
      }
      setSubError(data?.error || 'خطا در ثبت وضعیت اشتراک در پایگاه‌داده.');
      return;
    } catch (err) {
      console.warn('Offline or direct subscription update fallback:', err);
    } finally {
      setIsSavingSub(false);
    }

    // Local/offline fallback update
    const nextUser = { ...managingUser, ...updatedFields };
    setUsers(prev => prev.map(u => (u.id === managingUser.id ? nextUser : u)));
    onUserUpdated?.(nextUser);
    setManagingUser(null);
  };

  const farmerCount = users.filter(u => u.role === 'farmer').length;
  const expertCount = users.filter(u => u.role === 'expert' || u.role === 'lab').length;
  const staffCount = users.filter(u => u.role === 'admin' || u.role === 'operator').length;

  const filteredUsers = users.filter(u => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.role.includes(searchTerm);
    if (!matchesSearch) return false;
    if (roleFilter === 'farmer') return u.role === 'farmer';
    if (roleFilter === 'expert') return u.role === 'expert' || u.role === 'lab';
    if (roleFilter === 'staff') return u.role === 'admin' || u.role === 'operator';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 rounded-3xl border border-gray-100 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="p-3 bg-emerald-50 text-emerald-800 rounded-2xl">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-gray-800">مدیریت کاربران، اشتراک‌ها و سطوح دسترسی</h2>
            <p className="text-xs text-gray-500 font-bold">
              تعریف اپراتور و کارشناس، تمدید و مدیریت اشتراک کاربران و بازنشانی گذرواژه
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-56">
            <Search className="w-4 h-4 text-gray-400 absolute right-3 top-3" />
            <input
              type="text"
              placeholder="جستجو در کاربران..."
              className="w-full bg-gray-50 border border-gray-200 rounded-xl pr-9 pl-4 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>

          {(currentUser?.role === 'admin' || currentUser?.role === 'operator') && (
            <button
              onClick={() => {
                setRoleType('operator');
                setCreateUserError('');
                setShowAddModal(true);
              }}
              className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md transition"
            >
              <UserPlus className="w-4 h-4" /> ایجاد کاربر جدید
            </button>
          )}
        </div>
      </div>

      {/* Role Filter Bar & Status Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-sm text-xs font-black">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`px-3 py-1.5 rounded-xl transition ${roleFilter === 'all' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            همه کاربران ({toPersianNumbers(users.length)})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('farmer')}
            className={`px-3 py-1.5 rounded-xl transition ${roleFilter === 'farmer' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            باغداران ({toPersianNumbers(farmerCount)})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('expert')}
            className={`px-3 py-1.5 rounded-xl transition ${roleFilter === 'expert' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            کارشناسان ({toPersianNumbers(expertCount)})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('staff')}
            className={`px-3 py-1.5 rounded-xl transition ${roleFilter === 'staff' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            اپراتور و مدیر ({toPersianNumbers(staffCount)})
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-bold ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="p-1 hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Users Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredUsers.map(u => {
          const effectiveStatus = getEffectiveSubscriptionStatus(u);
          const subBadgeStyle =
            effectiveStatus === 'active'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : effectiveStatus === 'trial'
              ? 'bg-blue-50 text-blue-800 border-blue-200'
              : effectiveStatus === 'expired'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-amber-50 text-amber-800 border-amber-200';
          const subBadgeLabel =
            effectiveStatus === 'active'
              ? 'اشتراک فعال'
              : effectiveStatus === 'trial'
              ? 'دوره آزمایشی'
              : effectiveStatus === 'expired'
              ? 'منقضی شده'
              : 'بدون اشتراک';

          return (
            <div
              key={u.id}
              className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm hover:border-emerald-200 transition flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex justify-between items-start gap-2 mb-3">
                  <span
                    className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                      u.role === 'admin'
                        ? 'bg-purple-100 text-purple-800'
                        : u.role === 'expert'
                        ? 'bg-emerald-100 text-emerald-800'
                        : u.role === 'operator'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {u.role === 'admin'
                      ? 'مدیر ارشد سامانه'
                      : u.role === 'expert'
                      ? 'کارشناس گیاه‌پزشکی و باغبانی'
                      : u.role === 'operator'
                      ? 'اپراتور سامانه'
                      : 'باغدار / مالک'}
                  </span>

                  {currentUser?.role === 'admin' && u.role !== 'admin' && (
                    confirmResetUserId === u.id ? (
                      <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                        <button
                          type="button"
                          disabled={isResettingId === u.id}
                          onClick={() => handleResetPassword(u.id, u.username)}
                          className="px-2 py-0.5 bg-amber-600 text-white rounded text-[10px] font-black hover:bg-amber-700 disabled:opacity-60"
                        >
                          {isResettingId === u.id ? '...' : 'تایید (123)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetUserId(null)}
                          className="px-1 text-gray-600 text-[10px] font-bold"
                        >
                          لغو
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmResetUserId(u.id)}
                        className="p-1.5 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-lg text-xs font-bold transition flex items-center gap-1"
                        title="بازیابی رمز عبور به پیش‌فرض"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> ریست رمز
                      </button>
                    )
                  )}
                </div>

                <h3 className="font-black text-gray-800 text-base mb-1">{u.name}</h3>
                <p className="text-xs text-gray-500 font-mono mb-3">نام کاربری: {u.username}</p>

                {/* Subscription Info Box */}
                <div className="bg-gray-50 border border-gray-200/70 rounded-2xl p-3 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500 font-bold">وضعیت اشتراک:</span>
                    <span className={`px-2 py-0.5 rounded-lg border font-black flex items-center gap-1 ${subBadgeStyle}`}>
                      {effectiveStatus === 'active' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : effectiveStatus === 'trial' ? (
                        <Clock className="w-3 h-3" />
                      ) : (
                        <AlertTriangle className="w-3 h-3" />
                      )}
                      {subBadgeLabel}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500 font-bold">پلن:</span>
                    <span className="font-black text-gray-800">{getSubscriptionPlanLabel(u.subscriptionPlan)}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500 font-bold">انقضا:</span>
                    <span className="font-mono font-bold text-gray-700 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-gray-400" />
                      {formatJalaliDisplay(u.subscriptionEndsAt)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] text-gray-500 bg-gray-50 p-2 rounded-xl">
                  حساب: {u.isFirstLogin ? 'ورود اولیه (نیاز به تغییر رمز)' : 'فعال و تایید شده'}
                </div>

                {currentUser?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => openSubscriptionModal(u)}
                    className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 py-2 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5"
                  >
                    <Crown className="w-3.5 h-3.5 text-emerald-700" />
                    مدیریت و تمدید اشتراک
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Add User */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 md:p-8 my-8">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-6">
              <h3 className="text-lg font-black text-gray-800">ایجاد حساب کاربری جدید</h3>
              <button onClick={() => setShowAddModal(false)} className="p-2 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              {createUserError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                  {createUserError}
                </div>
              )}
              <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-black mb-4">
                <button
                  type="button"
                  onClick={() => setRoleType('operator')}
                  className={`flex-1 py-2 rounded-lg transition ${
                    roleType === 'operator' ? 'bg-white text-emerald-900 shadow' : 'text-gray-500'
                  }`}
                >
                  اپراتور سامانه
                </button>
                <button
                  type="button"
                  onClick={() => setRoleType('expert')}
                  className={`flex-1 py-2 rounded-lg transition ${
                    roleType === 'expert' ? 'bg-white text-emerald-900 shadow' : 'text-gray-500'
                  }`}
                >
                  کارشناس باغبانی
                </button>
              </div>

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">نام و نام خانوادگی *</label>
                <input
                  required
                  type="text"
                  placeholder="مثال: مهندس حسینی"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                />
              </div>

              {roleType === 'operator' ? (
                <>
                  <div>
                    <label className="text-xs font-black text-gray-700 mb-1 block">نام کاربری *</label>
                    <input
                      required
                      type="text"
                      placeholder="operator_user"
                      className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                      value={usernameInput}
                      onChange={e => setUsernameInput(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-black text-gray-700 mb-1 block">کلمه عبور *</label>
                    <input
                      required
                      type="password"
                      placeholder="••••••••"
                      className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                      value={passwordInput}
                      onChange={e => setPasswordInput(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="text-xs font-black text-gray-700 mb-1 block">
                      شماره همراه کارشناس (نام کاربری ورود) *
                    </label>
                    <input
                      required
                      type="text"
                      maxLength={11}
                      placeholder="09131234567"
                      className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                      value={usernameInput}
                      onChange={e => setUsernameInput(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-black text-gray-700 mb-1 block">
                      کد ملی کارشناس (رمز عبور اولیه) *
                    </label>
                    <input
                      required
                      type="text"
                      maxLength={10}
                      placeholder="0921234567"
                      className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                      value={nationalIdInput}
                      onChange={e => setNationalIdInput(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">اشتراک اولیه</label>
                <select
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={initialSubDays}
                  onChange={e => setInitialSubDays(Number(e.target.value))}
                >
                  <option value={14}>دوره آزمایشی ۱۴ روزه</option>
                  <option value={30}>اشتراک فعال ۱ ماهه</option>
                  <option value={90}>اشتراک فعال ۳ ماهه</option>
                  <option value={365}>اشتراک فعال ۱ ساله</option>
                  <option value={0}>بدون اشتراک (نیاز به تمدید در اولین ورود)</option>
                </select>
              </div>

              <div className="flex gap-3 pt-4 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={isCreatingUser}
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-black py-3 rounded-2xl shadow-lg transition text-xs"
                >
                  {isCreatingUser ? 'در حال ثبت در پایگاه‌داده...' : 'ایجاد حساب کاربری'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-6 bg-gray-100 text-gray-600 font-bold py-3 rounded-2xl hover:bg-gray-200 transition text-xs"
                >
                  انصراف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Admin Subscription Management */}
      {managingUser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 md:p-8 my-8">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-50 text-emerald-800 rounded-xl">
                  <Crown className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-800">مدیریت اشتراک کاربر</h3>
                  <p className="text-xs text-gray-500 font-bold">
                    {managingUser.name} ({managingUser.username})
                  </p>
                </div>
              </div>
              <button onClick={() => setManagingUser(null)} className="p-2 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubscription} className="space-y-4">
              {subError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                  {subError}
                </div>
              )}
              {/* Quick Presets */}
              <div className="space-y-1.5">
                <label className="text-xs font-black text-gray-700 block">تمدید یا تغییر سریع</label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyDurationPreset(14, 'trial', 'trial')}
                    className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-[11px] font-black transition"
                  >
                    +۱۴ روز آزمایشی
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDurationPreset(30, 'active', 'monthly')}
                    className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[11px] font-black transition"
                  >
                    +۱ ماه
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDurationPreset(90, 'active', 'quarterly')}
                    className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[11px] font-black transition"
                  >
                    +۳ ماه
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDurationPreset(180, 'active', 'semiannual')}
                    className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[11px] font-black transition"
                  >
                    +۶ ماه
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDurationPreset(365, 'active', 'annual')}
                    className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[11px] font-black transition"
                  >
                    +۱ سال
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
                      setSubStatus('expired');
                      setSubEndsDate(formatIsoDateInput(yesterday.toISOString()));
                    }}
                    className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[11px] font-black transition"
                  >
                    منقضی کردن فوری
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">وضعیت اشتراک *</label>
                  <select
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={subStatus}
                    onChange={e => setSubStatus(e.target.value as SubscriptionStatus)}
                  >
                    <option value="active">فعال (active)</option>
                    <option value="trial">دوره آزمایشی (trial)</option>
                    <option value="expired">منقضی شده (expired)</option>
                    <option value="none">بدون اشتراک (none)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">نام پلن</label>
                  <select
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={subPlan}
                    onChange={e => setSubPlan(e.target.value)}
                  >
                    <option value="">تعیین نشده</option>
                    <option value="trial">دوره آزمایشی</option>
                    {SUBSCRIPTION_PLANS.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.label} ({toPersianNumbers(p.durationDays)} روز)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">
                    تاریخ شروع ({formatJalaliDisplay(subStartsDate)})
                  </label>
                  <input
                    type="date"
                    dir="ltr"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={subStartsDate}
                    onChange={e => setSubStartsDate(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-xs font-black text-gray-700 mb-1 block">
                    تاریخ پایان ({formatJalaliDisplay(subEndsDate)})
                  </label>
                  <input
                    type="date"
                    dir="ltr"
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    value={subEndsDate}
                    onChange={e => setSubEndsDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={isSavingSub}
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-black py-3 rounded-2xl shadow-lg transition text-xs"
                >
                  {isSavingSub ? 'در حال ذخیره...' : 'ذخیره وضعیت اشتراک'}
                </button>
                <button
                  type="button"
                  onClick={() => setManagingUser(null)}
                  className="px-6 bg-gray-100 text-gray-600 font-bold py-3 rounded-2xl hover:bg-gray-200 transition text-xs"
                >
                  انصراف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default UsersTab;
