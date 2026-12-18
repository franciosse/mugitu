import { Suspense } from "react";
import { BottomNav, BottomNavFallback } from "@/components/bottom-nav";
import { OfflineSync } from "@/components/offline-sync";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-6 pb-28">{children}</main>
      <Suspense fallback={<BottomNavFallback />}>
        <BottomNav />
      </Suspense>
      <OfflineSync />
    </div>
  );
}
