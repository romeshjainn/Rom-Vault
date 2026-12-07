import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => undefined;
const isApplePlatform = () => /mac|iphone|ipad/i.test(navigator.userAgent);

export function useApplePlatform() {
  return useSyncExternalStore(noopSubscribe, isApplePlatform, () => true);
}

export function useModifierLabel() {
  return useApplePlatform() ? "⌘" : "Ctrl ";
}
