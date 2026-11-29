import React, { useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  LogOut,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trees,
  X
} from 'lucide-react';
import {
  SUBSCRIPTION_PLANS,
  SubscriptionPlanOption,
  SubscriptionStatus,
  User,
  getEffectiveSubscriptionStatus,
  getSubscriptionPlanLabel,
  hasActiveSubscription,
  parseSubscriptionDate
} from '../types';
import { formatJalali, gregorianToJalali, toPersianNumbers } from '../jalaliDate';

export interface SubscriptionRenewalPayload {
  planId: string;
  planLabel: string;
  durationDays: number;
  status: SubscriptionStatus;
}

interface SubscriptionRenewalProps {
  user: User;
  mode?: 'fullscreen' | 'modal';
  onRenew: (payload: SubscriptionRenewalPayload) => Promise<void> | void;
  onClose?: () => void;
  onLogout?: () => void;
}

export function formatSubscriptionDateJalali(value?: string | null): string {
  const d = parseSubscriptionDate(value);
  if (!d) return 'تعیین نشده';
  try {
    const j = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return formatJalali(j, true);
  } catch {
    return 'تعیین نشده';
  }
}

export function getStatusMeta(status: SubscriptionStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'active':
      return {
        label: 'اشتراک فعال',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200'
      };
    case 'trial':
      return {
        label: 'دوره آزمایشی فعال',
        badgeClass: 'bg-blue-100 text-blue-800 border-blue-200'
      };
    case 'expired':
      return {
        label: 'منقضی شده',
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-200'
      };
    default:
      return {
        label: 'بدون اشتراک فعال',
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-200'
      };
  }
}

function getRoleLabel(role: User['role']): string {
  switch (role) {
    case 'admin':
      return 'مدیر ارشد سامانه';
    case 'expert':
      return 'کارشناس گیاه‌پزشکی و باغبانی';
    case 'operator':
      return 'اپراتور سامانه';
    case 'lab':
      return 'کارشناس آزمایشگاه';
    default:
      return 'باغدار / مالک';
  }
}

export const SubscriptionRenewal: React.FC<SubscriptionRenewalProps> = ({
  user,
  mode = 'fullscreen',
  onRenew,
  onClose,
  onLogout
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<string>('quarterly');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const effectiveStatus = getEffectiveSubscriptionStatus(user);
  const isActive = hasActiveSubscription(user);
  const statusMeta = getStatusMeta(effectiveStatus);
  const isFarmer = user.role === 'farmer';

  const selectedPlan: SubscriptionPlanOption =
    SUBSCRIPTION_PLANS.find(p => p.id === selectedPlanId) || SUBSCRIPTION_PLANS[1];

  const remainingDays = (() => {
    const end = parseSubscriptionDate(user.subscriptionEndsAt);
    if (!end) return null;
    const diff = Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return diff;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsSubmitting(true);

    try {
      await onRenew({
        planId: selectedPlan.id,
        planLabel: selectedPlan.label,
        durationDays: selectedPlan.durationDays,
        status: 'active'
      });
      setSuccessMsg(`اشتراک «${selectedPlan.label}» با موفقیت ثبت و فعال گردید.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در ثبت درخواست تمدید اشتراک. لطفاً دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const cardContent = (
    <div className="bg-white rounded-3xl border border-gray-200/80 shadow-2xl w-full max-w-3xl overflow-hidden">
      {/* Top Emerald Banner */}
      <div className="bg-gradient-to-l from-[#164e26] to-[#1a5c2a] text-white p-6 md:p-7 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 bg-white/15 border border-white/20 rounded-2xl shrink-0">
            {isActive ? (
              <Crown className="w-7 h-7 text-amber-300" />
            ) : (
              <ShieldAlert className="w-7 h-7 text-amber-300" />
            )}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black bg-white/15 px-2.5 py-0.5 rounded-lg">
                سامانه جامع مدیریت باغات پسته
              </span>
              <span className="text-[11px] font-bold text-emerald-200">
                {getRoleLabel(user.role)}
              </span>
            </div>
            <h2 className="text-lg md:text-xl font-black tracking-tight">
              {isActive
                ? 'مدیریت و تمدید اشتراک سامانه'
                : isFarmer
                ? 'اشتراک شما به پایان رسیده است'
                : 'اشتراک حساب کاربری شما به پایان رسیده است'}
            </h2>
            <p className="text-xs text-emerald-100/90 font-medium leading-relaxed">
              {isActive
                ? 'می‌توانید پیش از اتمام اعتبار فعلی، اشتراک خود را برای دوره جدید تمدید کنید.'
                : isFarmer
                ? 'امکان مشاهده سوابق، بازدیدها، دستورالعمل‌ها و گفتگوهای قبلی برای شما فعال است. برای ارسال پیام جدید یا ثبت اقدامات تازه، لطفاً اشتراک خود را تمدید کنید.'
                : 'دسترسی به بخش‌های مدیریتی و عملیاتی سامانه تا زمان تمدید اشتراک متوقف شده است. لطفاً یکی از پلن‌های زیر را انتخاب و اشتراک خود را تمدید نمایید.'}
            </p>
          </div>
        </div>

        {mode === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition shrink-0"
            title="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Body */}
      <form onSubmit={handleSubmit} className="p-6 md:p-7 space-y-6">
        {/* Current Subscription Summary */}
        <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="space-y-1">
            <span className="text-[11px] text-gray-500 font-bold block">صاحب حساب</span>
            <span className="font-black text-gray-900 block truncate">{user.name}</span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-gray-500 font-bold block">وضعیت اشتراک</span>
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-black ${statusMeta.badgeClass}`}>
              {isActive ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
              {statusMeta.label}
            </span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-gray-500 font-bold block">پلن فعلی</span>
            <span className="font-black text-gray-800 block">
              {getSubscriptionPlanLabel(user.subscriptionPlan)}
            </span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-gray-500 font-bold block">تاریخ انقضا</span>
            <span className="font-mono font-black text-gray-800 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              {formatSubscriptionDateJalali(user.subscriptionEndsAt)}
              {remainingDays !== null && remainingDays > 0 && (
                <span className="text-[10px] text-emerald-700 font-sans mr-1">
                  ({toPersianNumbers(remainingDays)} روز مانده)
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Plan Selection */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-gray-800 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-700" />
              انتخاب پلن تمدید اشتراک
            </h3>
            <span className="text-[11px] text-gray-500 font-bold">
              فعال‌سازی آنی پس از تایید
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SUBSCRIPTION_PLANS.map(plan => {
              const isSelected = plan.id === selectedPlanId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`text-right p-4 rounded-2xl border-2 transition flex flex-col justify-between gap-2 relative ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-50/70 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-gray-900">{plan.label}</span>
                        {plan.badge && (
                          <span className="text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                            {plan.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-600 font-medium leading-relaxed">
                        {plan.description}
                      </p>
                    </div>

                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'border-gray-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-gray-200/70 flex items-center justify-between w-full text-xs">
                    <span className="font-bold text-gray-500">
                      مدت اعتبار: {toPersianNumbers(plan.durationDays)} روز
                    </span>
                    <span className="font-black text-emerald-800 font-mono">
                      {toPersianNumbers(plan.priceToman.toLocaleString('fa-IR'))}{' '}
                      <span className="font-sans text-[11px] font-bold">تومان</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-3.5 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl p-3.5 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 sm:flex-none bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white px-6 py-3 rounded-2xl text-xs font-black shadow-lg shadow-emerald-900/15 transition flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  در حال ثبت و تمدید اشتراک...
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4" />
                  تمدید و فعال‌سازی {selectedPlan.label}
                </>
              )}
            </button>

            {mode === 'modal' && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl text-xs font-bold transition"
              >
                بازگشت به مشاهده سوابق
              </button>
            )}
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl text-xs font-black transition flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              خروج از حساب کاربری
            </button>
          )}
        </div>
      </form>
    </div>
  );

  if (mode === 'modal') {
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
        <div className="my-8 w-full max-w-3xl">{cardContent}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f7f5] flex flex-col items-center justify-center p-4 md:p-6">
      <div className="mb-4 flex items-center gap-2 text-emerald-900">
        <div className="p-2 bg-emerald-700 text-white rounded-xl">
          <Trees className="w-5 h-5" />
        </div>
        <span className="font-black text-sm">سامانه هوشمند مدیریت باغات پسته</span>
      </div>
      {cardContent}
    </div>
  );
};

export default SubscriptionRenewal;
