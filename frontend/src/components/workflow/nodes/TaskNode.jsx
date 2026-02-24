import { Handle, Position } from "reactflow";
import { NodeIcons } from "./NodeIcons.jsx";

const boxStyle = { background: "#e3f2fd", borderColor: "#2196f3" };

export function TaskNode({ data }) {
  const label = data?.title ?? data?.label ?? data?.id ?? "Task";
  return (
    <div className="workflow-node-box nopan" style={boxStyle}>
      <div className="workflow-node-handle-wrap workflow-node-drag-handle">
        <Handle type="target" position={Position.Top} className="workflow-node-handle workflow-node-handle-target" style={{ width: 16, height: 16, minWidth: 16, minHeight: 16, cursor: "pointer", pointerEvents: "all" }} />
      </div>
      <div className="workflow-node-header">
        <span className="workflow-node-title workflow-node-drag-handle">{label}</span>
        <NodeIcons onEdit={data?.onEdit} onDuplicate={data?.onDuplicate} onDelete={data?.onDelete} />
      </div>
      <div className="workflow-node-type workflow-node-drag-handle">task</div>
      <div className="workflow-node-handle-wrap workflow-node-drag-handle">
        <Handle type="source" position={Position.Bottom} className="workflow-node-handle" style={{ width: 16, height: 16, minWidth: 16, minHeight: 16, cursor: "pointer", pointerEvents: "all" }} />
      </div>
    </div>
  );
}
