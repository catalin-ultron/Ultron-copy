"use client";

import dynamic from "next/dynamic";

const UltronHeroCanvas = dynamic(
  () => import("@/components/landing/UltronHeroCanvas"),
  { ssr: false }
);

export default function AuthPageBackground() {
  return (
    <div className="absolute inset-0">
      <UltronHeroCanvas />
    </div>
  );
}
