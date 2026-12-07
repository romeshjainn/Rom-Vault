type Override = { masked: boolean; show: boolean } | null;

let override: Override = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeShownAmounts(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getShownAmountsOverride() {
  return override;
}

export function setShownAmounts(masked: boolean, show: boolean) {
  override = show === !masked ? null : { masked, show };
  emit();
}

export function resetShownAmounts() {
  if (override === null) return;
  override = null;
  emit();
}

export function shownAmounts(masked: boolean, current: Override) {
  return current && current.masked === masked ? current.show : !masked;
}
