import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  api,
  getOfflineDraftQueue,
  getStoredSession,
  saveOfflineDraftQueue,
  type EnrichedRental,
  type EnrichedRenter,
  type EnrichedVehicle,
  type StoredSession,
} from './api/client';
import type { ConditionDraft } from './domain/types';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AppShell, type NavTab } from './components/AppShell';
import { LoginView } from './pages/LoginView';
import { DashboardView } from './pages/DashboardView';
import { FleetView } from './pages/FleetView';
import { RentersView } from './pages/RentersView';
import { RentalsView } from './pages/RentalsView';
import { ReportsView } from './pages/ReportsView';
import { SettingsView } from './pages/SettingsView';

export default function App() {
  const isOnline = useOnlineStatus();
  const [session, setSession] = useState<StoredSession | null>(() => getStoredSession());
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [globalQuery, setGlobalQuery] = useState('');

  // Data collections
  const [vehicles, setVehicles] = useState<EnrichedVehicle[]>([]);
  const [renters, setRenters] = useState<EnrichedRenter[]>([]);
  const [rentals, setRentals] = useState<EnrichedRental[]>([]);
  const [syncedDrafts, setSyncedDrafts] = useState<ConditionDraft[]>([]);
  const [offlineDrafts, setOfflineDrafts] = useState<ConditionDraft[]>(() =>
    getOfflineDraftQueue(),
  );
  const [loadingInitial, setLoadingInitial] = useState(false);

  // Cross-tab navigation intents
  const [rentalInitialMode, setRentalInitialMode] = useState<'list' | 'new'>('list');
  const [preselectVehicleId, setPreselectVehicleId] = useState<string | null>(null);
  const [preselectRenterId, setPreselectRenterId] = useState<string | null>(null);
  const [verifyRenterId, setVerifyRenterId] = useState<string | null>(null);
  const [prefillNik, setPrefillNik] = useState<string | null>(null);
  const [returnModalRental, setReturnModalRental] = useState<EnrichedRental | null>(null);

  // PWA Service Worker update prompt
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateSWFn, setUpdateSWFn] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const updateSW = registerSW({
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        // App shell cached cleanly
      },
    });
    setUpdateSWFn(() => () => updateSW(true));
  }, []);

  // Support ?autostart=1 for automated testing or instant cashier demo entry
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !session) {
      void api.login('kasir', 'kasir123').then(setSession).catch(() => {});
    }
  }, [session]);

  const loadAllData = useCallback(async () => {
    if (!session) return;
    try {
      const [vRes, rRes, rnRes, dRes] = await Promise.all([
        api.getVehicles(),
        api.getRenters(),
        api.getRentals(),
        api.getConditionDrafts(),
      ]);
      setVehicles(vRes.items);
      setRenters(rRes.items);
      setRentals(rnRes.items);
      setSyncedDrafts(dRes.items);
    } catch {
      // Errors handled individually or via cached responses when offline
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    setLoadingInitial(true);
    void loadAllData().finally(() => setLoadingInitial(false));
  }, [session, loadAllData]);

  // Auto-sync queued condition drafts when online returns
  const syncOfflineDrafts = useCallback(async () => {
    if (!session || !isOnline) return;
    const queue = getOfflineDraftQueue();
    if (queue.length === 0) return;
    const remaining: ConditionDraft[] = [];
    for (const draft of queue) {
      try {
        await api.saveConditionDraft({
          vehicleId: draft.vehicleId,
          notes: draft.notes,
          photoDataUrl: draft.photoDataUrl,
        });
      } catch {
        remaining.push(draft);
      }
    }
    saveOfflineDraftQueue(remaining);
    setOfflineDrafts(remaining);
    await loadAllData();
  }, [session, isOnline, loadAllData]);

  useEffect(() => {
    if (isOnline && offlineDrafts.length > 0 && session) {
      void syncOfflineDrafts();
    }
  }, [isOnline, offlineDrafts.length, session, syncOfflineDrafts]);

  const handleSaveConditionDraft = async (
    vehicleId: string,
    notes: string,
    photoDataUrl: string | null,
  ) => {
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (isOnline) {
      try {
        await api.saveConditionDraft({ vehicleId, notes, photoDataUrl });
        await loadAllData();
        return;
      } catch {
        // Fall through to offline queue on transient failure
      }
    }
    const nextDraft: ConditionDraft = {
      id: crypto.randomUUID(),
      vehicleId,
      plateNumber: vehicle?.plateNumber ?? '-',
      notes,
      photoDataUrl,
      createdAt: new Date().toISOString(),
      synced: false,
    };
    const nextQueue = [nextDraft, ...getOfflineDraftQueue()];
    saveOfflineDraftQueue(nextQueue);
    setOfflineDrafts(nextQueue);
  };

  if (!session) {
    return (
      <LoginView
        onSuccess={(s) => {
          setSession(s);
          setActiveTab('dashboard');
        }}
      />
    );
  }

  return (
    <AppShell
      user={session.user}
      activeTab={activeTab}
      onSelectTab={(tab) => {
        if (tab === 'rentals') setRentalInitialMode('list');
        setActiveTab(tab);
      }}
      onNewRental={() => {
        setRentalInitialMode('new');
        setActiveTab('rentals');
      }}
      onLogout={() => {
        api.logout();
        setSession(null);
      }}
      globalQuery={globalQuery}
      onGlobalQueryChange={setGlobalQuery}
      isOnline={isOnline}
      pendingDraftCount={offlineDrafts.length}
      needRefresh={needRefresh}
      onApplyUpdate={() => void updateSWFn?.()}
    >
      {loadingInitial && vehicles.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-500">
          Memuat data armada dan transaksi DriveNusa...
        </div>
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <DashboardView
              user={session.user}
              vehicles={vehicles}
              rentals={rentals}
              renters={renters}
              isOnline={isOnline}
              offlineDrafts={offlineDrafts}
              syncedDrafts={syncedDrafts}
              onSaveConditionDraft={handleSaveConditionDraft}
              onSyncDrafts={syncOfflineDrafts}
              onNavigate={(tab) => {
                if (tab === 'rentals') setRentalInitialMode('list');
                setActiveTab(tab);
              }}
              onStartRentalForVehicle={(vehicleId) => {
                setPreselectVehicleId(vehicleId);
                setRentalInitialMode('new');
                setActiveTab('rentals');
              }}
              onOpenReturnModal={(rental) => {
                setReturnModalRental(rental);
                setRentalInitialMode('list');
                setActiveTab('rentals');
              }}
            />
          )}

          {activeTab === 'fleet' && (
            <FleetView
              user={session.user}
              vehicles={vehicles}
              globalQuery={globalQuery}
              isOnline={isOnline}
              onRefresh={loadAllData}
              onStartRentalForVehicle={(vehicleId) => {
                setPreselectVehicleId(vehicleId);
                setRentalInitialMode('new');
                setActiveTab('rentals');
              }}
            />
          )}

          {activeTab === 'renters' && (
            <RentersView
              user={session.user}
              renters={renters}
              globalQuery={globalQuery}
              isOnline={isOnline}
              preselectedRenterId={verifyRenterId}
              prefillNik={prefillNik}
              onClearPreselect={() => {
                setVerifyRenterId(null);
                setPrefillNik(null);
              }}
              onRefresh={loadAllData}
              onStartRentalForRenter={(renterId) => {
                setPreselectRenterId(renterId);
                setRentalInitialMode('new');
                setActiveTab('rentals');
              }}
            />
          )}

          {activeTab === 'rentals' && (
            <RentalsView
              user={session.user}
              rentals={rentals}
              vehicles={vehicles}
              renters={renters}
              globalQuery={globalQuery}
              isOnline={isOnline}
              initialMode={rentalInitialMode}
              preselectedVehicleId={preselectVehicleId}
              preselectedRenterId={preselectRenterId}
              returnModalRental={returnModalRental}
              onCloseReturnModal={() => setReturnModalRental(null)}
              onOpenReturnModal={(rental) => setReturnModalRental(rental)}
              onRefresh={loadAllData}
              onJumpToRegisterRenter={(nik) => {
                setPrefillNik(nik ?? '');
                setActiveTab('renters');
              }}
              onJumpToVerifyRenter={(renterId) => {
                setVerifyRenterId(renterId);
                setActiveTab('renters');
              }}
              onClearPreselects={() => {
                setPreselectVehicleId(null);
                setPreselectRenterId(null);
              }}
            />
          )}

          {activeTab === 'reports' && <ReportsView isOnline={isOnline} />}

          {activeTab === 'settings' && <SettingsView isOnline={isOnline} onRefresh={loadAllData} />}
        </>
      )}
    </AppShell>
  );
}
