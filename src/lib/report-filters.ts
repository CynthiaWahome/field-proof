// Filter data for the reports screen.
//
// Extracted from ReportsPage because that component held six supabase.from()
// call sites, and resolving the generated Database generic that many times in
// one file exhausted TypeScript's instantiation budget -- tsc gave up with
// TS2589 ("type instantiation is excessively deep") on two of them. Explicit
// return types here mean the component sees plain shapes instead of deep
// builder generics.
//
// It is also where this code belonged: report-data.ts already owns the report's
// own queries, and a screen should not be a data layer.

import { supabase } from '@/integrations/supabase/client';

export interface RegionOption {
  id: string;
  name: string;
}

export interface AllocationOption {
  id: string;
  field_worker_id: string;
  field_worker_name: string;
}

export async function fetchRegions(projectId: string): Promise<RegionOption[]> {
  const { data } = await supabase
    .from('regions')
    .select('id, name')
    .eq('project_id', projectId);
  // Built field by field rather than returned directly. Handing the inferred
  // row type straight to the Promise<RegionOption[]> annotation makes TypeScript
  // relate two deep generic types and give up with TS2589; constructing the
  // shape keeps that comparison shallow.
  return (data ?? []).map((r) => ({ id: r.id, name: r.name }));
}

export async function fetchAllocations(regionId: string): Promise<AllocationOption[]> {
  // This used to try an embedded join first --
  //   profiles!allocations_field_worker_id_fkey(full_name)
  // -- and fall back to two queries when it failed. It failed every time:
  //
  //   PGRST200: Searched for a foreign key relationship between 'allocations'
  //   and 'profiles' using the hint 'allocations_field_worker_id_fkey' in the
  //   schema 'public', but no matches were found.
  //
  // There is no such relationship to find. allocations.field_worker_id
  // references auth.users(id), while profiles is keyed by its own user_id
  // column, so PostgREST has no foreign key to traverse between the two. Every
  // region change spent a guaranteed-failing round trip before doing the work
  // that actually succeeded, and the generated type for that failing embed --
  // SelectQueryError<"could not find the relation..."> -- was also what pushed
  // this file past TypeScript's instantiation limit.
  //
  // The fallback was the real implementation. It is now the only one.
  const { data: allocations } = await supabase
    .from('allocations')
    .select('id, field_worker_id')
    .eq('region_id', regionId);

  if (!allocations?.length) return [];

  const workerIds = [...new Set(allocations.map((a) => a.field_worker_id))];
  const { data: profiles } = await supabase
    .from('profiles')
    .select('user_id, full_name')
    .in('user_id', workerIds);

  const names = new Map<string, string | null>(
    (profiles ?? []).map((p) => [p.user_id, p.full_name]),
  );
  return allocations.map((a) => ({
    id: a.id,
    field_worker_id: a.field_worker_id,
    field_worker_name: names.get(a.field_worker_id) || 'Unknown',
  }));
}
