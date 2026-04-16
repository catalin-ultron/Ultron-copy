import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";

export default function Page() {
  // h-screen + overflow-hidden locks the page to a single viewport — no
  // up/down scroll. Navbar is h-[52px], Hero flex-1 fills the rest.
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--landing-bg)]">
      <Navbar />
      <div className="flex-1 overflow-hidden">
        <Hero />
      </div>
    </div>
  );
}
