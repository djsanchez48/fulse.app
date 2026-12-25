/**
 * One column as tall as the viewport, with the document itself doing the
 * scrolling. That last part is load-bearing: the browser restores the position
 * when you go back, and it only restores the *document's*. Moving the scroll
 * into an inner container cost exactly that — measured, going back landed at 0
 * instead of where you left off. See docs/HU-barra-navegacion-ios.md.
 */
export const SHELL_CLASS = "min-h-dvh flex flex-col";

/**
 * The content between the two bars. It does not scroll by itself. It is a
 * column so a page can ask to fill the space with `flex-1`: a percentage height
 * does not resolve against a parent stretched by flex, which left the sign-in
 * card pinned to the top instead of centred.
 */
export const CONTENT_CLASS = "flex flex-1 flex-col";

/**
 * Both bars are `sticky`, never `fixed`. That is the whole fix: on the app
 * installed on an iPhone a `fixed` bar was being painted in the middle of the
 * content, while this header — sticky since day one — always behaved. Sticky is
 * laid out in flow and pinned by the scroll container, so there is no viewport
 * anchoring left for iOS to get wrong.
 *
 * `z-50` is not decoration: the collections dropdown lays a `fixed inset-0 z-10`
 * sheet over everything to catch the tap that closes it, and a positioned
 * element beats a static one whatever the DOM order. Without it, that sheet
 * swallowed the first tap on every tab.
 */
export const TOP_BAR_CLASS =
  "sticky top-0 z-50 border-b border-line bg-background/80 backdrop-blur";

/**
 * `env(safe-area-inset-bottom)` keeps the icons clear of the iPhone's home
 * indicator, which `viewportFit: "cover"` lets the viewport reach under.
 */
export const BOTTOM_BAR_CLASS =
  "sticky bottom-0 z-50 border-t border-line bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)]";

/**
 * Recipes shared by link are opened by outsiders: they must not see the header
 * or the navigation into the app's private sections.
 */
export function hidesAppChrome(pathname: string): boolean {
  return pathname.startsWith("/r/");
}

/**
 * What a scroll target has to reserve so the sticky header does not land on top
 * of it. The header is `h-14` (56px) plus a border, so 16 (64px) clears it.
 */
export const SCROLL_ANCHOR_CLASS = "scroll-mt-16";

/** Honour the system setting instead of animating at someone who asked us not to. */
export function scrollBehaviorFor(prefersReducedMotion: boolean): ScrollBehavior {
  return prefersReducedMotion ? "auto" : "smooth";
}
