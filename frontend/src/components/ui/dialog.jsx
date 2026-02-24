import { ModalConfirm } from "./ModalConfirm.jsx";

// Simple alias so consumers can use <Dialog ... /> for confirmation modals.
// This matches the design system requirement for a Dialog component without
// changing any behavior of the underlying implementation.
export const Dialog = ModalConfirm;

