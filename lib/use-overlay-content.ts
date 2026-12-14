import { useRef } from "react";

type PointerOutsideEvent = CustomEvent<{ originalEvent: PointerEvent }>;

type OverlayHandlers = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onPointerDownOutside?: (event: PointerOutsideEvent) => void;
};

const onToast = (target: EventTarget | null) => target instanceof Element && target.closest("[data-sonner-toaster]") !== null;

export function useOverlayContent(handlers: OverlayHandlers): Required<OverlayHandlers> {
  const opener = useRef<HTMLElement | null>(null);

  return {
    onOpenAutoFocus(event) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      handlers.onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus(event) {
      handlers.onCloseAutoFocus?.(event);
      const element = opener.current;
      opener.current = null;
      if (event.defaultPrevented || !element?.isConnected || element === document.body) return;
      event.preventDefault();
      element.focus({ preventScroll: true });
    },
    onPointerDownOutside(event) {
      if (onToast(event.detail.originalEvent.target)) return event.preventDefault();
      handlers.onPointerDownOutside?.(event);
    },
  };
}
