export const SNAPSHOT_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// Inclusive rolling window based on real publication time in UTC, not last edit.
export function snapshotPublicationWindow(now = new Date()) {
  return { gte: new Date(now.getTime() - SNAPSHOT_RETENTION_DAYS * DAY_MS), lte: new Date(now.getTime()) };
}
