import { MAINTENANCE_MODE } from "@/lib/constants";

export default function MaintenanceBanner() {
  if (!MAINTENANCE_MODE) return null;

  return (
    <div className="w-full bg-amber-400 text-amber-950 text-xs font-medium text-center py-2 px-4 leading-snug">
      🔧 Ultron is undergoing scheduled maintenance. Agents may be temporarily unavailable. We&apos;ll be back shortly.
    </div>
  );
}
