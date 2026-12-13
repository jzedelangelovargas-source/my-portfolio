export const academicPeriods = ["Prelim", "Midterm", "Pre-Final", "Final"];

export function isAcademicPeriod(period) {
  return academicPeriods.includes(period);
}

export function isConfiguredOwner(user, ownerUid) {
  return Boolean(user && ownerUid && user.id === ownerUid);
}

export function getMediaForPeriod(media, period) {
  return media.filter(
    (item) => (item.academic_period || "Final") === period
  );
}
