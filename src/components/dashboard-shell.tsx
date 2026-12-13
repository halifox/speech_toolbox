import { type CSSProperties, type PropsWithChildren } from "react";
import { AudioLinesIcon, ShieldCheckIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar, SidebarContent,
  SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";

function WorkspaceSidebar() {
  const { isMobile, setOpenMobile, state } = useSidebar();

  return (
    <Sidebar variant="inset" collapsible="offcanvas" inert={!isMobile && state === "collapsed"}>
      <SidebarContent>
        <nav aria-label="转写工作区">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" isActive render={<a href="#workspace" />} onClick={() => setOpenMobile(false)}>
                <AudioLinesIcon aria-hidden />
                <span>转写工作台</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </nav>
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
