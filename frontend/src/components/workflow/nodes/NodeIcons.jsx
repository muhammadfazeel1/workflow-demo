/**
 * Compact icon row for workflow nodes. Uses nodrag so clicking doesn't move the node.
 * Actions run on pointerdown so first tap/click works; click is suppressed to avoid double fire.
 */
export function NodeIcons({ onEdit, onDuplicate, onDelete }) {
  const handlePointerDown = (e, fn) => {
    e.stopPropagation();
    e.preventDefault();
    if (typeof fn === "function") fn();
  };
  const suppressClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
  };

  return (
    <div className="workflow-node-icons nodrag nopan" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" title="Edit" onPointerDown={(e) => handlePointerDown(e, onEdit)} onClick={suppressClick}>
        <EditIcon />
      </button>
      <button type="button" title="Duplicate" onPointerDown={(e) => handlePointerDown(e, onDuplicate)} onClick={suppressClick}>
        <DuplicateIcon />
      </button>
      <button type="button" title="Delete" onPointerDown={(e) => handlePointerDown(e, onDelete)} onClick={suppressClick}>
        <DeleteIcon />
      </button>
    </div>
  );
}

function EditIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function DuplicateIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function DeleteIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}
