import assert from "node:assert/strict";
import test from "node:test";
import {
  isAdminModePreferred,
  saveAdminModePreference,
} from "./adminModePreference.js";

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test("restores the admin panel only for the owner who enabled it", () => {
  const storage = createStorage();
  saveAdminModePreference("owner-id", true, storage);

  assert.equal(isAdminModePreferred("owner-id", storage), true);
  assert.equal(isAdminModePreferred("other-user-id", storage), false);
});

test("clears the saved admin panel preference when disabled", () => {
  const storage = createStorage();
  saveAdminModePreference("owner-id", true, storage);
  saveAdminModePreference("owner-id", false, storage);

  assert.equal(isAdminModePreferred("owner-id", storage), false);
});
