import { requireUser } from "@/lib/session";
import { BottomNav, SideNav } from "@/components/BottomNav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();

  return (
    <div className="flex min-h-screen bg-cream">
      <SideNav />
      <main className="min-w-0 flex-1 pb-24 md:pb-10">{children}</main>
      <BottomNav />
    </div>
  );
}
