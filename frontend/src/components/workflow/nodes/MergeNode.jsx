import { Handle, Position } from "reactflow";
import { NodeIcons } from "./NodeIcons.jsx";

const boxStyle = { background: "#fce4ec", borderColor: "#e91e63" };

export function MergeNode({ data }) {
  const label = data?.title ?? data?.label ?? data?.id ?? "Merge";
  return (
    <div className="workflow-node-box nopan" style={boxStyle}>
      <div className="workflow-node-handle-wrap workflow-node-drag-handle">
        <Handle type="target" position={Position.Top} className="workflow-node-handle workflow-node-handle-target" style={{ width: 16, height: 16, minWidth: 16, minHeight: 16, cursor: "pointer", pointerEvents: "all" }} />
      </div>
      <div className="workflow-node-header">
        <span className="workflow-node-title workflow-node-drag-handle">{label}</span>
        <NodeIcons onEdit={data?.onEdit} onDuplicate={data?.onDuplicate} onDelete={data?.onDelete} />
      </div>
      <div className="workflow-node-type workflow-node-drag-handle">merge</div>
      <div className="workflow-node-handle-wrap workflow-node-drag-handle">
        <Handle type="source" position={Position.Bottom} className="workflow-node-handle" style={{ width: 16, height: 16, minWidth: 16, minHeight: 16, cursor: "pointer", pointerEvents: "all" }} />
      </div>
    </div>
  );
}
