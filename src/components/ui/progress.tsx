// Adapted from shadcn/ui (MIT).
import * as ProgressPrimitive from "@radix-ui/react-progress";

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <ProgressPrimitive.Root value={value} aria-label={label} className="relative h-1.5 w-full overflow-hidden rounded-full bg-progress">
      <ProgressPrimitive.Indicator className="size-full bg-accent transition-transform" style={{ transform: `translateX(${value - 100}%)` }} />
    </ProgressPrimitive.Root>
  );
}
