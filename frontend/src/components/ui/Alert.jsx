import { cn } from "@/lib/utils";

const variantStyles = {
  default: "bg-muted text-muted-foreground",
  success: "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800",
  error: "bg-red-50 text-red-900 border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-800",
  warning: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-800",
};

export function Alert({ className, variant = "default", ...props }) {
  return (
    <div
      role="alert"
      className={cn(
        "relative w-full rounded-lg border p-4",
        variantStyles[variant] ?? variantStyles.default,
        className
      )}
      {...props}
    />
  );
}
