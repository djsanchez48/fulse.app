import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Una sola pastilla para toda la app. Antes habia 42 `rounded-full` sueltos en
 * cinco colores distintos y todos del mismo tamano: el ojo no sabia cual
 * importaba. Tres usos y nada mas (ver docs/HU-design-refresh.md):
 *
 *  - neutral: metadatos (tiempo, porciones, listas)
 *  - accent:  tags de la receta
 *  - status:  "importada", "compartida", badges nutricionales
 *
 * Para un estado con color propio (verde/rojo de los badges nutricionales) se
 * pasa `className`: es la unica excepcion prevista.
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
