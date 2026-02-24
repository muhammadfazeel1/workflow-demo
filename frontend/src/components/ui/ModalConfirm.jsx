import { useState } from "react";
import * as React from "react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

export function ModalConfirm({
  trigger,
  children,
  title = "Confirm",
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  onConfirm,
  onCancel,
}) {
  const [open, setOpen] = useState(false);
  const openModal = () => setOpen(true);
  const triggerEl = children ?? (typeof trigger === "function" ? trigger(openModal) : trigger);

  const handleConfirm = () => {
    onConfirm?.();
    setOpen(false);
  };

  const handleCancel = () => {
    onCancel?.();
    setOpen(false);
  };

  const triggerWithClick = React.isValidElement(triggerEl)
    ? React.cloneElement(triggerEl, {
        onClick: (e) => {
          e?.preventDefault?.();
          openModal();
          triggerEl.props?.onClick?.(e);
        },
      })
    : triggerEl;

  return (
    <>
      {triggerEl && triggerWithClick}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={handleCancel}
            aria-hidden="true"
          />
          <div
            className={cn(
              "relative z-50 mx-4 w-full max-w-md rounded-lg border bg-background p-6 shadow-lg"
            )}
          >
            <h4 className="text-lg font-semibold">{title}</h4>
            {description && (
              <p className="mt-2 text-sm text-muted-foreground">{description}</p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={handleCancel}>
                {cancelLabel}
              </Button>
              <Button
                variant={variant === "destructive" ? "destructive" : "default"}
                onClick={handleConfirm}
              >
                {confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
