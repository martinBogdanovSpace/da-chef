import { requireUser } from "@/lib/session";
import { BottomNav } from "@/components/BottomNav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <main className="flex-1 pb-24">{children}</main>
      <BottomNav />
    </div>
  );
}
