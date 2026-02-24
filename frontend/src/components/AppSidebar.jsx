import { Link, useLocation } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { FileText, Inbox as InboxIcon, Settings, Workflow, List } from "lucide-react";

const navItems = [
  { to: "/", label: "Raise Request", icon: FileText },
  { to: "/inbox", label: "Inbox", icon: InboxIcon },
  { to: "/requests", label: "All Requests", icon: List },
  { to: "/admin/service", label: "Service Builder", icon: Settings },
  { to: "/admin/workflow", label: "Workflow Builder", icon: Workflow },
];

export function AppSidebar() {
  const location = useLocation();

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex h-10 items-center gap-2 px-2">
          <span className="font-semibold text-sidebar-foreground group-data-[collapsible=icon]:hidden">
            Workflow Demo
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="group-data-[collapsible=icon]:hidden">Navigation</SidebarGroupLabel>
          <SidebarMenu>
            {navItems.map((item) => (
              <SidebarMenuItem key={item.to}>
                <SidebarMenuButton asChild isActive={location.pathname === item.to} tooltip={item.label}>
                  <Link to={item.to} className="flex items-center gap-2">
                    <item.icon className="size-4 shrink-0" />
                    <span className="group-data-[collapsible=icon]:hidden">{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
