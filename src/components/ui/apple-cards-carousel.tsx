"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  createContext,
  useContext,
} from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import { useOutsideClick } from "@/hooks/use-outside-click";

export interface CardData {
  src?: string;
  background?: React.ReactNode;
  title: string;
  category: string;
  content: React.ReactNode;
}

interface CarouselProps {
  items: JSX.Element[];
  initialScroll?: number;
}

export const CarouselContext = createContext<{
  onCardClose: (index: number) => void;
  currentIndex: number;
}>({
  onCardClose: () => {},
  currentIndex: 0,
});

export const Carousel = ({ items, initialScroll = 0 }: CarouselProps) => {
  const carouselRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = initialScroll;
      checkScrollability();
    }
  }, [initialScroll]);

  // Non-passive wheel listener so we can redirect vertical scroll to horizontal
  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  const checkScrollability = () => {
    if (carouselRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = carouselRef.current;
      setCanScrollLeft(scrollLeft > 0);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
    }
  };

  const scrollLeft = () => {
    if (carouselRef.current)
      carouselRef.current.scrollBy({ left: -232, behavior: "smooth" });
  };

  const scrollRight = () => {
    if (carouselRef.current)
      carouselRef.current.scrollBy({ left: 232, behavior: "smooth" });
  };

  const handleCardClose = (index: number) => {
    if (carouselRef.current) {
      carouselRef.current.scrollTo({
        left: (220 + 12) * index,
        behavior: "smooth",
      });
      setCurrentIndex(index);
    }
  };

  return (
    <CarouselContext.Provider value={{ onCardClose: handleCardClose, currentIndex }}>
      <div className="relative w-full">
        {/* Left fade */}
        <div className="pointer-events-none absolute left-0 top-0 z-10 h-full w-12 bg-gradient-to-r from-[#0A0A0A] to-transparent" />
        {/* Right fade */}
        <div className="pointer-events-none absolute right-0 top-0 z-10 h-full w-12 bg-gradient-to-l from-[#0A0A0A] to-transparent" />

        {/* Scroll track */}
        <div
          ref={carouselRef}
          onScroll={checkScrollability}
          className="flex overflow-x-auto overscroll-x-contain py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          style={{ scrollBehavior: "auto" }}
        >
          <div className="flex flex-row gap-3 px-4">
            {items.map((item, index) => (
              <motion.div
                key={"card" + index}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  type: "spring",
                  stiffness: 280,
                  damping: 28,
                  delay: 0.08 * index,
                }}
                className="flex-shrink-0"
              >
                {item}
              </motion.div>
            ))}
          </div>
        </div>

        {/* Nav */}
        <div className="mt-1 flex justify-end gap-2 pr-3">
          <button
            onClick={scrollLeft}
            disabled={!canScrollLeft}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-white/50 transition-all hover:border-white/[0.14] hover:bg-white/[0.07] hover:text-white disabled:opacity-20"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={scrollRight}
            disabled={!canScrollRight}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-white/50 transition-all hover:border-white/[0.14] hover:bg-white/[0.07] hover:text-white disabled:opacity-20"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </CarouselContext.Provider>
  );
};

export const Card = ({
  card,
  index,
  layout = false,
}: {
  card: CardData;
  index: number;
  layout?: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const [spotlight, setSpotlight] = useState({ x: 0, y: 0, visible: false });
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { onCardClose } = useContext(CarouselContext);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setSpotlight({ x: e.clientX - rect.left, y: e.clientY - rect.top, visible: true });
  }, []);

  const handleMouseLeave = useCallback(() => {
    setSpotlight((s) => ({ ...s, visible: false }));
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    onCardClose(index);
  }, [onCardClose, index]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    if (open) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleClose]);

  useOutsideClick(containerRef, handleClose);

  return (
    <>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />

            {/* Modal */}
            <motion.div
              ref={containerRef}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0F0F0F]"
            >
              {/* SVG graphic header */}
              <div className="relative h-48 w-full overflow-hidden">
                <div className="absolute inset-0 scale-110">
                  {card.background ?? <div className="h-full bg-[#111]" />}
                </div>
                {/* gradient fade to modal body */}
                <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0F0F0F] to-transparent" />
                {/* close */}
                <button
                  onClick={handleClose}
                  className="absolute right-3 top-3 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white/60 backdrop-blur-sm transition hover:bg-black/60 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                {/* title block overlaid at bottom */}
                <div className="absolute bottom-0 left-0 z-10 p-5">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-[#DA4E24]">
                    {card.category}
                  </p>
                  <h3 className="mt-1 max-w-xs text-[15px] font-semibold leading-snug text-white">
                    {card.title}
                  </h3>
                </div>
              </div>

              {/* Body */}
              <div className="px-5 pb-5 pt-1">
                {card.content}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Card face */}
      <motion.button
        ref={buttonRef}
        layoutId={layout ? `card-${index}` : undefined}
        onClick={() => setOpen(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        transition={{ type: "spring", stiffness: 400, damping: 25 }}
        className="relative flex h-[280px] w-[220px] flex-shrink-0 flex-col items-start justify-start overflow-hidden rounded-2xl border border-white/[0.08]"
        style={{
          background: "radial-gradient(ellipse at center, rgba(218,78,36,0.10) 0%, transparent 70%), linear-gradient(to bottom, rgba(255,255,255,0.025) 0%, rgba(255,255,255,0.06) 100%)",
        }}
      >
        {/* Mouse spotlight — radial highlight following cursor (Linear hover pattern) */}
        <div
          className="pointer-events-none absolute inset-0 z-50 transition-opacity duration-300 rounded-2xl"
          style={{
            opacity: spotlight.visible ? 1 : 0,
            background: `radial-gradient(200px circle at ${spotlight.x}px ${spotlight.y}px, rgba(218,78,36,0.12), transparent 70%)`,
          }}
        />

        {/* Glass gradient shimmer — Linear glass-gradient pattern */}
        <div className="pointer-events-none absolute inset-0 z-30 bg-gradient-to-b from-white/[0.05] via-transparent to-transparent" />

        {/* 1px top-edge light line — top-lit glass border (Linear MainFeature pattern) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-40 h-px bg-gradient-to-r from-transparent via-white/[0.22] to-transparent" />

        {/* Top gradient so text reads over SVG */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[60%] bg-gradient-to-b from-black/40 to-transparent" />

        {/* Text */}
        <div className="relative z-30 p-4">
          <p className="text-[9px] font-semibold uppercase tracking-widest text-[#DA4E24]/80">
            {card.category}
          </p>
          <p className="mt-1.5 text-left text-[12px] font-semibold leading-snug text-white/90 [text-wrap:balance]">
            {card.title}
          </p>
        </div>

        {/* Background */}
        {card.background ? (
          <div className="absolute inset-0 z-10">{card.background}</div>
        ) : card.src ? (
          <BlurImage
            src={card.src}
            alt={card.title}
            className="absolute inset-0 z-10 h-full w-full object-cover"
          />
        ) : null}
      </motion.button>
    </>
  );
};

export const BlurImage = ({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) => {
  const [isLoading, setIsLoading] = useState(true);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onLoad={() => setIsLoading(false)}
      className={cn(
        "transition duration-500",
        isLoading ? "blur-sm scale-105" : "blur-0 scale-100",
        className,
      )}
    />
  );
};
