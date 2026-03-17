import { z } from 'zod';

// ---- Shared field schemas ----

/** Kenyan phone: 07xx, 01xx, +254xxx, or empty */
const phoneRegex = /^(\+?254|0)[17]\d{8}$/;

export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, '')) // strip spaces/dashes
  .refine((v) => v === '' || phoneRegex.test(v), {
    message: 'Enter a valid Kenyan phone number (e.g. 0712 345 678)',
  });

export const requiredName = (label: string, max = 100) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be under ${max} characters`);

export const optionalName = (label: string, max = 100) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be under ${max} characters`)
    .optional()
    .or(z.literal(''));

export const positiveDimension = (label: string) =>
  z
    .number({ invalid_type_error: `${label} must be a number` })
    .positive(`${label} must be greater than 0`)
    .max(9999, `${label} seems too large — max 9,999 ft`);

export const positiveAmount = z
  .number({ invalid_type_error: 'Amount must be a number' })
  .positive('Amount must be greater than 0')
  .max(99_999_999, 'Amount exceeds maximum allowed');

// ---- Photo validation ----

const MAX_PHOTO_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

export function validatePhoto(file: File): string | null {
  if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
    return 'Only JPEG, PNG, or WebP photos are allowed';
  }
  if (file.size > MAX_PHOTO_SIZE) {
    return `Photo must be under ${MAX_PHOTO_SIZE / 1024 / 1024}MB`;
  }
  return null; // valid
}

// ---- Composite schemas ----

export const submissionSchema = z.object({
  shopName: requiredName('Shop name', 150),
  shopPhone: phoneSchema,
  locationName: requiredName('Location', 200),
  length: positiveDimension('Length'),
  height: positiveDimension('Height'),
});

export const projectSchema = z.object({
  name: requiredName('Project name', 100),
  county: requiredName('County', 100),
  subcounty: optionalName('Subcounty', 100),
  ward: optionalName('Ward', 100),
  siteName: optionalName('Site name', 150),
  seName: optionalName('Supervisor name', 100),
  zsmName: optionalName('Manager name', 100),
});

export const profileSchema = z.object({
  fullName: requiredName('Full name', 100),
  phone: phoneSchema,
});

export const budgetEntrySchema = z.object({
  description: requiredName('Description', 200),
  amount: positiveAmount,
  entryDate: z.string().min(1, 'Date is required'),
});

// ---- Helper to collect first error per field ----
export function getFieldErrors(result: z.SafeParseReturnType<any, any>): Record<string, string> {
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.');
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}
