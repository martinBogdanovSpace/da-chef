import { requireUser } from "@/lib/session";
import { getDictionary } from "@/lib/i18n/server";
import { SignOutButton } from "@/components/SignOutButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export default async function ProfilePage() {
  const user = await requireUser();
  const t = await getDictionary();

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.profile.title}</h1>
      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <p className="text-sm font-medium text-muted">{t.auth.name}</p>
        <p className="text-base text-ink">{user.name || "—"}</p>
        <p className="mt-4 text-sm font-medium text-muted">{t.auth.email}</p>
        <p className="text-base text-ink">{user.email}</p>
      </div>
      <div className="mt-6">
        <p className="text-sm font-medium text-muted">{t.profile.language}</p>
        <div className="mt-2">
          <LanguageSwitcher />
        </div>
      </div>
      <div className="mt-8">
        <SignOutButton />
      </div>
    </div>
  );
}
