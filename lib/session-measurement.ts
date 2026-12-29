export function measurable(user: unknown, hasCookie = false) {
  if (user === null) return !hasCookie;
  return !!user && typeof user === "object" && "role" in user && user.role === "user" &&
    "id" in user && typeof user.id === "string" && user.id.length > 0;
}

let verified = false;
const listeners = new Set<() => void>();

export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function sessionReady() {
  return verified;
}

export function setVerified(value: boolean) {
  verified = value;
  listeners.forEach(listener => listener());
}
