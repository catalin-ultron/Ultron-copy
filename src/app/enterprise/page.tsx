import { Suspense } from 'react'
import { martianMono } from '@/app/fonts/martian-mono'
import { FooterCTA } from '@/app/(home)/components/footer/footer-cta'
import {
  Collaboration,
  Enterprise,
  Features,
  Pricing,
  StructuredData,
  Templates,
} from '@/app/(home)/components'
import Hero from '@/app/(home)/components/hero/hero'

export const revalidate = 3600

export default function Page() {
  return (
    <div className={`${martianMono.variable} min-h-screen bg-[var(--landing-bg)]`}>
      <StructuredData />
      <Hero />
      <main>
        <Templates />
        <Features />
        <Collaboration />
        <Enterprise />
        <Pricing />
        <FooterCTA />
      </main>
    </div>
  )
}
