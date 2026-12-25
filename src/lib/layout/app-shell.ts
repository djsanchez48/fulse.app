/**
 * The app is a shell, not a long document: one column exactly as tall as the
 * viewport that never scrolls itself. Everything the user scrolls lives inside
 * `SCROLL_AREA_CLASS`, so the bars around it have nothing to be mispositioned
 * against. See docs/HU-barra-navegacion-ios.md.
 */
export const SHELL_CLASS = "h-dvh overflow-hidden flex flex-col";

/** The only thing that scrolls. `overscroll-contain` stops the bounce from
 *  propagating to the shell when you hit the end of a recipe. */
export const SCROLL_AREA_CLASS = "flex-1 overflow-y-auto overscroll-contain";

/** The top bar is a sibling of the scroll area, so it is already always on top:
 *  it needs no `sticky`, and nothing scrolls under it to blur. */
export const TOP_BAR_CLASS = "shrink-0 z-50 border-b border-line bg-background";

/**
 * `z-50` on both bars is not decoration: `z-index` applies to a flex item even
 * when it is not positioned, and without it the `fixed inset-0 z-10` backdrop
 * that closes the collections dropdown paints — and takes taps — on top of the
 * bars, because a positioned element beats a static one whatever the DOM order.
 *
 * The bottom bar is a sibling too, deliberately not a positioned element: iOS
 * mispositions a `fixed` bar in an installed PWA, and the fix is to not need
 * one. `env(safe-area-inset-bottom)` keeps the icons clear of the iPhone's home
 * indicator, which `viewportFit: "cover"` lets the viewport reach under.
 */
export const BOTTOM_BAR_CLASS =
  "shrink-0 z-50 border-t border-line bg-background pb-[env(safe-area-inset-bottom)]";

/**
 * Recipes shared by link are opened by outsiders: they must not see the header
 * or the navigation into the app's private sections.
 */
export function hidesAppChrome(pathname: string): boolean {
  return pathname.startsWith("/r/");
}
