import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { resolvePhotoUrl } from '@/lib/photo-urls';

export interface Profile {
  fullName: string;
  phone: string;
  /** The stored storage path. Signed URLs expire, so the path is what persists. */
  avatarPath: string | null;
  /** A signed, displayable URL for the avatar, or null when none is set. */
  avatarUrl: string | null;
  /** Up to two letters, for the fallback when there is no photo. */
  initials: string;
}

export const profileKey = (userId: string | undefined) => ['profile', userId] as const;

/**
 * The signed-in worker's profile.
 *
 * Previously the header and the profile page each fetched this independently and
 * kept it in their own component state. Uploading a new photo updated the profile
 * page's copy and the database, and told the header nothing -- so the old avatar
 * stayed in the header until the user changed, which in practice meant signing
 * out and back in.
 *
 * One key, shared. The page that changes the photo invalidates it, and every
 * consumer refetches. Same reasoning as the active-project query: the app knows
 * when this value changes, so it can say so rather than leaving other screens to
 * notice by accident.
 *
 * Signing happens here so a consumer never has to remember to do it -- forgetting
 * that in the header is what made an uploaded photo render as initials, which
 * looks identical to having no photo at all. The signed URL is cached alongside
 * the data and lives an hour, comfortably longer than the five-minute staleTime,
 * so it is always re-derived well before it expires.
 */
export function useProfile() {
  const { user } = useAuth();

  const query = useQuery({
    queryKey: profileKey(user?.id),
    enabled: !!user,
    queryFn: async ({ signal }): Promise<Profile> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, phone, avatar_url')
        .eq('user_id', user!.id)
        .abortSignal(signal)
        // maybeSingle, not single: a worker with no profile row yet is a normal
        // state, not an error worth throwing over.
        .maybeSingle();

      if (error) throw error;

      const fullName = data?.full_name ?? '';
      return {
        fullName,
        phone: data?.phone ?? '',
        avatarPath: data?.avatar_url ?? null,
        avatarUrl: await resolvePhotoUrl(data?.avatar_url ?? null),
        initials: fullName
          .split(' ')
          .filter(Boolean)
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2),
      };
    },
  });

  return {
    profile: query.data ?? null,
    loading: query.isPending,
    error: query.error,
  };
}
