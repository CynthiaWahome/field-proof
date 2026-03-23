# Implementation Plan - Wamzy's Hybrid Image Compression (Option C)

## Background & Motivation
Field workers operate in low-bandwidth, offline-prone environments using low-RAM Android devices. Uncompressed 5MB+ photos lead to sync timeouts, high data costs, and rapid accumulation of local storage (e.g., 300MB/day), which causes workers to uninstall the app. We need a rugged "Hybrid" compression strategy that compresses at capture time (to save local storage) and double-checks at sync time (to prevent silent failures).

## Scope & Impact
- **Dependencies**: Add `browser-image-compression`.
- **Core Utility (`src/lib/imageCompression.ts`)**: Introduce robust compression logic with a 12-second WebWorker timeout and main-thread fallback.
- **Capture Flow (`src/pages/field_worker/FieldWorkerSubmit.tsx`)**: Compress photos instantly upon capture, displaying honest UI feedback (e.g., "Saved 4.2MB ✓").
- **Sync Engine (`src/lib/sync.ts`)**: Add a 5-line safety net to catch any uncompressed blobs (size > 250KB) before uploading to Supabase.
- **Worker Dashboard (`src/pages/field_worker/FieldWorkerDashboard.tsx`)**: Display a pending storage indicator to give visibility into local storage usage.

## Proposed Solution (Detailed)

### Phase 1: Core Compression Utility
Create a new file `src/lib/imageCompression.ts` exporting a `compressPhoto` function. This prevents the silent failures on low-RAM devices by using a `Promise.race` timeout fallback.

```typescript
import imageCompression from 'browser-image-compression';

const COMPRESSION_OPTIONS = {
  maxSizeMB: 0.25,          // 250KB Target
  maxWidthOrHeight: 1280,   // Standard HD for audit zooming
  initialQuality: 0.82,     // High quality flat colors
  fileType: 'image/jpeg',
  useWebWorker: true,
};

export async function compressPhoto(file: File | Blob): Promise<{ file: File | Blob, savedMB: string }> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('compression_timeout')), 12_000)
  );
  
  const originalSize = file.size;
  
  try {
    const fileObj = file instanceof File ? file : new File([file], 'photo.jpg', { type: file.type });
    const compressed = await Promise.race([imageCompression(fileObj, COMPRESSION_OPTIONS), timeout]);
    const saved = ((originalSize - compressed.size) / (1024 * 1024)).toFixed(1);
    return { file: compressed, savedMB: saved };
  } catch (err) {
    console.warn('WebWorker failed, falling back to main thread');
    const fileObj = file instanceof File ? file : new File([file], 'photo.jpg', { type: file.type });
    const compressed = await imageCompression(fileObj, { ...COMPRESSION_OPTIONS, useWebWorker: false });
    const saved = ((originalSize - compressed.size) / (1024 * 1024)).toFixed(1);
    return { file: compressed, savedMB: saved };
  }
}
```

### Phase 2: Capture-Time Integration
Modify `src/pages/field_worker/FieldWorkerSubmit.tsx`:
1. Add state: `const [isCompressing, setIsCompressing] = useState(false);`
2. Add "Data Saved" feedback to the UI.
3. If compression fails entirely, use a `toast.error()` to inform the user but allow the original photo to be used as a fallback.

### Phase 3: Sync-Time Safety Net
Modify `src/lib/sync.ts` to add the "defense in depth" check right before upload. This ensures that even if Phase 2 was skipped (e.g. due to a bug), the file is shrunk before hitting the network.

### Phase 4: Storage Visibility
Update `SyncBadge.tsx` and `FieldWorkerDashboard.tsx` to display: `"{count} entries queued · {mb}MB pending sync"`. This reduces uninstall rates by making storage usage transparent.

## Verification & Testing
- **Unit Tests**: Mock `browser-image-compression` and verify the `Promise.race` timeout fallback logic.
- **Manual QA**: Select a 5MB+ image in `FieldWorkerSubmit`, verify the "Saved X.X MB" UI message appears.
- **Safety Net QA**: Manually inject a large blob into IndexedDB, trigger sync, and verify it is intercepted and shrunk.
