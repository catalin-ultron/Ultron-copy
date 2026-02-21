"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Redirects old /dashboard/mission-control to the new Command Center at /dashboard
export default function MissionControlRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);
  return null;
}
