"use client";

import React from "react";
import { Carousel, Card, CardData } from "@/components/ui/apple-cards-carousel";

// ---------------------------------------------------------------------------
// Expanded card content — shown when a card is clicked
// ---------------------------------------------------------------------------

function SlideContent({ body }: { body: string }) {
  return (
    <p className="text-[13px] leading-relaxed text-white/70">{body}</p>
  );
}

// ---------------------------------------------------------------------------
// Slide data — 6 slides telling the Ultron transformation story
// ---------------------------------------------------------------------------

const slides: CardData[] = [
  {
    category: "The Problem",
    title: "Most companies don't have an execution problem. They have a coordination problem.",
    src: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?q=80&w=2800&auto=format&fit=crop",
    content: (
      <SlideContent body="Every tool talks to a different team. Every team waits on someone else. By the time a decision becomes action, the moment is gone. You're not falling behind because you lack talent — you're falling behind because your operation was built for a slower world." />
    ),
  },
  {
    category: "The Shift",
    title: "What if your entire company could move the moment you decide?",
    src: "https://images.unsplash.com/photo-1620712943543-bcc4688e7485?q=80&w=2800&auto=format&fit=crop",
    content: (
      <SlideContent body="Ultron is the operating layer that turns a single command into coordinated, parallel execution across your entire business. Research, outreach, content, pipeline — not handed off one at a time, but triggered simultaneously the moment you give the word." />
    ),
  },
  {
    category: "The Power",
    title: "While your competitors are still in the briefing, you're already executing.",
    src: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=2800&auto=format&fit=crop",
    content: (
      <SlideContent body="Ultron deploys autonomous agents across every function at once. One is deep in competitor research. Another is scoring your pipeline. A third is crafting personalized outreach. A fourth is publishing content. Not sequentially — all at the same time, all working toward the same outcome." />
    ),
  },
  {
    category: "The Integration",
    title: "Your stack was always capable of this. It just needed something to orchestrate it.",
    src: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?q=80&w=2800&auto=format&fit=crop",
    content: (
      <SlideContent body="Ultron plugs into everything you already use and turns a disconnected set of tools into one unified machine. No ripping and replacing. No new workflows to learn. Just your existing stack, finally working as one." />
    ),
  },
  {
    category: "The Output",
    title: "Ultron doesn't hand you a report. It delivers the result.",
    src: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?q=80&w=2800&auto=format&fit=crop",
    content: (
      <SlideContent body="Scored leads waiting in your pipeline. Personalized emails drafted and ready to send. Content published across every channel. Deals updated, workflows triggered, follow-ups scheduled. The work is done before you even think to ask for it." />
    ),
  },
  {
    category: "The Transformation",
    title: "You don't need a bigger team. You need a smarter operating layer.",
    src: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=2800&auto=format&fit=crop",
    content: (
      <SlideContent body="The companies that win the next decade won't be the ones with the most people — they'll be the ones that figured out how to operate at machine speed without losing human judgment. Ultron is how you get there. One operator. One command. An entire autonomous company in motion." />
    ),
  },
];

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface UltronOnboardingProps {
  firstName?: string | null;
}

export default function UltronOnboarding({ firstName }: UltronOnboardingProps) {
  const cards = slides.map((card, index) => (
    <Card key={card.src} card={card} index={index} layout />
  ));

  return (
    <div className="w-full">
      {/* Heading */}
      <h1 className="mb-1 text-center text-2xl font-semibold font-heading tracking-tight text-white">
        {firstName
          ? `${firstName}, what are you working on?`
          : "Meet Ultron."}
      </h1>
      {!firstName && (
        <p className="mb-3 text-center text-[13px] text-white/40">
          Go from zero to autonomous company in one command.
        </p>
      )}

      {/* Carousel — full width of container, no extra horizontal padding */}
      <div className="-mx-6">
        <Carousel items={cards} />
      </div>
    </div>
  );
}
