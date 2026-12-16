import "@testing-library/jest-dom/vitest";

// jsdom has no matchMedia; motion and the theme code query it.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

// Recharts sizes charts with ResizeObserver, which jsdom lacks.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

// cmdk and the guided story scroll items into view; jsdom has no layout, so a no-op is enough.
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
