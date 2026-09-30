import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { LogOut, ChevronLeft, UserCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import BottomNav from '@/components/BottomNav';

import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/integrations/supabase/client';
import { resolvePhotoUrl } from '@/lib/photo-urls';

const FieldWorkerLayout = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [initials, setInitials] = useState('');

  const isHome = location.pathname === '/field_worker';

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('full_name, avatar_url')
        .eq('user_id', user.id)
        .single();

      if (data) {
        // Signed, not raw. The photos bucket went private in #58, so an unsigned
        // path cannot load -- AvatarImage then failed quietly and fell through to
        // the initials, which looks identical to having no photo set. The profile
        // page resolves it the same way; this header was missed.
        setAvatarUrl(await resolvePhotoUrl(data.avatar_url));
        const names = (data.full_name || '').split(' ');
        setInitials(names.map((n: string) => n[0]).join('').toUpperCase().slice(0, 2));
      }
    };
    load();
  }, [user]);

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <div className="page-container py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {!isHome && (
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 -ml-2 w-10 h-10"
                onClick={() => navigate(-1)}
              >
                <ChevronLeft className="w-7 h-7" />
              </Button>
            )}
            <div
              className="flex items-center gap-2.5 cursor-pointer"
              onClick={() => navigate('/field_worker/profile')}
            >
              <Avatar className="w-11 h-11 border-2 border-primary/20 shadow-sm">
                <AvatarImage src={avatarUrl || undefined} className="object-cover" />
                <AvatarFallback className="bg-primary/5 text-primary text-xs font-bold">
                  {initials || <UserCircle className="w-7 h-7 text-primary/40" />}
                </AvatarFallback>
              </Avatar>
            </div>
          </div>
          <div className="flex items-center gap-2">

            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="page-container py-4">
        <Outlet />
      </div>

      <BottomNav />
    </div>
  );
};

export default FieldWorkerLayout;
