import { namesMatch, normalizeName } from "./votes.ts";

export const DEVICE_NAME_KEY = "game-voting-device-name";

export type DeviceNameStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

type StoredDeviceName = {
  weekId: string;
  name: string;
};

function readStored(
  storage: DeviceNameStore,
  currentWeek: string,
): StoredDeviceName | null {
  const raw = storage.getItem(DEVICE_NAME_KEY);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    const record = parsed as { weekId?: unknown; name?: unknown };
    const storedWeek = typeof record.weekId === "string" ? record.weekId : "";
    const name =
      typeof record.name === "string" ? normalizeName(record.name) : "";

    if (!name || storedWeek !== currentWeek) return null;
    return { weekId: storedWeek, name };
  } catch {
    return null;
  }
}

export function readDeviceName(
  storage: DeviceNameStore,
  currentWeek: string,
): string | null {
  return readStored(storage, currentWeek)?.name ?? null;
}

export function claimDeviceName(
  storage: DeviceNameStore,
  name: string,
  currentWeek: string,
): string {
  const existing = readDeviceName(storage, currentWeek);
  const next = normalizeName(name);

  if (existing) return existing;

  storage.setItem(
    DEVICE_NAME_KEY,
    JSON.stringify({ weekId: currentWeek, name: next }),
  );
  return next;
}

export function isDeviceName(
  storage: DeviceNameStore,
  name: string,
  currentWeek: string,
): boolean {
  const locked = readDeviceName(storage, currentWeek);
  if (!locked) return true;
  return namesMatch(locked, normalizeName(name));
}
