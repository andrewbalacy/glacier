// jsdom has no ResizeObserver — CandlestickChart's base effect uses one
// to keep the chart width in sync with its container.
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
