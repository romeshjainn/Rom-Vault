"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Vehicle } from "@/lib/types";
import { vehicleName } from "@/lib/vehicles";
import { Button } from "@/components/ui/button";
import { VehicleCard } from "@/components/vehicles/vehicle-card";

type VehicleSliderProps = {
  vehicles: Vehicle[];
  activeIndex: number;
  onActiveChange: (index: number) => void;
  onAdd: () => void;
};

export function VehicleSlider({ vehicles, activeIndex, onActiveChange, onAdd }: VehicleSliderProps) {
  const trackRef = useRef<HTMLUListElement>(null);
  const programmatic = useRef(false);

  function slides() {
    return Array.from(trackRef.current?.querySelectorAll<HTMLElement>("[data-slide]") ?? []);
  }

  function scrollToSlide(index: number, onlyIfHidden = false) {
    const track = trackRef.current;
    const slide = slides()[index];
    if (!track || !slide) return;
    const visible = slide.offsetLeft >= track.scrollLeft && slide.offsetLeft + slide.clientWidth <= track.scrollLeft + track.clientWidth;
    if (onlyIfHidden && visible) return;
    const max = track.scrollWidth - track.clientWidth;
    const target = Math.max(0, Math.min(max, slide.offsetLeft - (track.clientWidth - slide.clientWidth) / 2));
    if (Math.abs(target - track.scrollLeft) < 1) return;
    programmatic.current = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: target, behavior: reduce ? "auto" : "smooth" });
  }

  function select(index: number) {
    const next = Math.max(0, Math.min(vehicles.length - 1, index));
    onActiveChange(next);
    scrollToSlide(next);
  }

  useEffect(() => {
    scrollToSlide(activeIndex, true);
  });

  function handleScrollEnd() {
    if (programmatic.current) {
      programmatic.current = false;
      return;
    }
    const track = trackRef.current;
    if (!track) return;
    const center = track.scrollLeft + track.clientWidth / 2;
    const distances = slides().map((slide) => Math.abs(slide.offsetLeft + slide.clientWidth / 2 - center));
    const nearest = distances.indexOf(Math.min(...distances));
    if (nearest !== -1 && nearest !== activeIndex) onActiveChange(nearest);
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = activeIndex + (event.key === "ArrowRight" ? 1 : -1);
    select(next);
    slides()[Math.max(0, Math.min(vehicles.length - 1, next))]?.querySelector("button")?.focus({ preventScroll: true });
  }

  const navButton = "size-11 rounded-full md:size-8";

  return (
    <section aria-roledescription="carousel" aria-label="Your vehicles" className="space-y-3">
      <ul
        ref={trackRef}
        onScrollEnd={handleScrollEnd}
        onKeyDown={handleKeyDown}
        className="relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-2 [scrollbar-width:none] md:-mx-1 md:snap-none md:px-1 lg:gap-4 [&::-webkit-scrollbar]:hidden"
      >
        {vehicles.map((vehicle, index) => {
          const active = index === activeIndex;
          return (
            <li
              key={vehicle.id}
              data-slide
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${vehicles.length}`}
              className="relative shrink-0 basis-[85%] snap-center sm:basis-[calc((100%-0.75rem)/2)] lg:basis-[calc((100%-2rem)/3)]"
            >
              <VehicleCard
                vehicle={vehicle}
                className={cn(
                  "h-full",
                  active ? "border-primary/45 ring-1 ring-primary/25" : "hover:border-foreground/15",
                )}
              />
              <button
                type="button"
                aria-pressed={active}
                aria-label={`Show ${[vehicle.nickname, `${vehicle.make} ${vehicle.model}`.trim()].filter(Boolean).join(", ")}`}
                tabIndex={active ? 0 : -1}
                onClick={() => select(index)}
                className="absolute inset-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </li>
          );
        })}
        <li className="shrink-0 basis-[60%] snap-center sm:basis-[calc((100%-0.75rem)/2)] lg:basis-[calc((100%-2rem)/3)]">
          <button
            type="button"
            onClick={onAdd}
            className="flex h-full min-h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-subtle p-5 text-sm font-medium text-muted-foreground outline-none transition-colors duration-150 hover:border-foreground/20 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-10 items-center justify-center rounded-full border bg-card">
              <Plus className="size-5" aria-hidden />
            </span>
            Add another vehicle
            <span className="text-xs font-normal">Car, motorcycle or scooter</span>
          </button>
        </li>
      </ul>

      {vehicles.length > 1 && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center">
            {vehicles.map((vehicle, index) => (
              <button
                key={vehicle.id}
                type="button"
                aria-label={`Show ${vehicleName(vehicle)}`}
                aria-current={index === activeIndex}
                onClick={() => select(index)}
                className="group flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring md:size-7"
              >
                <span
                  className={cn(
                    "h-1.5 rounded-full transition-[width,background-color] duration-200 ease-out-quart motion-reduce:transition-none",
                    index === activeIndex ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/35 group-hover:bg-muted-foreground/60",
                  )}
                />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous vehicle"
              disabled={activeIndex === 0}
              onClick={() => select(activeIndex - 1)}
              className={navButton}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next vehicle"
              disabled={activeIndex === vehicles.length - 1}
              onClick={() => select(activeIndex + 1)}
              className={navButton}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
