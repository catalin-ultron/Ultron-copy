import { lazy, Suspense } from 'react'
import { TrackedLink } from '@/components/analytics/TrackedLink'

const ChatInterface = lazy(() => import('@/components/landing/ChatInterface'))

export default function Hero() {
  return (
    <section
      id='hero'
      aria-labelledby='hero-heading'
      className='relative overflow-hidden bg-[var(--landing-bg)] h-screen h-[100dvh]'
    >
      <nav className='fixed inset-x-0 top-0 z-50 flex h-[56px] items-center justify-between px-5 text-sm text-white lg:px-20 bg-[var(--landing-bg)]/80 backdrop-blur-sm'>
        <a href='/' aria-label='Ultron home'>
          <img src='/newlogo.png' alt='Ultron' width={36} height={36} className='h-[36px] w-[36px] rounded-md' />
        </a>
        <TrackedLink
          href='https://app.51ultron.com/login'
          external
          location='hero_navbar'
          label='Try Ultron'
          className='inline-flex h-[36px] items-center rounded-full border border-white/60 px-5 font-season text-[12px] font-medium uppercase tracking-[0.15em] text-white transition-colors hover:bg-white/10'
        >
          Try Ultron
        </TrackedLink>
      </nav>
      <p className='sr-only'>
        Ultron is the AI workforce platform that helps companies hire AI employees, set GTM goals,
        and scale results without scaling headcount. Five AI agents run in parallel, covering
        research, outreach, content, operations, and intelligence. 250 plus integrations, 35 plus
        specialized skills, and a memory system that gets smarter every run.
      </p>

      <div className='absolute inset-x-0 top-[88px] lg:top-[140px] z-10 flex flex-col items-center gap-3 px-5'>
        <h1
          id='hero-heading'
          className='text-balance text-center font-[430] font-season text-[32px] text-white leading-[105%] tracking-[-0.02em] sm:text-[48px] lg:text-[64px]'
        >
          Hire AI Employees.
          <br />
          Scale GTM without scaling headcount.
        </h1>
        <p className='max-w-[560px] text-balance text-center font-[430] font-season text-[color-mix(in_srgb,var(--landing-text-subtle)_60%,transparent)] text-sm leading-[145%] tracking-[0.02em] sm:text-base lg:text-lg'>
          Your team is buried in tasks humans should not be doing anymore.
          <span className='hidden lg:inline'>
            {' '}Delegate 50% of GTM work to AI Agents within 6 months.
          </span>
        </p>
      </div>

      <div className='absolute inset-x-0 z-10 mx-auto w-[92vw] sm:w-[78.9vw] max-w-[1116px] px-4 sm:px-[1.4vw] top-[58%] sm:top-auto sm:bottom-20'>
        <Suspense fallback={<div className='aspect-[1116/549] w-full rounded bg-[var(--landing-bg)]' />}>
          <ChatInterface />
        </Suspense>
      </div>
    </section>
  )
}
