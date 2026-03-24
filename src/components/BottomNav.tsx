import { NavLink, useLocation } from 'react-router-dom';
import { Home, PlusSquare, FileText, User, Calculator } from 'lucide-react';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

const baseNavItems = [
  { to: '/field_worker', icon: Home, label: 'Projects' },
  { to: 'DYNAMIC_SUBMIT', icon: PlusSquare, label: 'New Entry' },
  { to: '/field_worker/report', icon: FileText, label: 'Report' },
  { to: '/field_worker/budget', icon: Calculator, label: 'Budget' },
  { to: '/field_worker/profile', icon: User, label: 'Profile' },
];

const BottomNav = () => {
  const location = useLocation();
  const { user } = useAuth();
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const fetchActiveProject = async () => {
      const { data } = await supabase
        .from('field_worker_projects')
        .select('id')
        .eq('field_worker_id', user.id)
        .eq('is_active', true)
        .maybeSingle();
      setActiveProjectId(data?.id || null);
    };
    fetchActiveProject();
    
    const interval = setInterval(fetchActiveProject, 3000);
    return () => clearInterval(interval);
  }, [user]);

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-card border-t z-50 safe-area-bottom">
      <div className="flex justify-around items-center max-w-lg mx-auto">
        {baseNavItems.map((item) => {
          let targetPath = item.to;
          if (item.to === 'DYNAMIC_SUBMIT') {
            targetPath = activeProjectId ? `/field_worker/projects/${activeProjectId}/submit` : '/field_worker';
          }

          const isActive = targetPath === '/field_worker'
            ? location.pathname === '/field_worker'
            : location.pathname.startsWith(targetPath) && targetPath !== '/field_worker';

          return (
            <NavLink
              key={item.label}
              to={targetPath}
              className={`bottom-nav-item flex-1 ${isActive ? 'bottom-nav-item-active' : 'bottom-nav-item-inactive'} ${item.to === 'DYNAMIC_SUBMIT' && !activeProjectId ? 'opacity-50 pointer-events-none' : ''}`}
            >
              <item.icon className="w-6 h-6" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNav;
