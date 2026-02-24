import { useCallback, useEffect, useRef, useMemo } from "react";
import ReactFlow, {
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  Background,
  Controls,
  MiniMap,
  useReactFlow,
  ReactFlowProvider,
  Panel,
} from "reactflow";
import "reactflow/dist/style.css";
import "./VisualWorkflowBuilder.css";
import { TaskNode, GatewayNode, MergeNode, EndNode } from "./nodes/index.js";
import { NodeEditor } from "./NodeEditor.jsx";
import { EdgeEditor } from "./EdgeEditor.jsx";
import { mapToReactFlow, mapFromReactFlow, getNode, getIncomingTaskNodeIds } from "../../lib/workflowHelpers.js";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/Card.jsx";

const nodeTypes = { task: TaskNode, gateway: GatewayNode, merge: MergeNode, end: EndNode };

const PALETTE_ITEMS = [
  { type: "task", label: "Task", gatewayType: null },
  { type: "gateway", label: "Exclusive Gateway", gatewayType: "exclusive" },
  { type: "gateway", label: "Inclusive Gateway", gatewayType: "inclusive" },
  { type: "merge", label: "Merge" },
  { type: "end", label: "End" },
];

function nextId(nodes, prefix) {
  let n = 1;
  while (nodes.some((node) => node.id === `${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/**
 * Parent stores React Flow format (nodes/edges). We pass them directly to ReactFlow.
 * onNodesChange / onEdgesChange update parent with applyNodeChanges / applyEdgeChanges.
 * No remapping that resets positions; only inject action callbacks into node.data.
 */
function VisualCanvas({
  nodes,
  edges,
  setNodes,
  setEdges,
  selectedNodeId,
  selectedEdgeId,
  onSelectNode,
  onSelectEdge,
  users,
  serviceFormSchema,
  startStepId,
  setStartStepId,
}) {
  const reactFlowInstance = useReactFlow();
  const { screenToFlowPosition } = reactFlowInstance;
  const isDraggingRef = useRef(false);
  const prevNodesLengthRef = useRef((nodes || []).length);
  const selectionLockRef = useRef(0);

  const workflow = useMemo(() => mapFromReactFlow(nodes || [], edges || []), [nodes, edges]);
  const workflowNodes = workflow.nodes;
  const workflowEdges = workflow.edges;

  const mergeNodeIds = (workflowNodes || []).filter((n) => n.type === "merge").map((n) => n.id);
  const taskNodeIds = (workflowNodes || []).filter((n) => n.type === "task").map((n) => n.id);
  const startStepOptions = (workflowNodes || []).filter((n) => n.type === "task" || n.type === "gateway");
  const selectedNode = selectedNodeId ? getNode(workflowNodes, selectedNodeId) : null;
  const selectedEdge = selectedEdgeId ? (workflowEdges || []).find((e) => e.id === selectedEdgeId) : null;
  const fromNode = selectedEdge ? getNode(workflowNodes, selectedEdge.from) : null;

  const deleteNode = useCallback(
    (node) => {
      if (!node?.id) return;
      setNodes((prev) => (prev || []).filter((n) => n.id !== node.id));
      setEdges((prev) => (prev || []).filter((e) => e.source !== node.id && e.target !== node.id));
      onSelectNode(null);
    },
    [setNodes, setEdges, onSelectNode]
  );

  const duplicateNode = useCallback(
    (node) => {
      setNodes((prev) => {
        const { nodes: wfNodes } = mapFromReactFlow(prev, edges);
        const newId = nextId(wfNodes, node.type === "task" ? "Task" : node.type === "gateway" ? "GW" : node.type === "merge" ? "Merge" : "End");
        const newPos = node.position && typeof node.position.x === "number" ? { x: node.position.x + 40, y: node.position.y + 40 } : { x: 100, y: 100 };
        const newNode = {
          id: newId,
          type: node.type === "gateway" ? "gateway" : node.type,
          position: newPos,
          data: { label: (node.title || node.id) + " (copy)", ...node, id: newId, title: (node.title || node.id) + " (copy)", position: newPos },
        };
        return [...(prev || []), newNode];
      });
    },
    [setNodes, edges]
  );

  const nodesWithActions = useMemo(() => {
    return (nodes || []).map((n) => ({
      ...n,
      draggable: true,
      data: {
        ...(n.data || {}),
        onEdit: (nodeId) => {
          selectionLockRef.current = Date.now();
          const id = nodeId ?? n.id;
          if (n.type === "gateway" && process.env.NODE_ENV !== "production") {
            const outgoing = (edges || []).filter((e) => e.source === id);
            console.log("Selected gateway", id);
            console.log("Outgoing edges", outgoing);
          }
          onSelectNode(id);
          onSelectEdge(null);
        },
        onDuplicate: () => {
          selectionLockRef.current = Date.now();
          duplicateNode(getNode(workflowNodes, n.id));
        },
        onDelete: () => {
          selectionLockRef.current = Date.now();
          if (window.confirm("Delete this node and its connected edges?")) {
            deleteNode(getNode(workflowNodes, n.id));
          }
        },
      },
    }));
  }, [nodes, edges, workflowNodes, onSelectNode, onSelectEdge, duplicateNode, deleteNode]);

  useEffect(() => {
    const len = (nodes || []).length;
    if (len !== prevNodesLengthRef.current) {
      prevNodesLengthRef.current = len;
      const t = setTimeout(() => {
        try {
          reactFlowInstance?.fitView?.({ padding: 0.2 });
        } catch (_) {}
      }, 150);
      return () => clearTimeout(t);
    }
  }, [nodes, reactFlowInstance]);

  const onNodesChange = useCallback(
    (changes) => {
      if (process.env.NODE_ENV !== "production") {
        changes.filter((c) => c.type === "position").forEach((c) => console.log("[onNodesChange] position", c.id, c.position));
      }
      setNodes((nds) => applyNodeChanges(changes, nds));
    },
    [setNodes]
  );

  const onEdgesChange = useCallback(
    (changes) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    [setEdges]
  );

  const onConnect = useCallback(
    (params) => {
      const id = `e_${params.source}_${params.target}_${Date.now()}`;
      setEdges((eds) => addEdge({ ...params, id, label: "Proceed", data: { label: "Proceed", priority: 0, isDefault: false } }, eds));
      onSelectEdge(id);
      onSelectNode(null);
    },
    [setEdges, onSelectEdge, onSelectNode]
  );

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData("application/reactflow");
      if (!raw) return;
      let item;
      try {
        item = JSON.parse(raw);
      } catch {
        return;
      }
      const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const id = nextId(workflowNodes, item.type === "task" ? "Task" : item.type === "gateway" ? "GW" : item.type === "merge" ? "Merge" : "End");
      const newNode = {
        id,
        type: item.type === "gateway" ? "gateway" : item.type,
        position: pos,
        data: {
          label: id,
          id,
          title: id,
          type: item.type,
          assigneeUserIds: [],
          ...(item.type === "gateway" && { gatewayType: item.gatewayType ?? "exclusive" }),
        },
      };
      setNodes((prev) => [...(prev || []), newNode]);
    },
    [workflowNodes, setNodes, screenToFlowPosition]
  );

  const onDragOver = useCallback((e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const onNodeDragStart = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const onNodeDragStop = useCallback(() => {
    isDraggingRef.current = false;
  }, []);

  const onNodeClick = useCallback(
    (_, node) => {
      if (isDraggingRef.current) return;
      onSelectNode(node?.id ?? null);
      onSelectEdge(null);
    },
    [onSelectNode, onSelectEdge]
  );

  const onEdgeClick = useCallback(
    (_, edge) => {
      onSelectEdge(edge?.id ?? null);
      onSelectNode(null);
    },
    [onSelectNode, onSelectEdge]
  );

  const onPaneClick = useCallback(() => {
    if (selectionLockRef.current && Date.now() - selectionLockRef.current < 250) {
      selectionLockRef.current = 0;
      return;
    }
    onSelectNode(null);
    onSelectEdge(null);
  }, [onSelectNode, onSelectEdge]);

  useEffect(() => {
    if (selectedNodeId && !selectedNode) onSelectNode(null);
    if (selectedEdgeId && !selectedEdge) onSelectEdge(null);
  }, [selectedNodeId, selectedEdgeId, selectedNode, selectedEdge, onSelectNode, onSelectEdge]);

  const updateNode = useCallback(
    (updated) => {
      setNodes((prev) =>
        (prev || []).map((n) =>
          n.id === updated.id
            ? { ...n, position: updated.position ?? n.position, data: { ...(n.data || {}), ...updated } }
            : n
        )
      );
    },
    [setNodes]
  );

  const updateEdge = useCallback(
    (updated) => {
      setEdges((prev) => {
        let next = (prev || []).map((e) =>
          e.id === updated.id
            ? { ...e, source: updated.from, target: updated.to, label: updated.label ?? e.label, data: { ...(e.data || {}), ...updated } }
            : e
        );
        if (updated.isDefault === true && updated.from) {
          next = next.map((e) => (e.source === updated.from && e.id !== updated.id ? { ...e, data: { ...(e.data || {}), isDefault: false } } : e));
        }
        return next;
      });
    },
    [setEdges]
  );

  const addRoute = useCallback(
    (newEdge) => {
      const rfEdge = {
        id: newEdge.id,
        source: newEdge.from,
        target: newEdge.to || "",
        label: newEdge.label ?? "Route",
        data: { ...newEdge },
      };
      setEdges((prev) => [...(prev || []), rfEdge]);
    },
    [setEdges]
  );

  const deleteEdge = useCallback(
    (edge) => {
      if (!edge?.id) return;
      setEdges((prev) => (prev || []).filter((e) => e.id !== edge.id));
      onSelectEdge(null);
    },
    [setEdges, onSelectEdge]
  );

  return (
    <div className="workflow-visual-root flex h-full min-h-[400px] flex-1 flex-col">
      <div className="workflow-visual-main flex flex-1 min-h-0 gap-4">
        {/* Left: Palette */}
        <aside className="workflow-palette">
          <div className="workflow-palette-title">Palette</div>
          {PALETTE_ITEMS.map((item) => (
            <PaletteItem key={item.label} item={item} />
          ))}
        </aside>

        {/* Center: Canvas */}
        <section className="workflow-canvas-wrap flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-border px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium">Start step</span>
              <select
                value={startStepId ?? ""}
                onChange={(e) => setStartStepId(e.target.value)}
                className="h-7 rounded-md border border-input bg-background px-2 text-xs"
              >
                {startStepOptions.map((n) => (
                  <option key={n.id} value={n.id}>{n.id}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                try {
                  reactFlowInstance?.fitView?.({ padding: 0.2 });
                } catch (_) {}
              }}
              className="inline-flex h-7 items-center rounded-md border border-input bg-background px-2 text-xs font-medium hover:bg-muted"
            >
              Fit View
            </button>
          </div>

          <div className="relative flex min-h-0 flex-1">
            <ReactFlow
              nodes={nodesWithActions}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onDrop={onDrop}
              onDragOver={onDragOver}
              onNodeDragStart={onNodeDragStart}
              onNodeDragStop={onNodeDragStop}
              onNodeClick={onNodeClick}
              onEdgeClick={onEdgeClick}
              onPaneClick={onPaneClick}
              nodeTypes={nodeTypes}
              nodesDraggable={true}
              nodesConnectable={true}
              elementsSelectable={true}
              selectNodesOnDrag={false}
              noPanClassName="nopan"
              preventScrolling={false}
              panOnDrag={[1, 2]}
              defaultViewport={{ x: 0, y: 0, zoom: 1 }}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              className="w-full h-full"
            >
              <Background />
              <MiniMap nodeColor="#94a3b8" maskColor="rgba(0,0,0,0.08)" />
              <Controls
                position="bottom-left"
                className="mb-2 ml-2 rounded-md border border-border bg-card/90 shadow-sm"
              />
            </ReactFlow>
          </div>
        </section>

        {/* Right: Inspector / Node editor */}
        <aside className="workflow-inspector">
          {selectedNode ? (
            <Card className="h-full">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Node properties</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <NodeEditor
                  node={selectedNode}
                  nodes={workflowNodes}
                  edges={workflowEdges}
                  users={users}
                  mergeNodeIds={mergeNodeIds}
                  serviceFormSchema={serviceFormSchema}
                  onUpdate={updateNode}
                  onUpdateEdge={updateEdge}
                  onAddRoute={addRoute}
                  onDeleteEdge={deleteEdge}
                  onDuplicate={duplicateNode}
                  onDelete={deleteNode}
                />
              </CardContent>
            </Card>
          ) : selectedEdge ? (
            <Card className="h-full">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Edge properties</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <EdgeEditor
                  edge={selectedEdge}
                  edges={workflowEdges}
                  nodes={workflowNodes}
                  fromNode={fromNode}
                  serviceFormSchema={serviceFormSchema}
                  taskNodeIds={taskNodeIds}
                  incomingTaskNodeIds={
                    fromNode?.type === "gateway"
                      ? getIncomingTaskNodeIds(workflowNodes, workflowEdges, selectedEdge.from)
                      : undefined
                  }
                  onUpdate={updateEdge}
                  onDelete={deleteEdge}
                />
              </CardContent>
            </Card>
          ) : (
            <Card className="h-full">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Inspector</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Select a node or edge on the canvas to edit its properties.
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

function PaletteItem({ item }) {
  return (
    <div
      draggable
      onDragStart={(e) => e.dataTransfer.setData("application/reactflow", JSON.stringify(item))}
      className="workflow-palette-item"
    >
      {item.label}
    </div>
  );
}

function VisualWorkflowBuilderInner(props) {
  return (
    <ReactFlowProvider>
      <VisualCanvas {...props} />
    </ReactFlowProvider>
  );
}

export function VisualWorkflowBuilder(props) {
  return <VisualWorkflowBuilderInner {...props} />;
}
