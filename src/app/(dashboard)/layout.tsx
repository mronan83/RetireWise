import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { SidebarNav } from "@/components/dashboard/sidebar-nav";
import { DashboardHeader } from "@/components/dashboard/header";
import { ChatPanel } from "@/components/ai/chat-panel";
import { DemoBanner } from "@/components/dashboard/demo-banner";
import { PullToRefresh } from "@/components/app/app-refresh";
import { PageTransition } from "@/components/app/page-transition";
import { TabBar } from "@/components/app/tab-bar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const isDemo = cookieStore.get("demo")?.value === "1";
  const user = isDemo ? null : await currentUser();

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex flex-1">
        <aside className="hidden w-64 shrink-0 border-r bg-card lg:block">
          <div className="sticky top-0 h-dvh overflow-y-auto">
            <SidebarNav />
          </div>
        </aside>
        {/* What stands back while a sheet is open on a phone (ADR-038). A
            transform re-anchors anything fixed inside it, so the tab bar and
            the assistant's button stay outside. */}
        <div data-slot="app-page" className="flex min-w-0 flex-1 flex-col">
          <DashboardHeader isDemo={isDemo} email={user?.email ?? null} />
          {/* Below the bar, which owns the space under the phone's clock. */}
          {isDemo && <DemoBanner />}
          {/* `clip` rather than `hidden`: both stop sideways overflow, but `hidden`
              makes this a scroll container, and `position: sticky` inside a scroll
              container anchors to that container instead of the viewport — so
              anything meant to stay on screen silently scrolls away. */}
          <main className="clears-tab-bar flex-1 overflow-x-clip p-3 sm:p-4 lg:p-6">
            <PullToRefresh>
              <PageTransition>{children}</PageTransition>
            </PullToRefresh>
          </main>
        </div>
        {!isDemo && <ChatPanel />}
      </div>
      <TabBar />
    </div>
  );
}
