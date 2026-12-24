import { useLayoutEffect } from 'react';

/** the phone's status bar matches the page: its background, or the school color between bells */
export function paintStatusBar() {
  const root = document.documentElement;
  const color = getComputedStyle(root)
    .getPropertyValue(root.dataset.screen === 'bell' ? '--school' : '--bg')
    .trim();
  if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

/** While `on`, the whole screen (tabs included) is the school color: the walk between two bells. */
export function useTakeover(on: boolean) {
  useLayoutEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.dataset.screen = 'bell';
    paintStatusBar();
    return () => {
      delete root.dataset.screen;
      paintStatusBar();
    };
  }, [on]);
}
