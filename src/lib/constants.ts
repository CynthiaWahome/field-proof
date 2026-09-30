export const SYNC_TIMEOUT_MS = 45000;
export const MAX_PHOTO_SIZE = 10 * 1024 * 1024; // 10 MB

// Photo dimensions for reports
export const PHOTO_MAX_W = 240;
export const PHOTO_MAX_H = 180;

// Intervals
export const SYNC_INTERVAL_MS = 15000;
export const INITIAL_SYNC_DELAY_MS = 2500;
export const RETRY_DELAY_MS = 500;
export const COMPRESSION_TIMEOUT_MS = 12000;
export const TOAST_REMOVE_DELAY_MS = 1000000;
export const REDIRECT_DELAY_MS = 2000;
export const AUTH_DELAY_MS = 3000;

// Storage
export const PHOTO_STORAGE_BUCKET = 'photos';

// How long a signed photo URL stays valid. The bucket is private, so every
// view is signed on demand. One hour is chosen to outlive report generation:
// the PDF/PPTX/DOCX builders fetch every image in a report, and a slow report
// over a poor connection must not outlive its own links.
export const SIGNED_URL_TTL_SECONDS = 3600;

// Sync safety threshold (bytes) — skip re-compression for small blobs
export const COMPRESSION_SKIP_THRESHOLD = 260_000;

// Image compression
export const COMPRESSION_OPTIONS = {
  maxSizeMB: 0.25,
  maxWidthOrHeight: 1280,
  initialQuality: 0.82,
  fileType: 'image/jpeg',
  useWebWorker: true,
};

// Geocoding
export const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';

export const MAX_PROJECTS = 10;
export const PAGE_SIZE = 20;
export const AVATAR_SIZE_LIMIT = 2 * 1024 * 1024; // 2MB

export const APPROVAL_STATUS = {
  PENDING_SUPERVISOR: 'pending_supervisor',
  PENDING_MANAGER: 'pending_manager',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  LOCKED: 'locked',
} as const;

/**
 * Accuracy, in metres, below which the app refuses to submit.
 *
 * This is a courtesy, not a control. It exists so a worker still standing at the
 * site is told to step outside rather than discovering hours later that their
 * reading proves nothing. It is shipped in the bundle and therefore readable by
 * anyone being measured against it.
 *
 * The authoritative threshold lives in the database, in
 * 20240325000011_location_trust_anchors.sql, where it cannot be read. Do not
 * treat this constant as the safeguard.
 */
export const GPS_ACCURACY_WARN_M = 100;

export const FRAUD_TYPES = {
  DUPLICATE_IMAGE: 'duplicate_image',
  GPS_MISMATCH: 'gps_mismatch',
  OUTLIER_DIMENSIONS: 'outlier_dimensions',
  MANUAL: 'manual',
} as const;
