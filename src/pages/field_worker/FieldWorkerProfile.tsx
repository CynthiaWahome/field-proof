import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2, Camera, Save, UserCircle } from 'lucide-react';
import { toast } from 'sonner';
import { profileSchema, getFieldErrors, validatePhoto } from '@/lib/validation';
import { AVATAR_SIZE_LIMIT } from '@/lib/constants';
import { uploadPhoto } from '@/lib/sync';
import { resolvePhotoUrl } from '@/lib/photo-urls';
import { useQueryClient } from '@tanstack/react-query';
import { profileKey } from '@/hooks/use-profile';

const FieldWorkerProfile = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) return;
    setEmail(user.email || '');

    const load = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('full_name, phone, avatar_url')
        .eq('user_id', user.id)
        .single();

      if (data) {
        setFullName(data.full_name || '');
        setPhone(data.phone || '');
        // avatar_url holds a storage path (or a legacy public URL); both
        // normalise through the resolver.
        setAvatarUrl(await resolvePhotoUrl(data.avatar_url));
      }
      setLoading(false);
    };
    load();
  }, [user]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const photoError = validatePhoto(file);
    if (photoError) {
      toast.error(photoError);
      return;
    }

    if (file.size > AVATAR_SIZE_LIMIT) {
      toast.error(`Photo must be under ${AVATAR_SIZE_LIMIT / (1024 * 1024)}MB`);
      return;
    }

    setUploading(true);
    try {
      // Goes through the upload-photo Edge Function like every other write.
      // The bucket is private as of 20240325000009 and grants no INSERT to
      // authenticated users, so a direct upload here would be rejected by RLS.
      const ext = file.name.split('.').pop();
      const { path } = await uploadPhoto(file, `avatar.${ext}`);

      // Store the storage path, not a URL. Signed URLs expire, so persisting
      // one would leave a dead image on the profile.
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: path })
        .eq('user_id', user.id);

      if (updateError) throw updateError;

      setAvatarUrl(await resolvePhotoUrl(path));

      // Tell everything else that reads this profile. Updating local state here
      // left the header showing the previous photo until the user changed --
      // in practice, until sign-out and back in.
      // Cancelled first. If the header's initial fetch is still in flight, the
      // invalidation reuses it rather than starting a new one -- and that
      // in-flight request was sent before this write, so its response would land
      // afterwards and put the old profile back. Cancelling forces a fresh read.
      await queryClient.cancelQueries({ queryKey: profileKey(user.id) });
      await queryClient.invalidateQueries({ queryKey: profileKey(user.id) });

      toast.success('Photo updated!');
    } catch (err) {
      toast.error((err as { message?: string })?.message ?? 'Failed to upload photo');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;

    const result = profileSchema.safeParse({ fullName, phone });
    if (!result.success) {
      setFormErrors(getFieldErrors(result));
      toast.error('Please fix validation errors');
      return;
    }
    setFormErrors({});

    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: result.data.fullName,
          phone: result.data.phone || null,
        })
        .eq('user_id', user.id);

      if (error) throw error;

      // The name drives the header's initials, so this changes shared state too.
      await queryClient.cancelQueries({ queryKey: profileKey(user.id) });
      await queryClient.invalidateQueries({ queryKey: profileKey(user.id) });

      toast.success('Profile saved!');
    } catch (err) {
      toast.error((err as { message?: string })?.message ?? 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const initials = fullName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Profile</h1>

      <Card>
        <CardContent className="p-6 space-y-6">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <Avatar className="w-32 h-32 border-4 border-primary/10 shadow-md">
                <AvatarImage src={avatarUrl || undefined} alt={fullName} className="object-cover" />
                <AvatarFallback className="text-4xl bg-primary/5 text-primary">
                  {initials || <UserCircle className="w-16 h-16 text-primary/30" />}
                </AvatarFallback>
              </Avatar>

              <label
                className="absolute bottom-1 right-1 bg-primary text-primary-foreground rounded-full p-2.5 cursor-pointer hover:opacity-90 transition-opacity shadow-lg"
              >
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Camera className="w-5 h-5" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarUpload}
                  disabled={uploading}
                />
              </label>
            </div>
            <p className="text-xs text-muted-foreground">Tap camera to change photo</p>
          </div>

          {/* Fields */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Full Name *</Label>
              <Input
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); setFormErrors((p) => ({ ...p, fullName: '' })); }}
                placeholder="Your full name"
                className={`h-12 ${formErrors.fullName ? 'border-destructive' : ''}`}
                maxLength={100}
              />
              {formErrors.fullName && <p className="text-xs text-destructive">{formErrors.fullName}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setFormErrors((p) => ({ ...p, phone: '' })); }}
                placeholder="e.g. 0712 345 678"
                className={`h-12 ${formErrors.phone ? 'border-destructive' : ''}`}
                type="tel"
                inputMode="tel"
                maxLength={15}
              />
              {formErrors.phone && <p className="text-xs text-destructive">{formErrors.phone}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                value={email}
                disabled
                className="h-12 bg-muted"
              />
              <p className="text-[10px] text-muted-foreground">Email cannot be changed</p>
            </div>
          </div>

          <Button
            onClick={handleSave}
            disabled={saving || !fullName.trim()}
            className="w-full h-12"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Save className="w-4 h-4 mr-1.5" />}
            Save Profile
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default FieldWorkerProfile;
