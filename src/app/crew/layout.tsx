import { requireUser } from "@/lib/auth";
import { CrewNav } from "@/components/CrewNav";
import { resolveExpiredOverrides } from "@/lib/overrides";

export default async function CrewLayout({ children }: { children: React.ReactNode }) {
  await requireUser(["lead", "crew"]);
  await resolveExpiredOverrides();
  return (
    <div className="min-h-dvh bg-panel">
      <div className="max-w-xl mx-auto px-4 pt-4 pb-28">{children}</div>
      <CrewNav />
    </div>
  );
}
