// Middleware handles all redirects for / → /dashboard or /onboarding or /login
// This page only renders briefly while the middleware redirect happens.
export default function Home() {
  return (
    <div className="min-h-screen bg-[#000000] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-[#DA4E24] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
