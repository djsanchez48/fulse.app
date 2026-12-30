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
 *
 * `grow shrink-0` and NOT `flex-1`, and the difference is the bug David hit on
 * his iPhone: `flex-1` is `flex: 1 1 0%`, which tells the browser the natural
 * height of this box is zero and the rest is free space it may hand out. The
 * spec then protects it with `min-height: auto`, so Chromium grows it past the
 * viewport and everything is fine — but on the installed app the box came out
 * the height of the gap between the bars, the page inside overflowed it, and
 * the navigation was left painted across the middle of the restaurant form
 * with "Guardar" below it. `grow` keeps `flex-basis: auto` (natural height =
 * what is inside), `shrink-0` forbids squashing it, and the bar has nowhere to
 * land but after the content. See docs/HU-barra-navegacion-ios.md.
 */
export const CONTENT_CLASS = "flex grow shrink-0 flex-col";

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
 * What a sheet or dialog covering the whole screen must use.
 *
 * It is `z-[60]`, not `z-50`, and that difference is the whole point: both bars
 * are `z-50`, and when two positioned elements tie on z-index the one later in
 * the DOM wins. The bars are rendered by the shell *after* `<main>`, so a
 * `z-50` sheet inside a page lost the tie and was painted under the bottom bar
 * — which quietly hid its own buttons. David hit this trying to save a recipe:
 * he could tick a list, but "Guardar" was behind the navigation and there was
 * no error to explain it, because nothing had failed. See
 * docs/HU-barra-navegacion-ios.md.
 *
 * Anything that must stay *under* the bars (the dropdown's tap-catcher in
 * CollectionGrid) keeps its own low z-index and does not use this.
 */
export const OVERLAY_CLASS = "fixed inset-0 z-[60] flex items-end justify-center";

/**
 * The bottom padding a sheet needs so its last row clears the iPhone's home
 * indicator, which `viewportFit: "cover"` lets the viewport reach under. The
 * bars get this from BOTTOM_BAR_CLASS; a sheet sits above them and needs its own.
 */
export const SHEET_PADDING_CLASS = "p-6 pb-[calc(2rem+env(safe-area-inset-bottom))]";

/**
 * The z-index a class string asks for, or null if it names none. Pulled out as
 * a function so the rule "an overlay outranks the bars" can be checked by a
 * test instead of by whoever reads the file next.
 */
export function zIndexOf(className: string): number | null {
  const bracket = className.match(/\bz-\[(\d+)\]/);
  if (bracket) return Number(bracket[1]);
  const plain = className.match(/\bz-(\d+)\b/);
  return plain ? Number(plain[1]) : null;
}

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
