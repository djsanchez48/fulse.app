import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * One single pill for the whole app. There used to be 42 loose `rounded-full`
 * spans in five different colours, all the same size: the eye could not tell
 * which one mattered. Three uses and no more (see docs/HU-design-refresh.md):
 *
 *  - neutral: metadata (time, servings, lists)
 *  - accent:  recipe tags
 *  - status:  "imported", "shared", nutrition badges
 *
 * For a state with its own colour (the green/red nutrition badges) pass
 * `className`: that is the one sanctioned escape hatch.
 */
const chipVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "bg-surface-2 text-zinc-600 dark:text-zinc-300",
        accent: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
        status: "bg-transparent text-zinc-500 ring-1 ring-inset ring-line dark:text-zinc-400",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

export interface ChipProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof chipVariants> {}

export function Chip({ className, variant, ...props }: ChipProps) {
  return <span className={cn(chipVariants({ variant }), className)} {...props} />;
}

export { chipVariants };
