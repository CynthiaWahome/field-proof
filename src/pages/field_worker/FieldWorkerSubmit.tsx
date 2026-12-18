import { useState, useRef, useEffect } from 'react';
import { Camera, MapPin, ArrowRight, ArrowLeft, Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { syncAllPending, hashBlob } from '@/lib/sync';
import { supabase } from '@/integrations/supabase/client';
import { useParams, useNavigate } from 'react-router-dom';
import { submissionSchema, validatePhoto, getFieldErrors } from '@/lib/validation';
import { LocationFields } from '@/components/LocationFields';
import { compressPhoto } from '@/lib/image-compression';
import { reverseGeocode } from '@/hooks/use-reverse-geocode';
import { logger } from '@/lib/logger';
import { GPS_ACCURACY_WARN_M } from '@/lib/constants';
// Aliased: `Camera` is already the lucide icon in this file.
import { Camera as NativeCamera, CameraDirection } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';

const STEP_LABELS = ['Before Photo', 'After Photo', 'Shop Details', 'Dimensions', 'Review'];

/**
 * A persistent line, not a toast -- a toast is gone before anyone can act.
 *
 * Declared at module scope rather than inside FieldWorkerSubmit. A component
 * defined in another component's body is a new type on every render, so React
 * unmounts and remounts its subtree each time -- which throws away any state it
 * holds and defeats the live region below, because a screen reader announces a
 * change to a node that stays put, not one that is replaced.
 *
 * role="status" with aria-live="polite" so a worker using a screen reader hears
 * "location ready", or the reason it is not, without navigating back to find the
 * text. The container stays mounted and only its contents change.
 */
const LocationStatus = ({
  blocker,
  accuracy,
}: {
  blocker: string | null;
  accuracy: number | null;
}) => (
  <p
    role="status"
    aria-live="polite"
    className={
      blocker
        ? 'text-[11px] text-destructive border border-destructive/30 rounded-md px-2 py-1.5 flex items-start gap-1.5'
        : 'text-[11px] text-muted-foreground flex items-center gap-1'
    }
  >
    <MapPin className={blocker ? 'w-3 h-3 mt-0.5 shrink-0' : 'w-3 h-3'} />
    <span>
      {blocker ?? `Location ready${accuracy !== null ? ` · accurate to ${Math.round(accuracy)}m` : ''}`}
    </span>
  </p>
);

const FieldWorkerSubmit = () => {
  const { user } = useAuth();
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  // Project info
  const [project, setProject] = useState<{
    id: string;
    name: string;
    county: string;
    subcounty: string | null;
    ward: string | null;
    site_name: string | null;
    supervisor_name: string | null;
manager_name: string | null;
    allocations?: Array<{ id: string }> | null;
    allocation_id?: string | null;
  } | null>(null);

  // Photos
  const [beforePhoto, setBeforePhoto] = useState<Blob | null>(null);
  const [beforePreview, setBeforePreview] = useState('');
  const [beforeHash, setBeforeHash] = useState('');
  const [isCompressingBefore, setIsCompressingBefore] = useState(false);
  const [beforeFeedback, setBeforeFeedback] = useState('');

  const [afterPhoto, setAfterPhoto] = useState<Blob | null>(null);
  const [afterPreview, setAfterPreview] = useState('');
  const [afterHash, setAfterHash] = useState('');
  const [isCompressingAfter, setIsCompressingAfter] = useState(false);
  const [afterFeedback, setAfterFeedback] = useState('');

  // Shop
  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');

  // Dimensions
  const [length, setLength] = useState('');
  const [height, setHeight] = useState('');
  const sqFeet = length && height ? String(Math.round(parseFloat(length) * parseFloat(height))) : '';

  // Location
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [locationName, setLocationName] = useState<string | undefined>(undefined);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(true);
  /**
   * Why location failed, if it did -- in words a worker standing at a wall can
   * act on. The browser tells us which of three things went wrong and the old
   * handler discarded it, so every failure looked the same and none of them
   * suggested a fix.
   */
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  const beforeRef = useRef<HTMLInputElement>(null);
  const afterRef = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // watchPosition, not getCurrentPosition. The submit guard tells a worker with
    // a vague reading to step outside and try again, and with a single fix that
    // advice was impossible to follow: accuracy never changed, so they were stuck
    // for good. A watch keeps the reading current as they move, which is what
    // makes the instruction true.
    let watchId: number | null = null;
    let geocoded = false;
    let cancelled = false;

    const startWatch = () => {
      if (!navigator.geolocation) {
        setGpsLoading(false);
        return;
      }
      watchId = navigator.geolocation.watchPosition(
        async (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          setLat(latitude);
          setLng(longitude);
          // Previously discarded. Without it a 3 km "Approximate" reading and a
          // 5 m one are indistinguishable once stored.
          setAccuracy(accuracy);
          setGpsError(null);
          setGpsLoading(false);

          // Once only. Nominatim is a courtesy service with a rate limit, and a
          // watch can fire many times a minute -- the label is for the worker's
          // benefit, not evidence, so the first fix is good enough for it.
          if (geocoded) return;
          geocoded = true;
          try {
            const addr = await reverseGeocode(latitude, longitude);
            if (addr) setLocationName(addr);
          } catch (e) {
            logger.warn('location.reverse_geocode_failed', { error: e });
            geocoded = false;
          }
        },
        (err) => {
          // GeolocationPositionError.code: 1 denied, 2 unavailable, 3 timed out.
          // These need different advice -- "turn it on in settings" is useless to
          // someone whose phone simply has not got a fix yet, and "step outside"
          // is useless to someone who denied the permission.
          const reason =
            err.code === err.PERMISSION_DENIED
              ? 'Location permission is blocked. Allow location for this site in your browser settings, then reload.'
              : err.code === err.POSITION_UNAVAILABLE
                ? 'Your phone cannot get a location fix. Step outside, away from metal or thick walls.'
                : 'Finding your location is taking too long. Step outside and try again.';

          logger.warn('location.unavailable', { code: err.code, reason });
          setGpsError(reason);
          setGpsLoading(false);
        },
        { enableHighAccuracy: true, timeout: 15000 }
      );
    };

    // On Android the browser geolocation API is gated behind the OS runtime
    // permission, and a WebView has nothing that asks for it. The manifest
    // declaring ACCESS_FINE_LOCATION only makes the permission requestable --
    // it does not grant it. Without this call watchPosition never fires, lat
    // and lng stay null, and the submit guard blocks the worker with no way
    // forward. Native only; on the web the browser prompts by itself.
    void (async () => {
      if (Capacitor.isNativePlatform()) {
        try {
          const status = await Geolocation.requestPermissions();

          // Android 12+ offers Precise and Approximate as a user choice, and
          // choosing Approximate returns location:'denied' with
          // coarseLocation:'granted'. That is a downgrade, not a refusal, so
          // testing both for 'denied' lets it through -- and an approximate fix
          // is roughly 3 km, far outside GPS_ACCURACY_WARN_M. Every reading
          // would then be rejected by locationBlocker with "Step outside or
          // wait a moment", advice no amount of walking can satisfy, because
          // precision is a settings choice rather than a signal problem. That
          // is the same dead end the watchPosition note above describes, so it
          // is caught here with the one instruction that actually resolves it.
          if (status.location !== 'granted') {
            const approximateOnly = status.coarseLocation === 'granted';
            logger.warn('location.permission_insufficient', {
              location: status.location,
              coarseLocation: status.coarseLocation,
            });
            setGpsError(
              approximateOnly
                ? 'Location is set to Approximate, which is not precise enough to record work. Turn on Precise location for FieldProof in your phone Settings, then reopen this screen.'
                : 'Location permission is off. Enable it in Settings to submit work.'
            );
            setGpsLoading(false);
            return;
          }
        } catch (err) {
          // Fall through and let watchPosition surface the real failure rather
          // than blocking the screen on a plugin error.
          logger.warn('location.permission_request_failed', { err });
        }
      }
      if (!cancelled) startWatch();
    })();

    // Load project info
    if (user && projectId) {
      supabase
        .from('field_worker_projects')
        // `allocations(id)` used to be embedded here and PostgREST refused the
        // whole query with a 400 every time -- 15 times in one 19-minute log
        // window. There is no foreign key between these tables: allocations
        // references projects and auth.users, never field_worker_projects. So it
        // was never returning anything; it was only breaking the request that
        // loads this screen's project.
        .select('id, name, county, subcounty, ward, site_name, supervisor_name, manager_name')
        .eq('id', projectId)
        .eq('field_worker_id', user.id)
        .maybeSingle()
        .then(({ data, error }) => {
          // The error was previously discarded, which is why a guaranteed 400
          // produced no symptom anyone could act on -- not even a log line.
          if (error) {
            logger.error('submit.project_load_failed', { error, projectId });
            toast.error('Could not load this project. Check your connection and try again.');
            return;
          }
          if (data) setProject(data);
        });
    }

    // A watch left running outlives the screen and keeps the GPS awake, which on
    // a field phone is a battery cost for nothing.
    return () => {
      // `cancelled` matters now that the watch starts after an await -- the
      // screen can unmount while the permission dialog is still open.
      cancelled = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [user, projectId]);

  /**
   * Native capture, camera only.
   *
   * The web path is <input type="file" capture="environment">, where `capture`
   * is a HINT the WebView is free to ignore -- and most Android WebViews do,
   * offering Gallery and Files alongside the camera. That matters here because
   * GPS is read live by the watch above, at the moment of submission. A photo
   * picked from the gallery was taken somewhere else at some other time, but
   * gets stamped with wherever the worker is standing when they upload it. Five
   * shops uploaded from a sofa on Friday all carry the sofa's coordinates, and
   * the photo stops being evidence of anything.
   *
   * CameraSource.Camera removes the gallery option at the native layer, so it
   * cannot be ignored. saveToGallery stays false so evidence does not land in
   * the worker's personal photo roll.
   */
  const capturePhoto = async (type: 'before' | 'after') => {
    try {
      // takePhoto, not getPhoto. getPhoto is deprecated in @capacitor/camera 8,
      // and it took a `source` that could be the gallery -- this one only ever
      // opens the camera, so the guarantee is in the API rather than in an
      // argument someone could change later.
      //
      // cameraDirection is documented iOS and Web only. Android delegates to
      // the system camera app, which opens on whichever lens it used last, and
      // the plugin exposes nothing to override that. Declared anyway so the
      // intent is recorded and iOS behaves when it is added.
      const photo = await NativeCamera.takePhoto({
        cameraDirection: CameraDirection.Rear,
        saveToGallery: false,
        quality: 90,
        editable: 'no',
        correctOrientation: true,
      });

      if (!photo.webPath) {
        toast.error('Could not read that photo. Please try again.');
        return;
      }

      // takePhoto hands back a URI, and the rest of this screen (validatePhoto,
      // compressPhoto, hashBlob) is built around a File. Convert once here so
      // both paths converge on the same handler and the hash stays comparable.
      const res = await fetch(photo.webPath);
      const blob = await res.blob();
      // MediaResult carries no `format`, unlike the Photo that getPhoto
      // returned, so the extension comes off the blob's own MIME type.
      const mime = blob.type || 'image/jpeg';
      const ext = mime.split('/')[1]?.split('+')[0] || 'jpeg';
      const file = new File([blob], `${type}-${Date.now()}.${ext}`, { type: mime });

      await handlePhoto(file, type);
    } catch (err) {
      // The plugin throws on user cancellation too, which is not an error worth
      // shouting about -- the worker simply backed out of the camera.
      const message = err instanceof Error ? err.message : String(err);
      if (/cancell?ed/i.test(message)) return;

      logger.error('capture.failed', { err: message, type });
      if (/denied|permission/i.test(message)) {
        toast.error('Camera permission is off. Enable it in Settings to take photos.');
      } else {
        toast.error('Could not open the camera. Please try again.');
      }
    }
  };

  const handlePhoto = async (file: File, type: 'before' | 'after') => {
    const photoError = validatePhoto(file);
    if (photoError) {
      toast.error(photoError);
      return;
    }

    try {
      if (type === 'before') {
        setIsCompressingBefore(true);
        setBeforeFeedback('');
      } else {
        setIsCompressingAfter(true);
        setAfterFeedback('');
      }

      const compressedBlob = await compressPhoto(file);
      const hash = await hashBlob(compressedBlob);
      
      const mbSaved = ((file.size - compressedBlob.size) / (1024 * 1024)).toFixed(1);
      const savings = parseFloat(mbSaved) > 0 ? `Optimized: Saved ${mbSaved} MB` : 'Optimized';

      if (type === 'before') {
        setBeforePhoto(compressedBlob);
        setBeforePreview(URL.createObjectURL(compressedBlob));
        setBeforeHash(hash);
        setBeforeFeedback(savings);
      } else {
        setAfterPhoto(compressedBlob);
        setAfterPreview(URL.createObjectURL(compressedBlob));
        setAfterHash(hash);
        setAfterFeedback(savings);
      }
    } catch (err) {
      toast.error('Photo processing failed. Your device might be out of memory. Try restarting the app or taking a lower-resolution photo.');
    } finally {
      if (type === 'before') setIsCompressingBefore(false);
      else setIsCompressingAfter(false);
    }
  };

  const validateStep3 = (): boolean => {
    const result = submissionSchema.safeParse({
      shopName,
      shopPhone,
      length: 1, // dummy
      height: 1,
    });
    const fieldErrors = getFieldErrors(result);
    const step3Errors: Record<string, string> = {};
    if (fieldErrors.shopName) step3Errors.shopName = fieldErrors.shopName;
    if (fieldErrors.shopPhone) step3Errors.shopPhone = fieldErrors.shopPhone;
    setErrors(step3Errors);
    return Object.keys(step3Errors).length === 0;
  };

  const validateStep4 = (): boolean => {
    const lenNum = parseFloat(length);
    const hNum = parseFloat(height);
    const result = submissionSchema.safeParse({
      shopName: shopName || 'valid',
      shopPhone: '',
      length: isNaN(lenNum) ? undefined : lenNum,
      height: isNaN(hNum) ? undefined : hNum,
    });
    const fieldErrors = getFieldErrors(result);
    const step4Errors: Record<string, string> = {};
    if (fieldErrors.length) step4Errors.length = fieldErrors.length;
    if (fieldErrors.height) step4Errors.height = fieldErrors.height;
    setErrors(step4Errors);
    return Object.keys(step4Errors).length === 0;
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!user) {
      toast.error('Please sign in again');
      return;
    }

    const lenNum = parseFloat(length);
    const hNum = parseFloat(height);
    const result = submissionSchema.safeParse({
      shopName,
      shopPhone,
      length: isNaN(lenNum) ? undefined : lenNum,
      height: isNaN(hNum) ? undefined : hNum,
    });

    if (!result.success) {
      setErrors(getFieldErrors(result));
      toast.error('Please fix validation errors before submitting');
      return;
    }

    // Checked here because here is where it can still be fixed: the worker is at
    // the site and can step into the open. At sync time, hours later, the only
    // options would be to accept a useless reading or destroy a real record.
    //
    // Deliberately not the safeguard -- see GPS_ACCURACY_WARN_M. The database
    // flags what it receives regardless of what this code does.
    // One source of truth, so the banner, the disabled button and this guard
    // cannot say different things about the same situation.
    const blocker = locationBlocker();
    if (blocker) {
      toast.error(blocker);
      return;
    }

    setSubmitting(true);

    try {
      const [remoteRes, localRows] = await Promise.all([
        projectId
          ? supabase
              .from('submissions')
              .select('entry_number')
              .eq('field_worker_id', user.id)
              .eq('field_worker_project_id', projectId)
              .order('entry_number', { ascending: false })
              .limit(1)
          : supabase
              .from('submissions')
              .select('entry_number')
              .eq('field_worker_id', user.id)
              .is('field_worker_project_id', null)
              .order('entry_number', { ascending: false })
              .limit(1),
        db.submissions.where('field_worker_id').equals(user.id).toArray(),
      ]);

      const remoteMax = remoteRes.error ? 0 : (remoteRes.data?.[0]?.entry_number ?? 0);

      const localMax = localRows
        .filter((r) => (projectId ? r.field_worker_project_id === projectId : !r.field_worker_project_id))
        .reduce((max, r) => Math.max(max, r.entry_number ?? 0), 0);

      const nextEntryNumber = Math.max(remoteMax, localMax) + 1;

      // Extract allocation_id if it exists
      const allocationId = project?.allocations?.[0]?.id ?? project?.allocation_id ?? undefined;

      await db.submissions.add({
        localId: crypto.randomUUID(),
        field_worker_id: user.id,
        field_worker_project_id: projectId || undefined,
        allocation_id: allocationId,
        shop_name: result.data.shopName,
        shop_phone: result.data.shopPhone || undefined,
        length_ft: result.data.length,
        height_ft: result.data.height,
        sq_feet: result.data.length * result.data.height,
        before_photo_blob: beforePhoto || undefined,
        after_photo_blob: afterPhoto || undefined,
        // Capture-time hashes are the device's claim. sync.ts re-hashes the
        // exact bytes it uploads and the server hashes what it receives.
        before_photo_client_hash: beforeHash || undefined,
        after_photo_client_hash: afterHash || undefined,
        latitude: lat,
        longitude: lng,
        gps_accuracy_m: accuracy ?? undefined,
        location_name: locationName,
        captured_at: new Date().toISOString(),
        entry_number: nextEntryNumber,
        status: 'queued',
        created_at: new Date().toISOString(),
      });

      toast.success('Submission saved! Will sync when online.');
      if (navigator.onLine) syncAllPending();

      if (projectId) {
        navigate(`/field_worker/projects/${projectId}`);
      } else {
        navigate('/field_worker');
      }
    } catch {
      toast.error('Failed to save submission');
    } finally {
      setSubmitting(false);
    }
  };

  const FieldError = ({ field }: { field: string }) =>
    errors[field] ? <p className="text-xs text-destructive mt-1">{errors[field]}</p> : null;

  /**
   * What is stopping this submission, phrased as something to do about it.
   *
   * Returns null when location is good enough. Everything that gates progress
   * reads this, so the button, the banner and the submit guard can never
   * disagree about why -- previously the button simply went grey and said
   * nothing, and the accuracy rule only spoke up at the very end, after the
   * worker had done the work and often left.
   */
  const locationBlocker = (): string | null => {
    if (gpsError) return gpsError;
    if (gpsLoading) return 'Finding your location…';
    if (lat === null || lng === null) {
      return 'No location yet. Check location is switched on, then try again.';
    }
    if (accuracy === null) {
      return 'Your phone did not report how accurate this location is. Step outside and wait a moment.';
    }
    if (accuracy > GPS_ACCURACY_WARN_M) {
      return `Location is only accurate to ${Math.round(accuracy)}m — it needs to be within ${GPS_ACCURACY_WARN_M}m. Step outside or wait a moment.`;
    }
    return null;
  };

  const GpsOverlay = () =>
    lat != null && lng != null ? (
      <div className="absolute bottom-2 left-2 bg-foreground/80 text-background text-[11px] font-mono px-2 py-1 rounded flex items-center gap-1">
        <MapPin className="w-3 h-3" />
        {lat.toFixed(5)}, {lng.toFixed(5)}
      </div>
    ) : null;

  const PhotoCapture = ({
    type,
    preview,
    inputRef,
  }: {
    type: 'before' | 'after';
    preview: string;
    inputRef: React.RefObject<HTMLInputElement>;
  }) => (
    <>
      <div
        onClick={() =>
          Capacitor.isNativePlatform() ? void capturePhoto(type) : inputRef.current?.click()
        }
        className="border-2 border-dashed border-border rounded-xl aspect-[4/3] flex items-center justify-center cursor-pointer active:bg-accent overflow-hidden relative"
      >
        {preview ? (
          <>
            <img src={preview} alt={type} className="w-full h-full object-contain bg-muted" />
            <GpsOverlay />
          </>
        ) : (
          <div className="text-center space-y-2 p-4">
            <Camera className="w-14 h-14 mx-auto text-muted-foreground" />
            <p className="text-base font-medium text-muted-foreground">
              Tap to take {type} photo
            </p>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && handlePhoto(e.target.files[0], type)}
      />
    </>
  );

  const GpsBadge = () => (
    <div className="flex items-center gap-2 text-xs bg-muted rounded-lg p-2.5">
      <MapPin className="w-4 h-4 shrink-0 text-[hsl(var(--success))]" />
      {gpsLoading ? (
        <span className="text-muted-foreground flex items-center gap-1">
          <Loader2 className="w-3 h-3 animate-spin" /> Getting location…
        </span>
      ) : lat != null && lng != null ? (
        <span className="font-mono text-foreground">{lat.toFixed(5)}, {lng.toFixed(5)}</span>
      ) : (
        <span className="text-destructive font-medium">GPS unavailable</span>
      )}
    </div>
  );

  const NavButtons = ({
    onBack,
    onNext,
    nextDisabled,
    nextLabel = 'Next',
    reason,
  }: {
    onBack?: () => void;
    onNext: () => void;
    nextDisabled: boolean;
    nextLabel?: string;
    /** Shown under a disabled button. A grey button that explains nothing is a
        dead end -- the worker cannot tell a missing photo from missing GPS. */
    reason?: string | null;
  }) => (
    <div className="space-y-1.5 pt-2">
    <div className="flex gap-3">
      {onBack && (
        <Button variant="outline" onClick={onBack} className="flex-1 h-14 text-base">
          <ArrowLeft className="w-5 h-5 mr-2" /> Back
        </Button>
      )}
      <Button onClick={onNext} disabled={nextDisabled} className="flex-1 h-14 text-base">
        {nextLabel} <ArrowRight className="w-5 h-5 ml-2" />
      </Button>
    </div>
    {nextDisabled && reason && (
      <p className="text-[11px] text-muted-foreground text-center">{reason}</p>
    )}
    </div>
  );

  const steps = [
    // Step 0: Before photo
    <Card key="s0">
      <CardContent className="p-4 space-y-4">
        <h2 className="text-lg font-bold">Step 1 — Before Photo</h2>
        <p className="text-sm text-muted-foreground">Take a photo of the wall <strong>before</strong> painting</p>
        <PhotoCapture type="before" preview={beforePreview} inputRef={beforeRef} />
        {isCompressingBefore && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin" /> Optimizing for upload...
          </div>
        )}
        {beforeFeedback && (
          <p className="text-xs text-[hsl(var(--success))] font-medium">↓ {beforeFeedback}</p>
        )}
        <GpsBadge />
        <LocationStatus blocker={locationBlocker()} accuracy={accuracy} />
        <NavButtons
          onNext={() => setStep(1)}
          // Blocked on the same condition the banner reports. Keying only off
          // `lat === null` let a worker continue past a 3 km reading while the
          // banner said it was not good enough, and the refusal then arrived at
          // submit -- after the work was done. Better to say so before they
          // start; the watch is live, so stepping outside clears it.
          nextDisabled={!beforePhoto || isCompressingBefore || locationBlocker() !== null}
          reason={
            !beforePhoto
              ? 'Take the before photo to continue.'
              : isCompressingBefore
                ? 'Preparing the photo…'
                : locationBlocker()
          }
        />
      </CardContent>
    </Card>,

    // Step 1: After photo
    <Card key="s1">
      <CardContent className="p-4 space-y-4">
        <h2 className="text-lg font-bold">Step 2 — After Photo</h2>
        <p className="text-sm text-muted-foreground">Take a photo of the wall <strong>after</strong> painting</p>
        <PhotoCapture type="after" preview={afterPreview} inputRef={afterRef} />
        {isCompressingAfter && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin" /> Optimizing for upload...
          </div>
        )}
        {afterFeedback && (
          <p className="text-xs text-[hsl(var(--success))] font-medium">↓ {afterFeedback}</p>
        )}
        <NavButtons
          onBack={() => setStep(0)}
          onNext={() => setStep(2)}
          nextDisabled={!afterPhoto || isCompressingAfter}
          reason={!afterPhoto ? 'Take the after photo to continue.' : 'Preparing the photo…'}
        />
      </CardContent>
    </Card>,

    // Step 2: Shop details
    <Card key="s2">
      <CardContent className="p-4 space-y-4">
        <h2 className="text-lg font-bold">Step 3 — Shop Details</h2>
        {project && (
          <div className="bg-muted rounded-lg p-3 space-y-1">
            <p className="font-medium text-sm">{project.name}</p>
            <div className="flex flex-wrap gap-1.5 mt-1">
              <span className="text-xs bg-accent px-2 py-0.5 rounded">{project.county}</span>
              {project.subcounty && <span className="text-xs bg-accent px-2 py-0.5 rounded">{project.subcounty}</span>}
              {project.ward && <span className="text-xs bg-accent px-2 py-0.5 rounded">{project.ward}</span>}
              {project.site_name && <span className="text-xs bg-accent px-2 py-0.5 rounded">{project.site_name}</span>}
            </div>
          </div>
        )}
        <div className="space-y-2">
          <Label className="text-base">Shop Name *</Label>
          <Input
            value={shopName}
            onChange={(e) => { setShopName(e.target.value); setErrors((p) => ({ ...p, shopName: '' })); }}
            placeholder="e.g. Mama Njeri's Kiosk"
            className={`h-14 text-lg ${errors.shopName ? 'border-destructive' : ''}`}
            maxLength={150}
          />
          <FieldError field="shopName" />
        </div>
        <div className="space-y-2">
          <Label className="text-base">Owner Phone</Label>
          <Input
            value={shopPhone}
            onChange={(e) => { setShopPhone(e.target.value); setErrors((p) => ({ ...p, shopPhone: '' })); }}
            placeholder="0712 345 678"
            className={`h-14 text-lg ${errors.shopPhone ? 'border-destructive' : ''}`}
            type="tel"
            inputMode="tel"
            maxLength={15}
          />
          <FieldError field="shopPhone" />
        </div>
        <NavButtons
          onBack={() => setStep(1)}
          onNext={() => { if (validateStep3()) setStep(3); }}
          nextDisabled={!shopName}
        />
      </CardContent>
    </Card>,

    // Step 3: Dimensions
    <Card key="s3">
      <CardContent className="p-4 space-y-4">
        <h2 className="text-lg font-bold">Step 4 — Dimensions</h2>
        <p className="text-sm text-muted-foreground">Enter wall measurements in feet</p>
        <div className="space-y-2">
          <Label className="text-base">Length (ft) *</Label>
          <Input
            value={length}
            onChange={(e) => { setLength(e.target.value); setErrors((p) => ({ ...p, length: '' })); }}
            placeholder="e.g. 15"
            className={`h-14 text-xl font-medium ${errors.length ? 'border-destructive' : ''}`}
            type="number"
            inputMode="decimal"
            min="0.1"
            max="9999"
            step="0.1"
          />
          <FieldError field="length" />
        </div>
        <div className="space-y-2">
          <Label className="text-base">Height (ft) *</Label>
          <Input
            value={height}
            onChange={(e) => { setHeight(e.target.value); setErrors((p) => ({ ...p, height: '' })); }}
            placeholder="e.g. 8"
            className={`h-14 text-xl font-medium ${errors.height ? 'border-destructive' : ''}`}
            type="number"
            inputMode="decimal"
            min="0.1"
            max="9999"
            step="0.1"
          />
          <FieldError field="height" />
        </div>
        <div className="bg-accent rounded-xl p-4 text-center">
          <p className="text-sm text-muted-foreground mb-1">Calculated Sq Ft</p>
          <p className="text-3xl font-bold text-primary">
            {sqFeet ? `${sqFeet} sq ft` : '—'}
          </p>
        </div>
        <NavButtons
          onBack={() => setStep(2)}
          onNext={() => { if (validateStep4()) setStep(4); }}
          nextDisabled={!length || !height || parseFloat(length) <= 0 || parseFloat(height) <= 0}
          nextLabel="Review"
        />
      </CardContent>
    </Card>,

    // Step 4: Review & Submit
    <Card key="s4">
      <CardContent className="p-4 space-y-4">
        <h2 className="text-lg font-bold">Step 5 — Review & Submit</h2>
        <div className="grid grid-cols-2 gap-2">
          {beforePreview && (
            <div className="relative rounded-lg overflow-hidden">
              <img src={beforePreview} alt={`Before photo of ${shopName || 'this shop'}`} className="aspect-square object-contain bg-muted w-full" />
              <span className="absolute top-1 left-1 bg-foreground/70 text-background text-[10px] px-1.5 py-0.5 rounded font-medium">BEFORE</span>
              <GpsOverlay />
            </div>
          )}
          {afterPreview && (
            <div className="relative rounded-lg overflow-hidden">
              <img src={afterPreview} alt={`After photo of ${shopName || 'this shop'}`} className="aspect-square object-contain bg-muted w-full" />
              <span className="absolute top-1 left-1 bg-primary text-primary-foreground text-[10px] px-1.5 py-0.5 rounded font-medium">AFTER</span>
            </div>
          )}
        </div>
        <div className="bg-muted rounded-xl p-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Shop</span>
            <span className="font-medium text-foreground">{shopName}</span>
          </div>
          {shopPhone && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Phone</span>
              <span className="font-medium text-foreground">{shopPhone}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">Dimensions</span>
            <span className="font-medium text-foreground">{length} × {height} ft</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2">
            <span className="text-muted-foreground font-medium">Total Sq Ft</span>
            <span className="font-bold text-primary text-base">{sqFeet} sq ft</span>
          </div>
          {lat != null && lng != null && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">GPS</span>
              <span className="font-mono text-xs text-foreground">
                {lat.toFixed(5)}, {lng.toFixed(5)}
                {accuracy !== null && ` (±${Math.round(accuracy)}m)`}
              </span>
            </div>
          )}
        </div>

        {/* Shown before the button, not after it is pressed. The submit guard
            refuses a poor reading, and finding that out at the last step -- work
            done, possibly off-site already -- is the wrong moment to learn it. */}
        <LocationStatus blocker={locationBlocker()} accuracy={accuracy} />

        <div className="flex gap-3 pt-2">
          <Button variant="outline" onClick={() => setStep(3)} className="flex-1 h-14 text-base">
            <ArrowLeft className="w-5 h-5 mr-2" /> Back
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={submitting || !beforePhoto || !afterPhoto} 
            className="flex-1 h-14 text-base"
          >
            {submitting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Check className="w-5 h-5 mr-2" /> Submit
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>,
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">New Submission</h1>
      {/* Progress bar */}
      <div className="flex gap-1">
        {STEP_LABELS.map((label, i) => (
          <div key={i} className="flex-1 space-y-1">
            <div className={`h-1.5 rounded-full transition-colors ${i <= step ? 'bg-primary' : 'bg-muted'}`} />
            <p className={`text-[10px] text-center truncate ${i <= step ? 'text-primary font-medium' : 'text-muted-foreground'}`}>
              {label}
            </p>
          </div>
        ))}
      </div>
      {steps[step]}
    </div>
  );
};

export default FieldWorkerSubmit;
