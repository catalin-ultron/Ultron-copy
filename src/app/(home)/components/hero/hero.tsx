import { lazy, Suspense } from 'react'

const ChatInterface = lazy(() => import('@/components/landing/ChatInterface'))

export default function Hero() {
  return (
    <section
      id='hero'
      aria-labelledby='hero-heading'
      className='relative flex flex-col items-center overflow-hidden bg-[var(--landing-bg)] pt-[60px] pb-10 lg:pt-[100px] min-h-svh'
    >
      <nav className='fixed inset-x-0 top-0 z-50 flex h-[56px] items-center justify-between px-5 text-sm text-white lg:px-20 bg-[var(--landing-bg)]/80 backdrop-blur-sm'>
        <a href='/' aria-label='Ultron home'>
          <img src='/newlogo.png' alt='Ultron' width={36} height={36} className='h-[36px] w-[36px] rounded-md' />
        </a>
        <a
          href='/login'
          className='inline-flex h-[36px] items-center rounded-full border border-white/60 px-5 font-season text-[12px] font-medium uppercase tracking-[0.15em] text-white transition-colors hover:bg-white/10'
        >
          Try Ultron
        </a>
      </nav>
      <p className='sr-only'>
        Ultron is the AI workforce platform that helps companies hire AI employees, set GTM goals,
        and scale results without scaling headcount. Five AI agents run in parallel, covering
        research, outreach, content, operations, and intelligence. 250 plus integrations, 35 plus
        specialized skills, and a memory system that gets smarter every run.
      </p>

      <div className='relative z-10 flex flex-col items-center gap-3'>
        <h1
          id='hero-heading'
          className='text-balance text-center font-[430] font-season text-[36px] text-white leading-[105%] tracking-[-0.02em] sm:text-[48px] lg:text-[64px]'
        >
          Hire AI Employees.
          <br />
          Scale GTM without scaling headcount.
        </h1>
        <p className='max-w-[560px] text-balance text-center font-[430] font-season text-[color-mix(in_srgb,var(--landing-text-subtle)_60%,transparent)] text-base leading-[145%] tracking-[0.02em] lg:text-lg'>
          Your team is buried in tasks humans should not be doing anymore.
          <span className='hidden lg:inline'>
            {' '}Delegate 50% of GTM work to AI Agents within 6 months.
          </span>
        </p>
      </div>

      <div className='relative z-10 mx-auto mt-[3.2vw] w-[78.9vw] px-[1.4vw]'>
        <Suspense fallback={<div className='aspect-[1116/549] w-full rounded bg-[var(--landing-bg)]' />}>
          <ChatInterface />
        </Suspense>
      </div>
    </section>
  )
}
