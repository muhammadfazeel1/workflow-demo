import { Handle, Position } from "reactflow";
import { NodeIcons } from "./NodeIcons.jsx";

const exclusiveBoxStyle = { background: "#fff3e0", borderColor: "#ff9800", minWidth: 80 };
const inclusiveBoxStyle = { background: "#e8f5e9", borderColor: "#4caf50" };

export function GatewayNode({ id: nodeId, data }) {
  const label = data?.title ?? data?.label ?? data?.id ?? "GW";
  const isInclusive = data?.gatewayType === "inclusive";
  const boxStyle = isInclusive ? inclusiveBoxStyle : exclusiveBoxStyle;
  const onEdit = data?.onEdit ? () => {
    if (typeof data.onEdit === "function") data.onEdit(nodeId ?? data?.id);
  } : undefined;
  return (
    <div className="workflow-node-box nopan" style={boxStyle}>
      <div className="workflow-node-handle-wrap workflow-node-drag-handle">
        <Handle type="target" position={Position.Top} className="workflow-node-handle workflow-node-handle-target" style={{ width: 16, height: 16, minWidth: 16, minHeight: 16, cursor: "pointer", pointerEvents: "all" }} />
      </div>
      <div className="workflow-node-header">
        <span className="workflow-node-title workflow-node-drag-handle" title={label}>{label}</span>
        <NodeIcons onEdit={onEdit} onDuplicate={data?.onDuplicate} onDelete={data?.onDelete} />
      </div>
      <div className="workflow-node-type workflow-node-drag-handle">{isInclusive ? "inclusive" : "exclusive"}</div>
      <div className="workflow-node-handle-wrap workflow-node-drag-handle">
        <Handle type="source" position={Position.Bottom} className="workflow-node-handle" style={{ width: 16, height: 16, minWidth: 16, minHeight: 16, cursor: "pointer", pointerEvents: "all" }} />
      </div>
    </div>
  );
}
