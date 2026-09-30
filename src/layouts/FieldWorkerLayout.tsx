import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { LogOut, ChevronLeft, UserCircle } from 'lucide-react';
import BottomNav from '@/components/BottomNav';

import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/hooks/use-profile';

const FieldWorkerLayout = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isHome = location.pathname === '/field_worker';

  // Was its own fetch into its own state, re-running only when `user` changed --
  // so a photo uploaded on the profile page did not appear here until sign-out
  // and back in. Shares the query now, and the upload invalidates it.
  const { profile } = useProfile();
  const avatarUrl = profile?.avatarUrl ?? null;
  const initials = profile?.initials ?? '';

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
