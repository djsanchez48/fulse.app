/**
 * The minimum tap target on a phone, straight from Apple's guidelines: 44x44.
 * An icon button sized only by its 16px icon plus `p-1.5` padding comes out at
 * 28px, which is part of why the Recientes actions were so hard to hit.
 * See docs/HU-recientes-no-responde-al-tap.md.
 */
export const TAP_TARGET_CLASS = "flex h-11 w-11 shrink-0 items-center justify-center";

/**
 * Marks a hover reveal as deliberate decoration rather than a hidden control.
 * `tests/behavior/tapping-on-a-phone.spec.ts` fails on any `opacity-0` +
 * `group-hover` that is not preceded by this exact text, because on a phone
 * there is no hover and the thing is simply invisible.
 */
export const DECORATIVE_HOVER = "hover-only: decorative, not a control";
