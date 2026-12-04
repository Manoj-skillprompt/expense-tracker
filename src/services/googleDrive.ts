/**
 * Optional Google Drive backup — talks to the Drive REST API directly with fetch.
 *
 * Files go to the hidden "appDataFolder": private to this app, not visible or
 * editable in the user's normal Drive, and only needs the narrow `drive.appdata`
 * scope (no access to any of the user's other files).
 *
 * Needs a development build (Google Sign-In is native; not in Expo Go).
 */
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
/** Daily files kept in Drive; older ones are deleted after each upload. */
export const DRIVE_KEEP = 7;

const IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

export class DriveNotConnectedError extends Error {
  constructor() {
    super('Google Drive is not connected');
  }
}

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
  /** `device` = the install that uploaded it. Missing on files from before devices were tagged. */
  appProperties?: { device?: string };
}

/** Android works with just the SHA-1 registered in Google Cloud; iOS also needs its client ID in the build. */
export function isDriveAvailable(): boolean {
  if (Platform.OS === 'android') return true;
  if (Platform.OS === 'ios') return !!IOS_CLIENT_ID;
  return false;
}

let configured = false;
function ensureConfigured() {
  if (configured) return;
  GoogleSignin.configure({
    scopes: [DRIVE_SCOPE],
    ...(WEB_CLIENT_ID ? { webClientId: WEB_CLIENT_ID } : {}),
    ...(IOS_CLIENT_ID ? { iosClientId: IOS_CLIENT_ID } : {}),
  });
  configured = true;
}

/** Interactive sign-in + Drive permission. Returns the account email, or null if the user cancelled. */
export async function connectDrive(): Promise<string | null> {
  ensureConfigured();
  if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  try {
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') return null;
    if (!res.data.scopes.includes(DRIVE_SCOPE)) {
      const granted = await GoogleSignin.addScopes({ scopes: [DRIVE_SCOPE] });
      if (!granted || granted.type !== 'success' || !granted.data.scopes.includes(DRIVE_SCOPE)) {
        throw new Error('Google Drive permission was not granted');
      }
    }
    return res.data.user.email;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return null;
    throw e;
  }
}

/** Revoke this app's Drive access and sign out. Backups already in Drive stay there. */
export async function disconnectDrive(): Promise<void> {
  ensureConfigured();
  try {
    await GoogleSignin.revokeAccess();
  } finally {
    await GoogleSignin.signOut();
  }
}

/** A fresh access token without UI (works after app restarts and in background tasks). */
async function accessToken(): Promise<string> {
  ensureConfigured();
  if (!GoogleSignin.getCurrentUser()) {
    const res = await GoogleSignin.signInSilently();
    if (res.type !== 'success') throw new DriveNotConnectedError();
  }
  return (await GoogleSignin.getTokens()).accessToken;
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  let token = await accessToken();
  const go = () => fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } });
  let res = await go();
  if (res.status === 401) {
    // Cached token expired/revoked: drop it and retry once with a new one.
    await GoogleSignin.clearCachedAccessToken(token);
    token = await accessToken();
    res = await go();
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Google Drive error ${res.status}${body ? `: ${body.slice(0, 200)}` : ''}`);
  }
  return res;
}

/** Newest first. */
export async function listDriveBackups(): Promise<DriveFile[]> {
  const q = new URLSearchParams({
    spaces: 'appDataFolder',
    fields: 'files(id,name,modifiedTime,size,appProperties)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
  });
  const res = await driveFetch(`${API}/files?${q}`);
  const json = (await res.json()) as { files?: DriveFile[] };
  return json.files ?? [];
}

/**
 * Create or overwrite `name` (one file per day per phone), then prune this phone's files to
 * the newest DRIVE_KEEP. Every phone signed into the same Google account shares the folder,
 * so a phone only ever overwrites or deletes files tagged with its own `deviceId` (plus
 * untagged files from older app versions when pruning).
 */
export async function uploadDriveBackup(name: string, content: string, deviceId: string): Promise<void> {
  const files = await listDriveBackups();
  const mine = (f: DriveFile) => f.appProperties?.device === deviceId;
  const existing = files.find((f) => f.name === name && mine(f));
  if (existing) {
    await driveFetch(`${UPLOAD}/files/${encodeURIComponent(existing.id)}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: content,
    });
  } else {
    const boundary = `expense-backup-${Date.now()}`;
    const metadata = { name, parents: ['appDataFolder'], mimeType: 'application/json', appProperties: { device: deviceId } };
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;
    await driveFetch(`${UPLOAD}/files?uploadType=multipart`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    });
  }
  // Pruning is housekeeping: never fail a successful upload because of it.
  try {
    const own = (await listDriveBackups()).filter((f) => mine(f) || !f.appProperties?.device);
    for (const old of own.slice(DRIVE_KEEP)) {
      await driveFetch(`${API}/files/${encodeURIComponent(old.id)}`, { method: 'DELETE' });
    }
  } catch {
    // ignore
  }
}

export async function downloadDriveBackup(id: string): Promise<string> {
  const res = await driveFetch(`${API}/files/${encodeURIComponent(id)}?alt=media`);
  return res.text();
}
