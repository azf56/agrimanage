import React, { useState, useEffect } from 'react';
import { 
  Trees, 
  Home, 
  Layers, 
  ClipboardCheck, 
  FlaskConical, 
  CheckSquare, 
  MapPin, 
  MessageSquare, 
  Users,
  Users as UsersIcon, 
  LogOut, 
  Bell, 
  ShieldCheck, 
  Sprout, 
  Activity, 
  Phone,
  UserCheck,
  Calendar,
  Lock,
  ChevronDown,
  X,
  Menu,
  Sliders,
  Database,
  Wifi,
  WifiOff,
  RefreshCw,
  Globe
} from 'lucide-react';


import { 
  User, 
  Owner, 
  Land, 
  WaterSource, 
  Visit, 
  LabAnalysis, 
  Task, 
  Message,
  LookupItem,
  AgroClimateThresholds,
  DEFAULT_AGRO_THRESHOLDS
} from './types';
import { defaultLookupItems } from './defaultLookups';
import { fetchWeatherThresholds, saveWeatherThresholds } from './weatherService';

import DashboardTab from './components/DashboardTab';
import AraziTab from './components/AraziTab';
import VisitsTab from './components/VisitsTab';
import AnalysesTab from './components/AnalysesTab';
import TasksTab from './components/TasksTab';
import MapReport from './components/MapReport';
import ChatTab from './components/ChatTab';
import UsersTab from './components/UsersTab';
import LookupsTab from './components/LookupsTab';
import JalaliWeatherCalendar from './components/JalaliWeatherCalendar';
import Sidebar, { ActiveTab } from './components/Sidebar';
import Login from './components/Login';
import MobileNavigation from './components/MobileNavigation';
import CpanelDbModal from './components/CpanelDbModal';
import { StoreIntegrationHubModal } from './components/StoreIntegrationHubModal';
import LandDossierModal from './components/LandDossierModal';
import DossierTab from './components/DossierTab';
import { getTodayJalali, toPersianNumbers } from './jalaliDate';
import { 
  getLocalCachedData, 
  saveLocalCachedData, 
  getOfflineQueue, 
  enqueueOfflineAction, 
  performFullSync, 
  testServerConnection,
  getLastSyncTimeFormatted,
  mergeDefaultLabLookups
} from './offlineSync';

export const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [araziSubTab, setAraziSubTab] = useState<'lands' | 'owners' | 'water'>('lands');
  const [isSidebarOpenMobile, setIsSidebarOpenMobile] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showPasswordChangeModal, setShowPasswordChangeModal] = useState(false);
  const [showCpanelModal, setShowCpanelModal] = useState(false);
  const [showStoreHubModal, setShowStoreHubModal] = useState(false);
  const [dossierLandId, setDossierLandId] = useState<string | null>(null);
  const [landToEditFromDossier, setLandToEditFromDossier] = useState<Land | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [defaultOwnerId, setDefaultOwnerId] = useState<string>(() => {
    try {
      return localStorage.getItem('agrimanage_default_owner_id') || '';
    } catch {
      return '';
    }
  });

  // Offline Engine & Network Sync States
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [lastSyncTime, setLastSyncTime] = useState<string>('');

  // Domain Data States
  const [users, setUsers] = useState<User[]>([]);
  const [owners, setOwners] = useState<Owner[]>([]);
  const [lands, setLands] = useState<Land[]>([]);
  const [waterSources, setWaterSources] = useState<WaterSource[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [labAnalyses, setLabAnalyses] = useState<LabAnalysis[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [lookups, setLookups] = useState<LookupItem[]>(defaultLookupItems);
  const [weatherThresholds, setWeatherThresholds] = useState<AgroClimateThresholds>(DEFAULT_AGRO_THRESHOLDS);
  const [isLoading, setIsLoading] = useState(true);

  const API_URL = '/api';

  // Persist default active farmer selection for staff roles
  useEffect(() => {
    try {
      if (defaultOwnerId) {
        localStorage.setItem('agrimanage_default_owner_id', defaultOwnerId);
      } else {
        localStorage.removeItem('agrimanage_default_owner_id');
      }
    } catch {
      // ignore storage quota errors
    }
  }, [defaultOwnerId]);

  useEffect(() => {
    if (defaultOwnerId && owners.length > 0 && !owners.some(o => o.id === defaultOwnerId)) {
      setDefaultOwnerId('');
    }
  }, [defaultOwnerId, owners]);

  // Instant Offline Boot & Sync Setup
  useEffect(() => {
    // 1. Instant local database cache load (instant zero-latency startup in orchards without network)
    const cached = getLocalCachedData();
    if (cached) {
      if (cached.users?.length) setUsers(cached.users);
      if (cached.owners?.length) setOwners(cached.owners);
      if (cached.lands?.length) setLands(cached.lands);
      if (cached.waterSources?.length) setWaterSources(cached.waterSources);
      if (cached.visits?.length) setVisits(cached.visits);
      if (cached.labAnalyses?.length) setLabAnalyses(cached.labAnalyses);
      if (cached.tasks?.length) setTasks(cached.tasks);
      if (cached.messages?.length) setMessages(cached.messages);
      if (cached.lookups?.length) setLookups(mergeDefaultLabLookups(cached.lookups));
    }
    setPendingSyncCount(getOfflineQueue().length);
    setLastSyncTime(getLastSyncTimeFormatted());

    // 2. Network connection change listeners
    const handleOnline = () => {
      setIsOnline(true);
      triggerFullSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // 3. Initial connection test and sync
    const initFetch = async () => {
      let serverOnline = false;
      try {
        serverOnline = await testServerConnection(API_URL);
        setIsOnline(serverOnline);
        if (serverOnline) {
          await triggerFullSync();
        }
      } catch (e) {
        console.warn('Backend fetch fallback/offline mode active:', e);
      } finally {
        setIsLoading(false);
      }

      // Verify existing user session with backend when online, or restore cached session offline
      const savedUser = localStorage.getItem('pistachio_user');
      if (savedUser) {
        try {
          if (serverOnline) {
            const meRes = await fetch(`${API_URL}/auth/me`, {
              method: 'GET',
              credentials: 'include',
              headers: { 'Cache-Control': 'no-cache' }
            });
            if (meRes.ok) {
              const meData = await meRes.json();
              if (meData?.user) {
                setCurrentUser(meData.user);
                setAuthToken(meData.token || null);
                setIsAuthenticated(true);
                localStorage.setItem('pistachio_user', JSON.stringify(meData.user));
                return;
              }
            }
            // Legacy/expired session: clear and require fresh login to issue signed session cookie & token
            localStorage.removeItem('pistachio_user');
            setIsAuthenticated(false);
            setCurrentUser(null);
            setAuthToken(null);
          } else {
            const u = JSON.parse(savedUser);
            setCurrentUser(u);
            setIsAuthenticated(true);
          }
        } catch (e) {
          console.error(e);
        }
      }
    };

    initFetch();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Load persisted regional climate & chilling thresholds from database when authenticated
  useEffect(() => {
    if (!isAuthenticated || !isOnline) return;
    fetchWeatherThresholds(authToken).then(t => {
      setWeatherThresholds(t);
    });
  }, [isAuthenticated, isOnline, authToken]);

  const handleSaveWeatherThresholds = async (next: AgroClimateThresholds) => {
    const res = await saveWeatherThresholds(next, authToken);
    if (res.success && res.thresholds) {
      setWeatherThresholds(res.thresholds);
    }
    return res;
  };

  // Full Two-Way Sync Engine Execution
  const triggerFullSync = async () => {
    setIsSyncing(true);
    try {
      const result = await performFullSync(API_URL, (merged) => {
        if (merged.users) setUsers(merged.users);
        if (merged.owners) setOwners(merged.owners);
        if (merged.lands) setLands(merged.lands);
        if (merged.waterSources) setWaterSources(merged.waterSources);
        if (merged.visits) setVisits(merged.visits);
        if (merged.labAnalyses) setLabAnalyses(merged.labAnalyses);
        if (merged.tasks) setTasks(merged.tasks);
        if (merged.messages) setMessages(merged.messages);
        if (merged.lookups) setLookups(mergeDefaultLabLookups(merged.lookups));
      });

      if (result.success) {
        setIsOnline(true);
        setPendingSyncCount(getOfflineQueue().length);
        setLastSyncTime(getLastSyncTimeFormatted());
      }
    } catch (e) {
      console.warn('Sync error:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  // Sync helpers with Outbox queuing for offline resilience
  const syncData = async (table: string, data: any) => {
    // Save to local cache first
    saveLocalCachedData({ [table === 'waterSources' ? 'waterSources' : table === 'labAnalyses' ? 'labAnalyses' : table]: data });

    if (isOnline) {
      try {
        await fetch(`${API_URL}/sync/${table}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
      } catch (e) {
        console.warn(`Direct sync failed for ${table}, saving to offline outbox queue:`, e);
        enqueueOfflineAction(table, 'update', 'batch_' + Date.now(), data);
        setPendingSyncCount(getOfflineQueue().length);
      }
    } else {
      enqueueOfflineAction(table, 'update', 'batch_' + Date.now(), data);
      setPendingSyncCount(getOfflineQueue().length);
    }
  };

  const buildAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest'
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  };

  const handleSaveOwnerToDb = async (
    ownerData: Partial<Owner>,
    editingOwnerId?: string
  ): Promise<{ success: boolean; owner?: Owner; error?: string }> => {
    const cleanPayload = {
      name: String(ownerData.name || '').trim(),
      nationalId: String(ownerData.nationalId || '').trim(),
      mobile: String(ownerData.mobile || '').trim(),
      phone: ownerData.phone ? String(ownerData.phone).trim() : undefined
    };

    if (isOnline) {
      try {
        const url = editingOwnerId
          ? `${API_URL}/owners/${encodeURIComponent(editingOwnerId)}`
          : `${API_URL}/owners`;
        const res = await fetch(url, {
          method: editingOwnerId ? 'PUT' : 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(),
          body: JSON.stringify(cleanPayload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            success: false,
            error: data?.error || 'خطا در ذخیره اطلاعات باغدار در پایگاه‌داده.'
          };
        }

        const savedOwner: Owner = data.owner;
        const syncedUser: User | null = data.user || null;

        setOwners(prev => {
          const next = editingOwnerId
            ? prev.map(o => (o.id === editingOwnerId ? savedOwner : o))
            : [...prev, savedOwner];
          saveLocalCachedData({ owners: next });
          return next;
        });

        if (syncedUser) {
          setUsers(prev => {
            const exists = prev.some(u => u.id === syncedUser.id);
            const next = exists
              ? prev.map(u => (u.id === syncedUser.id ? { ...u, ...syncedUser } : u))
              : [...prev, syncedUser];
            saveLocalCachedData({ users: next });
            return next;
          });
        }

        return { success: true, owner: savedOwner };
      } catch (err: any) {
        console.warn('Direct /api/owners request failed, falling back to offline outbox:', err);
      }
    }

    // Offline fallback: store locally and queue for server sync when online
    const ownerId = editingOwnerId || 'own_' + Math.random().toString(36).substring(2, 11);
    const offlineOwner: Owner = {
      id: ownerId,
      name: cleanPayload.name,
      nationalId: cleanPayload.nationalId,
      mobile: cleanPayload.mobile,
      phone: cleanPayload.phone,
      userId: ownerData.userId || `owner_user_${ownerId}`
    };

    const offlineUser: User = {
      id: offlineOwner.userId!,
      username: cleanPayload.mobile,
      password: cleanPayload.nationalId || '123',
      name: cleanPayload.name,
      role: 'farmer',
      ownerId,
      isFirstLogin: true,
      subscriptionStatus: 'trial',
      subscriptionPlan: 'trial',
      subscriptionStartsAt: new Date().toISOString(),
      subscriptionEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()
    };

    setOwners(prev => {
      const next = editingOwnerId
        ? prev.map(o => (o.id === editingOwnerId ? offlineOwner : o))
        : [...prev, offlineOwner];
      saveLocalCachedData({ owners: next });
      return next;
    });

    setUsers(prev => {
      const exists = prev.some(u => u.id === offlineUser.id || u.ownerId === ownerId);
      const next = exists
        ? prev.map(u =>
            u.id === offlineUser.id || u.ownerId === ownerId
              ? { ...u, name: offlineOwner.name, username: offlineOwner.mobile }
              : u
          )
        : [...prev, offlineUser];
      saveLocalCachedData({ users: next });
      return next;
    });

    enqueueOfflineAction('owners', editingOwnerId ? 'update' : 'insert', ownerId, offlineOwner);
    setPendingSyncCount(getOfflineQueue().length);
    return { success: true, owner: offlineOwner };
  };

  const handleDeleteOwnerFromDb = async (ownerId: string): Promise<{ success: boolean; error?: string }> => {
    if (isOnline) {
      try {
        const res = await fetch(`${API_URL}/owners/${encodeURIComponent(ownerId)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: buildAuthHeaders()
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return { success: false, error: data?.error || 'خطا در حذف باغدار از پایگاه‌داده.' };
        }
        setOwners(prev => {
          const next = prev.filter(o => o.id !== ownerId);
          saveLocalCachedData({ owners: next });
          return next;
        });
        setUsers(prev => {
          const next = prev.filter(u => !(u.role === 'farmer' && (u.ownerId === ownerId || u.farmerId === ownerId)));
          saveLocalCachedData({ users: next });
          return next;
        });
        return { success: true };
      } catch (err: any) {
        console.warn('Direct DELETE /api/owners failed, falling back to offline outbox:', err);
      }
    }

    setOwners(prev => {
      const next = prev.filter(o => o.id !== ownerId);
      saveLocalCachedData({ owners: next });
      return next;
    });
    setUsers(prev => {
      const next = prev.filter(u => !(u.role === 'farmer' && (u.ownerId === ownerId || u.farmerId === ownerId)));
      saveLocalCachedData({ users: next });
      return next;
    });
    enqueueOfflineAction('owners', 'delete', ownerId, { id: ownerId });
    setPendingSyncCount(getOfflineQueue().length);
    return { success: true };
  };

  const handleUpdateOwners = (newOwners: Owner[] | ((prev: Owner[]) => Owner[])) => {
    setOwners(prev => {
      const updated = typeof newOwners === 'function' ? newOwners(prev) : newOwners;
      syncData('owners', updated);
      return updated;
    });
  };

  const handleUpdateLands = (newLands: Land[] | ((prev: Land[]) => Land[])) => {
    setLands(prev => {
      const updated = typeof newLands === 'function' ? newLands(prev) : newLands;
      syncData('lands', updated);
      return updated;
    });
  };

  const handleUpdateWaterSources = (newWater: WaterSource[] | ((prev: WaterSource[]) => WaterSource[])) => {
    setWaterSources(prev => {
      const updated = typeof newWater === 'function' ? newWater(prev) : newWater;
      syncData('waterSources', updated);
      return updated;
    });
  };

  const handleUpdateVisits = (newVisits: Visit[] | ((prev: Visit[]) => Visit[])) => {
    setVisits(prev => {
      const updated = typeof newVisits === 'function' ? newVisits(prev) : newVisits;
      syncData('visits', updated);
      return updated;
    });
  };

  const handleUpdateLabAnalyses = (newAnalyses: LabAnalysis[] | ((prev: LabAnalysis[]) => LabAnalysis[])) => {
    setLabAnalyses(prev => {
      const updated = typeof newAnalyses === 'function' ? newAnalyses(prev) : newAnalyses;
      syncData('labAnalyses', updated);
      return updated;
    });
  };

  const handleUpdateTasks = (newTasks: Task[] | ((prev: Task[]) => Task[])) => {
    setTasks(prev => {
      const updated = typeof newTasks === 'function' ? newTasks(prev) : newTasks;
      syncData('tasks', updated);
      return updated;
    });
  };

  const handleUpdateMessages = (newMessages: Message[] | ((prev: Message[]) => Message[])) => {
    setMessages(prev => {
      const updated = typeof newMessages === 'function' ? newMessages(prev) : newMessages;
      syncData('messages', updated);
      return updated;
    });
  };

  const handleUpdateUsers = (newUsers: User[] | ((prev: User[]) => User[])) => {
    setUsers(prev => {
      const updated = typeof newUsers === 'function' ? newUsers(prev) : newUsers;
      syncData('users', updated);
      return updated;
    });
  };

  const handleUpdateLookups = (newLookups: LookupItem[] | ((prev: LookupItem[]) => LookupItem[])) => {
    setLookups(prev => {
      const updated = typeof newLookups === 'function' ? newLookups(prev) : newLookups;
      syncData('lookups', updated);
      return updated;
    });
  };

  const handleSaveLabAnalysisToDb = async (
    analysisData: Partial<LabAnalysis>,
    editingId?: string
  ): Promise<{ success: boolean; analysis?: LabAnalysis; error?: string }> => {
    if (isOnline) {
      try {
        const url = editingId
          ? `${API_URL}/lab-analyses/${encodeURIComponent(editingId)}`
          : `${API_URL}/lab-analyses`;
        const res = await fetch(url, {
          method: editingId ? 'PUT' : 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(),
          body: JSON.stringify(analysisData)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            success: false,
            error: data?.error || 'خطا در ذخیره برگه آنالیز در پایگاه‌داده.'
          };
        }
        const saved: LabAnalysis = data.analysis || {
          ...(analysisData as LabAnalysis),
          id: editingId || 'lab_' + Math.random().toString(36).substring(2, 11)
        };
        setLabAnalyses(prev => {
          const next = editingId
            ? prev.map(a => (a.id === editingId ? saved : a))
            : [saved, ...prev];
          saveLocalCachedData({ labAnalyses: next });
          return next;
        });
        return { success: true, analysis: saved };
      } catch (err) {
        console.warn('Direct /api/lab-analyses request failed, falling back to offline queue:', err);
      }
    }

    const fallbackId = editingId || 'lab_' + Math.random().toString(36).substring(2, 11);
    const offlineRecord: LabAnalysis = {
      ...(analysisData as LabAnalysis),
      id: fallbackId
    };
    setLabAnalyses(prev => {
      const next = editingId
        ? prev.map(a => (a.id === editingId ? offlineRecord : a))
        : [offlineRecord, ...prev];
      saveLocalCachedData({ labAnalyses: next });
      return next;
    });
    enqueueOfflineAction('lab_analyses', editingId ? 'update' : 'insert', fallbackId, offlineRecord);
    setPendingSyncCount(getOfflineQueue().length);
    return { success: true, analysis: offlineRecord };
  };

  const handleDeleteLabAnalysisFromDb = async (
    analysisId: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (isOnline) {
      try {
        const res = await fetch(`${API_URL}/lab-analyses/${encodeURIComponent(analysisId)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: buildAuthHeaders()
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return { success: false, error: data?.error || 'خطا در حذف برگه آنالیز از پایگاه‌داده.' };
        }
        setLabAnalyses(prev => {
          const next = prev.filter(a => a.id !== analysisId);
          saveLocalCachedData({ labAnalyses: next });
          return next;
        });
        return { success: true };
      } catch (err) {
        console.warn('Direct DELETE /api/lab-analyses failed, falling back to offline queue:', err);
      }
    }

    setLabAnalyses(prev => {
      const next = prev.filter(a => a.id !== analysisId);
      saveLocalCachedData({ labAnalyses: next });
      return next;
    });
    enqueueOfflineAction('lab_analyses', 'delete', analysisId, { id: analysisId });
    setPendingSyncCount(getOfflineQueue().length);
    return { success: true };
  };

  const handleSaveLookupToDb = async (
    itemData: Partial<LookupItem>,
    editingId?: string
  ): Promise<{ success: boolean; lookup?: LookupItem; error?: string }> => {
    if (isOnline) {
      try {
        const url = editingId
          ? `${API_URL}/lookups/${encodeURIComponent(editingId)}`
          : `${API_URL}/lookups`;
        const res = await fetch(url, {
          method: editingId ? 'PUT' : 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(),
          body: JSON.stringify(itemData)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            success: false,
            error: data?.error || 'خطا در ذخیره آیتم جدول پایه در پایگاه‌داده.'
          };
        }
        const saved: LookupItem = data.lookup || {
          ...(itemData as LookupItem),
          id: editingId || 'lkp_' + Math.random().toString(36).substring(2, 11)
        };
        setLookups(prev => {
          const next = editingId
            ? prev.map(l => (l.id === editingId ? saved : l))
            : [...prev, saved];
          saveLocalCachedData({ lookups: next });
          return next;
        });
        return { success: true, lookup: saved };
      } catch (err) {
        console.warn('Direct /api/lookups request failed, falling back to offline queue:', err);
      }
    }

    const fallbackId = editingId || 'lkp_' + Math.random().toString(36).substring(2, 11);
    const offlineItem: LookupItem = {
      ...(itemData as LookupItem),
      id: fallbackId
    };
    setLookups(prev => {
      const next = editingId
        ? prev.map(l => (l.id === editingId ? offlineItem : l))
        : [...prev, offlineItem];
      saveLocalCachedData({ lookups: next });
      return next;
    });
    enqueueOfflineAction('lookups', editingId ? 'update' : 'insert', fallbackId, offlineItem);
    setPendingSyncCount(getOfflineQueue().length);
    return { success: true, lookup: offlineItem };
  };

  const handleDeleteLookupFromDb = async (
    lookupId: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (isOnline) {
      try {
        const res = await fetch(`${API_URL}/lookups/${encodeURIComponent(lookupId)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: buildAuthHeaders()
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return { success: false, error: data?.error || 'خطا در حذف آیتم جدول پایه از پایگاه‌داده.' };
        }
        setLookups(prev => {
          const next = prev.filter(l => l.id !== lookupId);
          saveLocalCachedData({ lookups: next });
          return next;
        });
        return { success: true };
      } catch (err) {
        console.warn('Direct DELETE /api/lookups failed, falling back to offline queue:', err);
      }
    }

    setLookups(prev => {
      const next = prev.filter(l => l.id !== lookupId);
      saveLocalCachedData({ lookups: next });
      return next;
    });
    enqueueOfflineAction('lookups', 'delete', lookupId, { id: lookupId });
    setPendingSyncCount(getOfflineQueue().length);
    return { success: true };
  };

  const handleResetLookupsInDb = async (): Promise<{ success: boolean; error?: string }> => {
    if (isOnline) {
      try {
        const res = await fetch(`${API_URL}/lookups/reset`, {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders()
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            success: false,
            error: data?.error || 'خطا در بازنشانی جداول پایه در پایگاه‌داده.'
          };
        }
        const refreshed = mergeDefaultLabLookups(data.lookups || defaultLookupItems);
        setLookups(refreshed);
        saveLocalCachedData({ lookups: refreshed });
        return { success: true };
      } catch (err) {
        console.warn('Direct POST /api/lookups/reset failed, falling back to sync:', err);
      }
    }

    handleUpdateLookups(defaultLookupItems);
    return { success: true };
  };

  const handleLogin = (u: User, token?: string) => {
    setAuthToken(token || null);
    setCurrentUser(u);
    setIsAuthenticated(true);
    localStorage.setItem('pistachio_user', JSON.stringify(u));
    if (u.isFirstLogin) {
      setShowPasswordChangeModal(true);
    }
    if (isOnline) {
      triggerFullSync();
    }
  };

  const handleLogout = () => {
    fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    }).catch(() => {});
    localStorage.removeItem('pistachio_user');
    setAuthToken(null);
    setIsAuthenticated(false);
    setCurrentUser(null);
    setActiveTab('home');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 4) {
      return;
    }

    if (currentUser) {
      let updatedUser: User = { ...currentUser, isFirstLogin: false };
      if (isOnline) {
        try {
          const res = await fetch(`${API_URL}/auth/change-password`, {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(),
            body: JSON.stringify({ newPassword })
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.user) {
              updatedUser = { ...updatedUser, ...data.user };
            }
          }
        } catch (err) {
          console.warn('Password change request fallback:', err);
        }
      }
      setCurrentUser(updatedUser);
      setUsers(prev => {
        const next = prev.map(u => (u.id === currentUser.id ? { ...u, ...updatedUser } : u));
        saveLocalCachedData({ users: next });
        return next;
      });
      localStorage.setItem('pistachio_user', JSON.stringify(updatedUser));
    }
    setShowPasswordChangeModal(false);
    setNewPassword('');
  };

  if (!isAuthenticated) {
    return (
      <Login 
        onLogin={handleLogin} 
        systemUsers={users} 
        onImport={(data) => {
          if (data.owners) setOwners(data.owners);
          if (data.lands) setLands(data.lands);
          if (data.visits) setVisits(data.visits);
        }} 
      />
    );
  }

  // Scope data for Farmer role so farmers only see their own lands, visits, analyses, tasks & water sources
  const isFarmer = currentUser?.role === 'farmer';
  const farmerOwnerId = currentUser?.ownerId || currentUser?.farmerId || owners.find(o => o.userId === currentUser?.id || o.mobile === currentUser?.username)?.id;

  const visibleOwners = isFarmer
    ? owners.filter(o => o.id === farmerOwnerId || o.userId === currentUser?.id || o.mobile === currentUser?.username)
    : owners;

  const visibleLands = isFarmer
    ? lands.filter(l => l.ownerId === farmerOwnerId || l.farmerId === farmerOwnerId)
    : lands;

  const visibleLandIds = new Set(visibleLands.map(l => l.id));
  const visibleWaterSourceIds = new Set(visibleLands.map(l => l.waterSourceId).filter(Boolean));

  const visibleWaterSources = isFarmer
    ? waterSources.filter(w => visibleWaterSourceIds.has(w.id))
    : waterSources;

  const visibleVisits = isFarmer
    ? visits.filter(v => visibleLandIds.has(v.landId))
    : visits;

  const visibleLabAnalyses = isFarmer
    ? labAnalyses.filter(a => visibleLandIds.has(a.landId))
    : labAnalyses;

  const visibleTasks = isFarmer
    ? tasks.filter(t => visibleLandIds.has(t.landId))
    : tasks;

  // Count unconfirmed tasks or alerts for badges
  const pendingTasksCount = isFarmer
    ? visibleTasks.filter(t => !t.farmerDone).length
    : visibleTasks.filter(t => t.farmerDone && !t.isConfirmed).length;
  const criticalVisitsCount = visibleVisits.filter(v => (v as any).psyllidSeverity === 'خیلی شدید' || (v as any).psyllidSeverity === 'شدید' || (v.psyllid && v.psyllid.includes('شدید'))).length;

  const getTabLabel = (tab: ActiveTab) => {
    switch (tab) {
      case 'home': return { title: 'داشبورد جامع و آمار باغات', category: 'پیشخوان و پایش' };
      case 'calendar': return { title: 'تقویم زراعی و وضعیت زنده هواشناسی', category: 'پیشخوان و پایش' };
      case 'owners': return { title: 'مدیریت مالکان / باغات / منابع آب', category: 'عملیات و باغات' };
      case 'arazi': return { title: 'مدیریت مالکان / باغات / منابع آب', category: 'عملیات و باغات' };
      case 'dossier': return { title: 'پرونده جامع و شناسنامه باغی', category: 'عملیات و باغات' };
      case 'visits': return { title: 'بازدید و پایش میدانی باغات', category: 'عملیات و باغات' };
      case 'analyses': return { title: 'آزمایشگاه و آنالیز آب، خاک و برگ', category: 'عملیات و باغات' };
      case 'tasks': return { title: 'برنامه‌های مراقبت و دستورالعمل‌های تلفیقی (IPM)', category: 'عملیات و باغات' };
      case 'map': return { title: 'نقشه هوایی و جغرافیایی باغات', category: 'ابزارها و ارتباطات' };
      case 'chat': return { title: 'سامانه ارتباط و پیام با باغدار', category: 'ابزارها و ارتباطات' };
      case 'lookups': return { title: 'جداول پایه، ارقام و واژگان', category: 'مدیریت سامانه' };
      case 'users': return { title: 'مدیریت کاربران و سطوح دسترسی', category: 'مدیریت سامانه' };
      default: return { title: 'سامانه مدیریت باغات پسته', category: 'سامانه' };
    }
  };

  const currentTabInfo = getTabLabel(activeTab);
  const canSelectDefaultOwner = Boolean(
    currentUser && ['admin', 'expert', 'operator'].includes(currentUser.role)
  );
  const activeDefaultOwner = canSelectDefaultOwner
    ? visibleOwners.find(o => o.id === defaultOwnerId) || null
    : null;
  const activeDefaultOwnerId = activeDefaultOwner ? activeDefaultOwner.id : '';
  const activeDefaultOwnerLandsCount = activeDefaultOwner
    ? visibleLands.filter(l => l.ownerId === activeDefaultOwner.id || l.farmerId === activeDefaultOwner.id).length
    : 0;
  const activeDossierLand = dossierLandId ? visibleLands.find(l => l.id === dossierLandId) || null : null;
  const activeDossierOwner = activeDossierLand
    ? visibleOwners.find(o => o.id === activeDossierLand.ownerId || o.id === activeDossierLand.farmerId)
    : undefined;
  const activeDossierWater = activeDossierLand
    ? visibleWaterSources.find(w => w.id === activeDossierLand.waterSourceId)
    : undefined;

  return (
    <>
    <div id="app-shell-root" className="min-h-screen bg-[#f4f7f5] text-gray-800 font-sans flex antialiased selection:bg-emerald-200 pb-20 sm:pb-0">
      
      {/* 1. Modern Responsive Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        araziSubTab={araziSubTab}
        setAraziSubTab={setAraziSubTab}
        currentUser={currentUser}
        landsCount={visibleLands.length}
        ownersCount={visibleOwners.length}
        lookupsCount={lookups.length}
        pendingTasksCount={pendingTasksCount}
        criticalVisitsCount={criticalVisitsCount}
        isOpenMobile={isSidebarOpenMobile}
        setIsOpenMobile={setIsSidebarOpenMobile}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        onLogout={handleLogout}
        onOpenPasswordModal={() => setShowPasswordChangeModal(true)}
        onOpenCpanelModal={isFarmer ? undefined : () => setShowCpanelModal(true)}
        onOpenStoreHubModal={isFarmer ? undefined : () => setShowStoreHubModal(true)}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        onTriggerSync={triggerFullSync}
        isSyncing={isSyncing}
      />

      {/* 2. Main Application Wrapper (Pushed for Sidebar) */}
      <div
        id="app-main-wrapper"
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          isSidebarCollapsed ? 'lg:mr-20' : 'lg:mr-64'
        }`}
      >
        
        {/* Sticky Topbar */}
        <header className="bg-white border-b border-gray-200/80 sticky top-0 z-30 shadow-sm">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            
            {/* Right Side: Hamburger & Breadcrumb Title */}
            <div className="flex items-center gap-3">
              {/* Mobile Hamburger Menu Toggle */}
              <button
                onClick={() => setIsSidebarOpenMobile(true)}
                className="p-2 rounded-2xl bg-gray-100 text-gray-700 hover:bg-emerald-50 hover:text-emerald-800 transition lg:hidden"
                title="باز کردن منو"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Breadcrumbs & Active Title */}
              <div>
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400 font-bold">
                  <span>سامانه باغات پسته</span>
                  <span>/</span>
                  <span className="text-emerald-700 font-black">{currentTabInfo.category}</span>
                </div>
                <h1 className="text-base sm:text-lg font-black text-gray-800 tracking-tight leading-tight">
                  {currentTabInfo.title}
                </h1>
              </div>
            </div>

            {/* Left Side: Sync, Date, Quick Action, and User Info */}
            <div className="flex items-center gap-2 sm:gap-3">
              
              {/* Sync Status Badge (Desktop & Tablet) */}
              <button
                onClick={triggerFullSync}
                disabled={isSyncing}
                title={`وضعیت: ${isOnline ? 'متصل به سرور و دیتابیس' : 'آفلاین (ذخیره روی حافظه محلی)'} | کلیک برای همگام‌سازی`}
                className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-bold border transition ${
                  !isOnline 
                    ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                    : pendingSyncCount > 0
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                    : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                }`}
              >
                {!isOnline ? (
                  <WifiOff className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                ) : (
                  <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span className="text-[11px]">
                  {!isOnline 
                    ? `آفلاین (${pendingSyncCount} در صف)` 
                    : isSyncing 
                    ? 'در حال سینک...' 
                    : pendingSyncCount > 0 
                    ? `${pendingSyncCount} تغییر منتظر ارسال` 
                    : 'دیتابیس آنلاین'}
                </span>
                <RefreshCw className={`w-3 h-3 text-gray-400 ${isSyncing ? 'animate-spin' : ''}`} />
              </button>

              {/* cPanel Database & Mobile API Modal Trigger (Hidden for Farmer) */}
              {!isFarmer && (
                <>
                  <button
                    onClick={() => setShowCpanelModal(true)}
                    className="hidden lg:flex items-center gap-1.5 bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 px-3 py-1.5 rounded-2xl text-xs font-black transition shadow-2xs"
                    title="مشاهده اسکریپت MySQL هاست cPanel و وب‌سرویس اپ موبایل"
                  >
                    <Database className="w-3.5 h-3.5 text-teal-700" />
                    <span>دیتابیس cPanel و API</span>
                  </button>

                  <button
                    onClick={() => setShowStoreHubModal(true)}
                    className="hidden lg:flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 px-3 py-1.5 rounded-2xl text-xs font-black transition shadow-2xs"
                    title="مرکز وب‌سرویس و اتصال به سامانه فروش نهاده‌ها"
                  >
                    <Globe className="w-3.5 h-3.5 text-emerald-700" />
                    <span>اتصال به فروشگاه نهاده‌ها</span>
                  </button>
                </>
              )}


              {/* Date & Weather Indicator */}
              <div className="hidden xl:flex items-center gap-2 bg-emerald-50 text-emerald-900 border border-emerald-200/80 px-3.5 py-1.5 rounded-2xl text-xs font-bold">
                <span>📅 {getTodayJalali().weekdayName}، {toPersianNumbers(getTodayJalali().day)} {getTodayJalali().monthName} {toPersianNumbers(getTodayJalali().year)}</span>
              </div>

              {/* Quick Actions */}
              <div className="flex items-center gap-2">
                {!isFarmer && (
                  <button
                    onClick={() => setActiveTab('visits')}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 rounded-xl text-xs font-black shadow-sm transition flex items-center gap-1.5"
                    title="ثبت پایش و بازدید جدید"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    <span className="hidden sm:inline">ثبت بازدید</span>
                  </button>
                )}

                <button
                  onClick={() => setShowPasswordChangeModal(true)}
                  className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-xl transition"
                  title="تغییر رمز عبور"
                >
                  <Lock className="w-4 h-4" />
                </button>

                <button
                  onClick={handleLogout}
                  className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-xl transition lg:hidden"
                  title="خروج از حساب"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>

          </div>
        </header>

        {/* Active Default Farmer Context Bar for Admin / Expert / Operator */}
        {canSelectDefaultOwner && (
          <div
            className={`border-b transition-colors print:hidden lg:sticky lg:top-16 lg:z-20 ${
              activeDefaultOwner
                ? 'bg-emerald-50/95 border-emerald-200/90 backdrop-blur-sm'
                : 'bg-white/95 border-gray-200/80 backdrop-blur-sm'
            }`}
          >
            <div className="px-4 sm:px-6 lg:px-8 py-2.5 max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`p-1.5 rounded-xl shrink-0 ${
                    activeDefaultOwner
                      ? 'bg-emerald-700 text-white'
                      : 'bg-gray-100 text-gray-500'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-bold text-gray-500 whitespace-nowrap">
                    باغدار پیش‌فرض فرم‌ها:
                  </span>
                  {activeDefaultOwner ? (
                    <>
                      <span className="font-black text-emerald-950 truncate">
                        {activeDefaultOwner.name}
                      </span>
                      <span className="text-emerald-700/70 font-bold" aria-hidden="true">·</span>
                      <span className="text-emerald-800 font-bold tabular-nums whitespace-nowrap">
                        {toPersianNumbers(activeDefaultOwnerLandsCount)} باغ
                      </span>
                      {activeDefaultOwner.mobile && (
                        <>
                          <span className="text-emerald-700/70 font-bold hidden sm:inline" aria-hidden="true">·</span>
                          <span className="text-emerald-800/90 font-mono text-[11px] hidden sm:inline tabular-nums">
                            {toPersianNumbers(activeDefaultOwner.mobile)}
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    <span className="font-bold text-gray-600">
                      انتخاب نشده (انتخاب دستی مالک در هر فرم)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                <select
                  aria-label="انتخاب باغدار پیش‌فرض"
                  value={activeDefaultOwnerId}
                  onChange={e => setDefaultOwnerId(e.target.value)}
                  className={`flex-1 sm:w-64 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border outline-none transition focus:ring-2 focus:ring-emerald-500/40 ${
                    activeDefaultOwner
                      ? 'bg-white border-emerald-300 text-emerald-950'
                      : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-white'
                  }`}
                >
                  <option value="">-- بدون باغدار پیش‌فرض (همه باغداران) --</option>
                  {visibleOwners.map(owner => {
                    const count = visibleLands.filter(
                      l => l.ownerId === owner.id || l.farmerId === owner.id
                    ).length;
                    return (
                      <option key={owner.id} value={owner.id}>
                        {owner.name} ({toPersianNumbers(count)} باغ)
                      </option>
                    );
                  })}
                </select>

                {activeDefaultOwner && (
                  <button
                    type="button"
                    onClick={() => setDefaultOwnerId('')}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-gray-600 hover:text-rose-700 border border-emerald-200 hover:border-rose-200 text-xs font-black transition flex items-center gap-1 whitespace-nowrap shrink-0"
                    title="پاک کردن باغدار پیش‌فرض"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">پاک کردن</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main id="app-main-content" className="px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full max-w-7xl mx-auto space-y-6">
          
          {/* Tab Content Router */}
          <div className="min-h-[500px]">
          {activeTab === 'home' && (
            <DashboardTab
              owners={visibleOwners}
              lands={visibleLands}
              waterSources={visibleWaterSources}
              visits={visibleVisits}
              labAnalyses={visibleLabAnalyses}
              tasks={visibleTasks}
              user={currentUser}
              thresholds={weatherThresholds}
              onNavigate={(tab) => {
                if (tab === 'owners') {
                  setActiveTab('owners');
                  setAraziSubTab(isFarmer ? 'lands' : 'owners');
                } else {
                  setActiveTab(tab as ActiveTab);
                }
              }}
            />
          )}

          {activeTab === 'calendar' && (
            <div className="space-y-6">
              <JalaliWeatherCalendar
                lands={visibleLands}
                visits={visibleVisits}
                tasks={visibleTasks}
                thresholds={weatherThresholds}
                onSaveThresholds={handleSaveWeatherThresholds}
                canEditThresholds={!isFarmer}
                authToken={authToken}
              />
            </div>
          )}

          {(activeTab === 'arazi' || activeTab === 'owners') && (
            <AraziTab
              owners={visibleOwners}
              setOwners={handleUpdateOwners}
              onSaveOwner={handleSaveOwnerToDb}
              onDeleteOwner={handleDeleteOwnerFromDb}
              lands={visibleLands}
              setLands={handleUpdateLands}
              waterSources={visibleWaterSources}
              setWaterSources={handleUpdateWaterSources}
              user={currentUser}
              lookups={lookups}
              activeSubTab={araziSubTab}
              onSubTabChange={(tab) => {
                setAraziSubTab(tab);
                setActiveTab('arazi');
              }}
              onOpenDossier={(land) => setDossierLandId(land.id)}
              externalEditLand={landToEditFromDossier}
              onClearExternalEditLand={() => setLandToEditFromDossier(null)}
              defaultOwnerId={activeDefaultOwnerId}
              onSelectDefaultOwner={canSelectDefaultOwner ? setDefaultOwnerId : undefined}
            />
          )}

          {activeTab === 'dossier' && (
            <DossierTab
              owners={visibleOwners}
              lands={visibleLands}
              waterSources={visibleWaterSources}
              visits={visibleVisits}
              tasks={visibleTasks}
              labAnalyses={visibleLabAnalyses}
              user={currentUser}
              defaultOwnerId={activeDefaultOwnerId}
              onEditLand={isFarmer ? undefined : (land) => {
                setActiveTab('arazi');
                setAraziSubTab('lands');
                setLandToEditFromDossier(land);
              }}
              onNavigateToArazi={isFarmer ? undefined : () => {
                setActiveTab('arazi');
                setAraziSubTab('lands');
              }}
            />
          )}

          {activeTab === 'visits' && (
            <VisitsTab
              visits={visibleVisits}
              setVisits={handleUpdateVisits}
              tasks={visibleTasks}
              setTasks={handleUpdateTasks}
              lands={visibleLands}
              owners={visibleOwners}
              user={currentUser}
              lookups={lookups}
              defaultOwnerId={activeDefaultOwnerId}
              onNavigateToTasks={() => setActiveTab('tasks')}
            />
          )}

          {activeTab === 'analyses' && (
            <AnalysesTab
              labAnalyses={visibleLabAnalyses}
              setLabAnalyses={handleUpdateLabAnalyses}
              lands={visibleLands}
              owners={visibleOwners}
              waterSources={visibleWaterSources}
              user={currentUser}
              lookups={lookups}
              authToken={authToken}
              defaultOwnerId={activeDefaultOwnerId}
              onSaveAnalysis={handleSaveLabAnalysisToDb}
              onDeleteAnalysis={handleDeleteLabAnalysisFromDb}
            />
          )}

          {activeTab === 'tasks' && (
            <TasksTab
              tasks={visibleTasks}
              setTasks={handleUpdateTasks}
              visits={visibleVisits}
              setVisits={handleUpdateVisits}
              lands={visibleLands}
              owners={visibleOwners}
              user={currentUser}
              defaultOwnerId={activeDefaultOwnerId}
              thresholds={weatherThresholds}
              onNavigateToVisits={() => setActiveTab('visits')}
            />
          )}

          {activeTab === 'map' && (
            <MapReport
              lands={visibleLands}
              owners={visibleOwners}
              waterSources={visibleWaterSources}
              labAnalyses={visibleLabAnalyses}
              defaultOwnerId={activeDefaultOwnerId}
            />
          )}

          {activeTab === 'chat' && (
            <ChatTab
              messages={messages}
              setMessages={handleUpdateMessages}
              owners={visibleOwners}
              user={currentUser}
              defaultOwnerId={activeDefaultOwnerId}
            />
          )}

          {activeTab === 'lookups' && !isFarmer && (
            <LookupsTab
              lookups={lookups}
              setLookups={handleUpdateLookups}
              user={currentUser}
              onSaveLookup={handleSaveLookupToDb}
              onDeleteLookup={handleDeleteLookupFromDb}
              onResetLookups={handleResetLookupsInDb}
            />
          )}

          {activeTab === 'users' && !isFarmer && (
            <UsersTab
              users={users}
              setUsers={handleUpdateUsers}
              currentUser={currentUser}
              authToken={authToken}
              onUserUpdated={(updatedUser) => {
                if (currentUser && updatedUser.id === currentUser.id) {
                  setCurrentUser(updatedUser);
                  localStorage.setItem('pistachio_user', JSON.stringify(updatedUser));
                }
              }}
            />
          )}
        </div>
      </main>

      {/* 4. Footer */}
      <footer className="bg-white border-t border-gray-200 mt-12 py-6 text-center text-xs text-gray-500 font-bold">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="flex items-center gap-2">
            <Trees className="w-5 h-5 text-emerald-700" />
            <span className="text-gray-800 font-black">سامانه یکپارچه مدیریت باغات پسته و باغبانی هوشمند</span>
          </div>
          <div className="text-gray-400 text-[11px]">
            طراحی شده با زیرساخت استاندارد باغبانی، وب‌سرویس موبایل و نقشه‌های بومی OpenStreetMap
          </div>
        </div>
      </footer>
      </div>

      {/* Mobile Touch Bottom Navigation */}
      <MobileNavigation
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        onTriggerSync={triggerFullSync}
        isSyncing={isSyncing}
        onOpenCpanelModal={() => setShowCpanelModal(true)}
      />

      {/* cPanel MySQL & Mobile API Management Modal */}
      <CpanelDbModal
        isOpen={showCpanelModal}
        onClose={() => setShowCpanelModal(false)}
        isOnline={isOnline}
        onTriggerSync={triggerFullSync}
        isSyncing={isSyncing}
      />

      {/* Password Change Modal */}
      {showPasswordChangeModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 md:p-8">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100 mb-4">
              <h3 className="text-base font-black text-gray-800 flex items-center gap-2">
                <Lock className="w-5 h-5 text-emerald-700" />
                تغییر رمز عبور حساب کاربری
              </h3>
              <button onClick={() => setShowPasswordChangeModal(false)} className="p-2 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <p className="text-xs text-gray-500 font-bold">
                جهت حفظ امنیت حساب خود در سامانه باغات پسته، رمز عبور جدید را وارد کنید:
              </p>

              <div>
                <label className="text-xs font-black text-gray-700 mb-1 block">رمز عبور جدید *</label>
                <input
                  required
                  type="password"
                  placeholder="حداقل ۴ کاراکتر"
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-black py-2.5 rounded-xl shadow transition text-xs"
                >
                  ذخیره گذرواژه جدید
                </button>
                <button
                  type="button"
                  onClick={() => setShowPasswordChangeModal(false)}
                  className="px-4 bg-gray-100 text-gray-600 font-bold py-2.5 rounded-xl text-xs"
                >
                  انصراف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showStoreHubModal && (
        <StoreIntegrationHubModal
          isOpen={showStoreHubModal}
          onClose={() => setShowStoreHubModal(false)}
          onRefreshData={triggerFullSync}
        />
      )}

    </div>

    {/* شناسنامه و پرونده جامع قابل چاپ باغ (مستقل از پوسته اصلی برای چاپ تمیز A4) */}
    {activeDossierLand && (
      <LandDossierModal
        land={activeDossierLand}
        owner={activeDossierOwner}
        waterSource={activeDossierWater}
        visits={visibleVisits}
        tasks={visibleTasks}
        labAnalyses={visibleLabAnalyses}
        user={currentUser}
        onClose={() => setDossierLandId(null)}
        onEditLand={isFarmer ? undefined : (land) => {
          setDossierLandId(null);
          setActiveTab('arazi');
          setAraziSubTab('lands');
          setLandToEditFromDossier(land);
        }}
      />
    )}
    </>
  );
};


export default App;
