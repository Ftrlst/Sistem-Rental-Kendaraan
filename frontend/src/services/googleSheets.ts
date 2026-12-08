import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { SHEET_TABS, type SheetTabName, type SheetTables } from '../domain/sheetsMapper';

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const;

const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'consent' });

// Strict in-memory token cache (never written to localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetTitles: string[];
  missingTabs: SheetTabName[];
}

export function initGoogleAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void,
) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      onAuthFailure?.(user);
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan token akses Google Sheets. Pastikan popup diizinkan.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignOut(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export function getSheetsAccessToken(): string | null {
  return cachedAccessToken;
}

export function getCurrentGoogleUser(): User | null {
  return auth.currentUser;
}

async function sheetsFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; status?: string; code?: number };
  };

  if (!res.ok) {
    if (res.status === 401) {
      cachedAccessToken = null;
      throw new Error('Sesi Google Sheets kedaluwarsa. Silakan klik "Sign in with Google" lagi.');
    }
    if (res.status === 403) {
      throw new Error(
        'Akses ke spreadsheet ditolak (403). Pastikan spreadsheet dibuka oleh akun Google ini dengan izin Editor.',
      );
    }
    if (res.status === 404) {
      throw new Error('Spreadsheet tidak ditemukan (404). Periksa kembali link atau ID spreadsheet.');
    }
    throw new Error(data.error?.message || `Google Sheets API gagal (HTTP ${res.status}).`);
  }

  return data as T;
}

export async function inspectSpreadsheet(
  spreadsheetId: string,
  token: string,
): Promise<SpreadsheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}?fields=properties.title,sheets.properties.title`;

  const meta = await sheetsFetch<{
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(url, token);

  const sheetTitles = (meta.sheets ?? [])
    .map((s) => s.properties?.title ?? '')
    .filter(Boolean);

  const missingTabs = SHEET_TABS.filter((tab) => !sheetTitles.includes(tab));

  return {
    spreadsheetId,
    title: meta.properties?.title || 'Spreadsheet Tanpa Judul',
    sheetTitles,
    missingTabs,
  };
}

export async function ensureSheetsTabs(
  spreadsheetId: string,
  missingTabs: SheetTabName[],
  token: string,
): Promise<void> {
  if (missingTabs.length === 0) return;

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}:batchUpdate`;

  await sheetsFetch(url, token, {
    method: 'POST',
    body: JSON.stringify({
      requests: missingTabs.map((title) => ({
        addSheet: {
          properties: { title },
        },
      })),
    }),
  });
}

export async function pushTablesToSpreadsheet(
  spreadsheetId: string,
  tables: SheetTables,
  existingTitles: string[],
  token: string,
): Promise<{ createdTabs: SheetTabName[]; writtenRows: number }> {
  const missingTabs = SHEET_TABS.filter((t) => !existingTitles.includes(t));
  if (missingTabs.length > 0) {
    await ensureSheetsTabs(spreadsheetId, missingTabs, token);
  }

  // Clear existing data in target tabs before writing clean snapshot
  const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values:batchClear`;
  await sheetsFetch(clearUrl, token, {
    method: 'POST',
    body: JSON.stringify({
      ranges: SHEET_TABS.map((t) => `'${t}'!A:Z`),
    }),
  });

  // Write headers and rows via batchUpdate
  const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values:batchUpdate`;
  await sheetsFetch(updateUrl, token, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: SHEET_TABS.map((t) => ({
        range: `'${t}'!A1`,
        majorDimension: 'ROWS',
        values: tables[t],
      })),
    }),
  });

  const writtenRows = SHEET_TABS.reduce((acc, tab) => acc + Math.max(0, tables[tab].length - 1), 0);
  return { createdTabs: missingTabs, writtenRows };
}

export async function pullTablesFromSpreadsheet(
  spreadsheetId: string,
  existingTitles: string[],
  token: string,
): Promise<Partial<Record<SheetTabName, string[][]>>> {
  const presentTabs = SHEET_TABS.filter((t) => existingTitles.includes(t));
  if (presentTabs.length === 0) {
    throw new Error(
      `Spreadsheet belum memiliki tab DriveNusa (${SHEET_TABS.join(', ')}). Kirim data awal ke Spreadsheet terlebih dahulu.`,
    );
  }

  const sp = new URLSearchParams();
  for (const tab of presentTabs) {
    sp.append('ranges', `'${tab}'!A:Z`);
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId,
  )}/values:batchGet?${sp.toString()}`;

  const res = await sheetsFetch<{
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  }>(url, token);

  const out: Partial<Record<SheetTabName, string[][]>> = {};
  (res.valueRanges ?? []).forEach((vr, index) => {
    const tab = presentTabs[index];
    if (tab && vr.values) {
      out[tab] = vr.values;
    }
  });

  return out;
}
