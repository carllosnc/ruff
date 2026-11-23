import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CaretLeft, CaretRight, X } from "@phosphor-icons/react";
import { fastEase, snappySpring } from "../../lib/motion";

export interface ChatImageItem {
  id: string;
  messageId: string;
  src: string;
  userName: string;
  createdAt: number;
}

interface ImageCarouselModalProps {
  images: ChatImageItem[];
  activeIndex: number | null;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}

export function ImageCarouselModal({
  images,
  activeIndex,
  onChangeIndex,
  onClose,
}: ImageCarouselModalProps) {
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const isOpen = activeIndex !== null && images.length > 0 && activeIndex >= 0 && activeIndex < images.length;
  const current = isOpen ? images[activeIndex] : null;
  const hasPrev = isOpen && activeIndex > 0;
  const hasNext = isOpen && activeIndex < images.length - 1;

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft" && activeIndex > 0) {
        e.preventDefault();
        onChangeIndex(activeIndex - 1);
      } else if (e.key === "ArrowRight" && activeIndex < images.length - 1) {
        e.preventDefault();
        onChangeIndex(activeIndex + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, activeIndex, images.length, onChangeIndex, onClose]);

  useEffect(() => {
    if (activeIndex === null) return;
    thumbRefs.current[activeIndex]?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [activeIndex]);

  return (
    <AnimatePresence>
      {isOpen && current && activeIndex !== null && (
        <motion.div
          key="image-carousel-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fastEase}
          onClick={onClose}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-950/75 dark:bg-white/18 backdrop-blur-xl select-none"
        >
          {/* Top Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 text-white"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{current.userName}</p>
              <p className="text-xs font-mono text-white/65 tabular-nums">
                {new Date(current.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                })}
                {images.length > 1 && ` · ${activeIndex + 1} / ${images.length}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close image carousel"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
            >
              <X size={20} weight="bold" />
            </button>
          </div>

          {/* Main Image Stage + Left/Right Arrows */}
          <div className="relative flex-1 min-h-0 flex items-center justify-center px-12 sm:px-18 py-2">
            {hasPrev && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeIndex(activeIndex - 1);
                }}
                aria-label="Previous image"
                className="absolute left-3 sm:left-5 z-10 h-11 w-11 rounded-full bg-white/12 hover:bg-white/24 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer shadow-lg"
              >
                <CaretLeft size={22} weight="bold" />
              </motion.button>
            )}

            <motion.img
              key={current.id}
              src={current.src}
              alt={`Image shared by ${current.userName}`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: fastEase }}
              transition={snappySpring}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[74vh] max-w-full rounded-xl object-contain shadow-2xl cursor-default"
            />

            {hasNext && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeIndex(activeIndex + 1);
                }}
                aria-label="Next image"
                className="absolute right-3 sm:right-5 z-10 h-11 w-11 rounded-full bg-white/12 hover:bg-white/24 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer shadow-lg"
              >
                <CaretRight size={22} weight="bold" />
              </motion.button>
            )}
          </div>

          {/* Bottom Thumbnail Strip (shown when 2+ images exist in the chat) */}
          {images.length > 1 ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="px-4 py-3 flex justify-center"
            >
              <div className="flex items-center gap-2 max-w-full overflow-x-auto scrollbar-none px-2 py-1.5 rounded-2xl bg-black/50 border border-white/10">
                {images.map((item, idx) => {
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        thumbRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => onChangeIndex(idx)}
                      aria-label={`View image ${idx + 1} of ${images.length}`}
                      className={`relative shrink-0 h-12 w-12 rounded-lg overflow-hidden transition-all cursor-pointer ${
                        active
                          ? "ring-2 ring-cobalt-400 scale-105 opacity-100"
                          : "opacity-55 hover:opacity-90"
                      }`}
                    >
                      <img
                        src={item.src}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover block"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-4" />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
