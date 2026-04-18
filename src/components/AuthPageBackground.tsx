"use client";

import dynamic from "next/dynamic";

const UltronHeroCanvas = dynamic(
  () => import("@/components/landing/UltronHeroCanvas"),
  { ssr: false }
);

export default function AuthPageBackground() {
  return (
    <>
      <div
        className="absolute inset-0"
        style={{ "--landing-bg": "#0A0A0A" } as React.CSSProperties}
      >
        <UltronHeroCanvas />
      </div>
      <div className="absolute inset-0 bg-black/50" />
    </>
  );
}
