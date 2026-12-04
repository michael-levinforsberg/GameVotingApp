import assert from "node:assert/strict";
import { test } from "node:test";
import {
  claimDeviceName,
  DEVICE_NAME_KEY,
  isDeviceName,
  readDeviceName,
} from "./deviceName.ts";
import { weekId } from "./votes.ts";

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem(key: string) {
      return data[key] ?? null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
  };
}

const thisWeek = weekId(new Date(2026, 8, 3));
const nextWeek = weekId(new Date(2026, 8, 7));

test("locks the first name entered on a device", () => {
  const storage = memoryStore();
  assert.equal(readDeviceName(storage, thisWeek), null);
  assert.equal(claimDeviceName(storage, "  Alex  ", thisWeek), "Alex");
  assert.equal(readDeviceName(storage, thisWeek), "Alex");
  assert.equal(claimDeviceName(storage, "Mia", thisWeek), "Alex");
  assert.equal(isDeviceName(storage, "alex", thisWeek), true);
  assert.equal(isDeviceName(storage, "Mia", thisWeek), false);
});

test("lets a device pick a new name after the week resets", () => {
  const storage = memoryStore();
  claimDeviceName(storage, "Alex", thisWeek);
  assert.equal(readDeviceName(storage, nextWeek), null);
  assert.equal(claimDeviceName(storage, "Mia", nextWeek), "Mia");
  assert.equal(JSON.parse(storage.getItem(DEVICE_NAME_KEY) ?? "{}").name, "Mia");
});
