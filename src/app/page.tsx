import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";

export default function Page() {
  return (
    <div className="min-h-screen bg-[var(--landing-bg)]">
      <Navbar />
      <Hero />
    </div>
  );
}
