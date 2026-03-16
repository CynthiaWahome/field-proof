import { describe, it, expect } from 'vitest';

const baseUrl = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const tableRoutes = [
  'projects',
  'regions',
  'allocations',
  'submissions',
  'weekly_reports',
  'report_flags',
  'profiles',
  'user_roles',
];

describe('Backend API smoke checks', () => {
  it('auth service health endpoint responds without server error', async () => {
    const response = await fetch(`${baseUrl}/auth/v1/health`);
    expect(response.status).toBeLessThan(500);
  }, 20000);

  it.each(tableRoutes)('REST endpoint for %s responds without 500', async (table) => {
    const response = await fetch(`${baseUrl}/rest/v1/${table}?select=id&limit=1`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
    });

    expect(response.status).toBeLessThan(500);
  }, 20000);
});
