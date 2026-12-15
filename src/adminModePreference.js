const storageKey = "portfolio-media-admin-mode";

export function isAdminModePreferred(userId, storage = window.localStorage) {
  return storage.getItem(storageKey) === userId;
}

export function saveAdminModePreference(
  userId,
  enabled,
  storage = window.localStorage
) {
  if (enabled) {
    storage.setItem(storageKey, userId);
  } else {
    storage.removeItem(storageKey);
  }
}
