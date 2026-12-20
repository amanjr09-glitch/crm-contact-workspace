import {
  Building2,
  CircleHelp,
  Handshake,
  History,
  LayoutDashboard,
  ListTodo,
  Settings,
  Users,
} from 'lucide-react';
import { Link, useMatch } from 'react-router';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar';
import { notInDemo } from '../lib/demo';

/** Menu items shown for layout only. Clicking one says it is not part of this demo. */
const PLACEHOLDERS = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Companies', icon: Building2 },
  { label: 'Deals', icon: Handshake },
  { label: 'Tasks', icon: ListTodo },
];

/**
 * The left panel, built from shadcn/ui's Sidebar. Contacts and Activity are real; the other items
 * are placeholders. It collapses to icons, and on a phone it
 * becomes a drawer opened from the header.
 */
export function AppSidebar() {
  const onActivity = useMatch('/activity') !== null;
  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/">
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground"
                  aria-hidden="true"
                >
                  C
                </span>
                <span className="grid leading-tight">
                  <span className="font-semibold">Contact Workspace</span>
                  <span className="text-xs text-muted-foreground">CRM</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="Dashboard" onClick={() => notInDemo('Dashboard')}>
                  <LayoutDashboard />
                  <span>Dashboard</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={!onActivity} tooltip="Contacts">
                  <Link to="/">
                    <Users />
                    <span>Contacts</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={onActivity} tooltip="Activity">
                  <Link to="/activity">
                    <History />
                    <span>Activity</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {PLACEHOLDERS.slice(1).map(({ label, icon: Icon }) => (
                <SidebarMenuItem key={label}>
                  <SidebarMenuButton tooltip={label} onClick={() => notInDemo(label)}>
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Settings" onClick={() => notInDemo('Settings')}>
              <Settings />
              <span>Settings</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Help" onClick={() => notInDemo('Help')}>
              <CircleHelp />
              <span>Help</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
