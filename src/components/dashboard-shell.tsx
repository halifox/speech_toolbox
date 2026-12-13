import { useEffect, useState, type CSSProperties, type PropsWithChildren } from "react";
import { ActivityIcon, AudioLinesIcon, FileTextIcon, FolderOpenIcon, ShieldCheckIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";

const sections = [
  { href: "#source", label: "转写设置", icon: FolderOpenIcon },
  { href: "#status", label: "处理状态", icon: ActivityIcon },
  { href: "#result", label: "转写结果", icon: FileTextIcon },
];

function WorkspaceSidebar() {
  const { isMobile, setOpenMobile, state } = useSidebar();
  const [active, setActive] = useState(() => window.location.hash || "#source");

  useEffect(() => {
    function syncLocation() {
      setActive(window.location.hash || "#source");
    }
    window.addEventListener("hashchange", syncLocation);
    return () => window.removeEventListener("hashchange", syncLocation);
  }, []);

  return (
    <Sidebar variant="inset" collapsible="offcanvas" inert={!isMobile && state === "collapsed"}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<a href="#source" />} onClick={() => setOpenMobile(false)}>
              <AudioLinesIcon aria-hidden />
              <span>转文字</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>工作区</SidebarGroupLabel>
          <SidebarGroupContent>
            <nav aria-label="转写工作区">
              <SidebarMenu>
                {sections.map(({ href, label, icon: Icon }) => (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton
                      render={<a href={href} />}
                      isActive={active === href}
                      aria-current={active === href ? "location" : undefined}
                      onClick={() => setOpenMobile(false)}
                    >
                      <Icon aria-hidden />
                      <span>{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

export function DashboardShell({ children }: PropsWithChildren) {
  return (
    <SidebarProvider
      style={{
        "--sidebar-width": "calc(var(--spacing) * 72)",
        "--header-height": "calc(var(--spacing) * 12)",
      } as CSSProperties}
    >
      <WorkspaceSidebar />
      <SidebarInset>
        <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
          <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
            <SidebarTrigger className="-ml-1" aria-label="切换侧栏" />
            <Separator orientation="vertical" className="mx-2 h-4 data-vertical:self-auto" />
            <h1 className="text-base font-medium">音视频转文字</h1>
            <Badge variant="outline" className="ml-auto">
              <ShieldCheckIcon data-icon="inline-start" aria-hidden /> 设备本地处理
            </Badge>
          </div>
        </header>
        <div className="flex flex-1 flex-col">
          <div className="@container/main flex flex-1 flex-col gap-2">
            <div className="flex flex-col gap-4 px-4 py-4 md:gap-6 md:py-6 lg:px-6">
              {children}
            </div>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
