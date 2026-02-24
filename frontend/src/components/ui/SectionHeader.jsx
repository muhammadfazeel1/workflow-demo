import { cn } from "@/lib/utils";

export function SectionHeader({ title, description, className }) {
  return (
    <div className={cn("space-y-1", className)}>
      <h3 className="text-base font-semibold leading-tight tracking-tight">
        {title}
      </h3>
      {description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
