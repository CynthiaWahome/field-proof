import {
  LayoutDashboard, Users, FileText, ClipboardCheck,
  BarChart3, AlertTriangle, LogOut, FolderOpen
} from 'lucide-react';
import { NavLink as RouterNavLink, useLocation } from 'react-router-dom';
import { useAuth, AppRole } from '@/lib/auth';
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarFooter, useSidebar,
} from '@/components/ui/sidebar';

interface NavItem {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: AppRole[];
}

const navItems: NavItem[] = [
  { title: 'Dashboard', url: '/dashboard', icon: LayoutDashboard, roles: ['admin', 'supervisor', 'manager'] },
  { title: 'Projects', url: '/dashboard/projects', icon: FolderOpen, roles: ['admin'] },
  { title: 'FieldWorkers', url: '/dashboard/field_workers', icon: Users, roles: ['admin', 'supervisor', 'manager'] },
  { title: 'Submissions', url: '/dashboard/submissions', icon: ClipboardCheck, roles: ['admin', 'supervisor', 'manager'] },
  { title: 'Reports', url: '/dashboard/reports', icon: BarChart3, roles: ['admin', 'supervisor', 'manager'] },
  { title: 'Supervisor Approvals', url: '/dashboard/approvals/supervisor', icon: FileText, roles: ['supervisor'] },
  { title: 'Manager Approvals', url: '/dashboard/approvals/manager', icon: FileText, roles: ['manager'] },
  { title: 'Flags', url: '/dashboard/flags', icon: AlertTriangle, roles: ['admin', 'supervisor'] },
];

const AppSidebar = () => {
  const { role, signOut } = useAuth();
  const { state } = useSidebar();
  const collapsed = state === 'collapsed';
  const location = useLocation();

  const filteredItems = navItems.filter((item) => role && item.roles.includes(role));

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs font-bold uppercase tracking-wider">
            {!collapsed && 'BrandTrack'}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {filteredItems.map((item) => {
                const isActive = location.pathname === item.url;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild>
                      <RouterNavLink
                        to={item.url}
                        className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                          isActive ? 'bg-accent text-accent-foreground font-medium' : 'hover:bg-muted'
                        }`}
                      >
                        <item.icon className="w-5 h-5 shrink-0" />
                        {!collapsed && <span>{item.title}</span>}
                      </RouterNavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={signOut} className="text-muted-foreground hover:text-destructive">
              <LogOut className="w-5 h-5 shrink-0" />
              {!collapsed && <span>Sign Out</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
};

export default AppSidebar;
