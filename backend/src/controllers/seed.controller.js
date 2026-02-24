import User from "../models/User.js";
import Service from "../models/Service.js";
import WorkflowVersion from "../models/WorkflowVersion.js";
import Request from "../models/Request.js";

export async function seedUsers(req, res) {
  try {
    const users = [
      { name: "Operator A", email: "operator-a@demo.com" },
      { name: "Operator B", email: "operator-b@demo.com" },
      { name: "Manager", email: "manager@demo.com" },
    ];
    const created = [];
    for (const u of users) {
      const existing = await User.findOne({ email: u.email });
      if (!existing) {
        const doc = await User.create(u);
        created.push(doc);
      }
    }
    res.json({ message: "Users seeded", created: created.length, users: await User.find() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function seedDemoService(req, res) {
  try {
    const users = await User.find();
    const opA = users.find((u) => u.email === "operator-a@demo.com") || users[0];
    const opB = users.find((u) => u.email === "operator-b@demo.com") || users[1];
    const mgr = users.find((u) => u.email === "manager@demo.com") || users[2];

    const formSchema = {
      fields: [
        { name: "nationality", type: "text" },
        { name: "riskScore", type: "number" },
        { name: "amount", type: "number" },
        { name: "routeToA2", type: "number" }, // 1 = Task3A1, 2 = Task3A2 (for exclusive inside A1)
      ],
    };
    let service = await Service.findOne({ name: "Demo Service" });
    if (!service) {
      service = await Service.create({ name: "Demo Service", formSchema });
    } else {
      await Service.findByIdAndUpdate(service._id, { formSchema });
    }

    /**
     * Nested workflow:
     * Task1 -> Inclusive GW_A (serviceForm: amount>=500 -> A1, riskScore>=2 -> A2)
     *   Branch A1: Task2A -> Exclusive GW_B (routeToA2==1 -> Task3A1, else -> Task3A2) -> Merge_B -> Task4A -> Merge_A
     *   Branch A2: Task2B -> Task4B -> Merge_A
     * Merge_A -> Final Task -> End
     *
     * Example inputs:
     * - only A1: amount=600, riskScore=1, routeToA2=1 -> Task3A1
     * - only A1: amount=600, riskScore=1, routeToA2=2 -> Task3A2
     * - both A1 and A2: amount=600, riskScore=3
     * - only A2: amount=100, riskScore=5
     */
    const nodes = [
      { id: "Task1", title: "Initial Review", type: "task", assigneeUserIds: [opA._id], subFormSchema: { fields: [{ name: "notes", type: "text" }] } },
      { id: "GW_A", title: "Inclusive Gateway A", type: "gateway", gatewayType: "inclusive", mergeNodeId: "Merge_A" },
      { id: "Task2A", title: "Branch A1 - First Step", type: "task", assigneeUserIds: [opA._id] },
      { id: "GW_B", title: "Exclusive Gateway B (inside A1)", type: "gateway", gatewayType: "exclusive" },
      { id: "Task3A1", title: "Path A1-1", type: "task", assigneeUserIds: [opB._id] },
      { id: "Task3A2", title: "Path A1-2", type: "task", assigneeUserIds: [mgr._id], subFormSchema: { fields: [{ name: "approvalNotes", type: "text" }] } },
      { id: "Merge_B", title: "Merge B", type: "merge" },
      { id: "Task4A", title: "Branch A1 - Final", type: "task", assigneeUserIds: [opA._id] },
      { id: "Task2B", title: "Branch A2 - Step", type: "task", assigneeUserIds: [mgr._id], subFormSchema: { fields: [{ name: "reviewNotes", type: "text" }] } },
      { id: "Task4B", title: "Branch A2 - Final", type: "task", assigneeUserIds: [opB._id] },
      { id: "Merge_A", title: "Merge A", type: "merge" },
      { id: "FinalTask", title: "Final Approval", type: "task", assigneeUserIds: [mgr._id], subFormSchema: { fields: [{ name: "finalNotes", type: "text" }] } },
      { id: "end", title: "End", type: "end" },
    ];

    const edges = [
      { id: "e1", from: "Task1", to: "GW_A", label: "Proceed" },
      { id: "e2", from: "GW_A", to: "Task2A", label: "Branch A1", condition: { source: "serviceForm", path: "amount", op: "gte", value: 500 }, priority: 1 },
      { id: "e3", from: "GW_A", to: "Task2B", label: "Branch A2", condition: { source: "serviceForm", path: "riskScore", op: "gte", value: 2 }, priority: 0 },
      { id: "e4", from: "Task2A", to: "GW_B", label: "Proceed" },
      { id: "e5", from: "GW_B", to: "Task3A1", label: "Path 1", condition: { source: "serviceForm", path: "routeToA2", op: "eq", value: 1 }, priority: 1 },
      { id: "e6", from: "GW_B", to: "Task3A2", label: "Path 2", isDefault: true },
      { id: "e7", from: "Task3A1", to: "Merge_B", label: "Proceed" },
      { id: "e8", from: "Task3A2", to: "Merge_B", label: "Proceed" },
      { id: "e9", from: "Merge_B", to: "Task4A", label: "Proceed" },
      { id: "e10", from: "Task4A", to: "Merge_A", label: "Proceed" },
      { id: "e11", from: "Task2B", to: "Task4B", label: "Proceed" },
      { id: "e12", from: "Task4B", to: "Merge_A", label: "Proceed" },
      { id: "e13", from: "Merge_A", to: "FinalTask", label: "Proceed" },
      { id: "e14", from: "FinalTask", to: "end", label: "Proceed" },
    ];

    let wv = await WorkflowVersion.findOne({ serviceId: service._id }).sort({ versionNumber: -1 });
    const vNum = wv ? wv.versionNumber + 1 : 1;
    wv = await WorkflowVersion.create({
      serviceId: service._id,
      versionNumber: vNum,
      startStepId: "Task1",
      nodes,
      edges,
      publishedAt: new Date(),
    });

    await Service.findByIdAndUpdate(service._id, { activeWorkflowVersionId: wv._id });

    res.json({
      message: "Demo service seeded (nested: GW_A inclusive mergeNodeId=Merge_A; A1 has GW_B exclusive -> Merge_B -> Merge_A)",
      service: await Service.findById(service._id).populate("activeWorkflowVersionId"),
      workflowVersion: wv,
      exampleInputs: {
        a_onlyOneBranch: { nationality: "US", riskScore: 1, amount: 600, routeToA2: 1 },
        b_bothBranches: { nationality: "US", riskScore: 3, amount: 600, routeToA2: 1 },
        c_nestedExclusivePath2: { nationality: "US", riskScore: 1, amount: 600, routeToA2: 2 },
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /seed/reset
 * Wipes users, services, workflowversions, requests; then seeds users + demo-service.
 * Returns serviceId, userIds, exampleInputs.
 */
export async function seedReset(req, res) {
  try {
    await Request.deleteMany({});
    await WorkflowVersion.deleteMany({});
    await Service.deleteMany({});
    await User.deleteMany({});

    const users = [
      { name: "Operator A", email: "operator-a@demo.com" },
      { name: "Operator B", email: "operator-b@demo.com" },
      { name: "Manager", email: "manager@demo.com" },
    ];
    const createdUsers = await User.insertMany(users);
    const opA = createdUsers[0];
    const opB = createdUsers[1];
    const mgr = createdUsers[2];

    const formSchema = {
      fields: [
        { name: "nationality", type: "text" },
        { name: "riskScore", type: "number" },
        { name: "amount", type: "number" },
        { name: "routeToA2", type: "number" },
      ],
    };
    const service = await Service.create({ name: "Demo Service", formSchema });

    const nodes = [
      { id: "Task1", title: "Initial Review", type: "task", assigneeUserIds: [opA._id], subFormSchema: { fields: [{ name: "notes", type: "text" }] } },
      { id: "GW_A", title: "Inclusive Gateway A", type: "gateway", gatewayType: "inclusive", mergeNodeId: "Merge_A" },
      { id: "Task2A", title: "Branch A1 - First Step", type: "task", assigneeUserIds: [opA._id] },
      { id: "GW_B", title: "Exclusive Gateway B (inside A1)", type: "gateway", gatewayType: "exclusive" },
      { id: "Task3A1", title: "Path A1-1", type: "task", assigneeUserIds: [opB._id] },
      { id: "Task3A2", title: "Path A1-2", type: "task", assigneeUserIds: [mgr._id], subFormSchema: { fields: [{ name: "approvalNotes", type: "text" }] } },
      { id: "Merge_B", title: "Merge B", type: "merge" },
      { id: "Task4A", title: "Branch A1 - Final", type: "task", assigneeUserIds: [opA._id] },
      { id: "Task2B", title: "Branch A2 - Step", type: "task", assigneeUserIds: [mgr._id], subFormSchema: { fields: [{ name: "reviewNotes", type: "text" }] } },
      { id: "Task4B", title: "Branch A2 - Final", type: "task", assigneeUserIds: [opB._id] },
      { id: "Merge_A", title: "Merge A", type: "merge" },
      { id: "FinalTask", title: "Final Approval", type: "task", assigneeUserIds: [mgr._id], subFormSchema: { fields: [{ name: "finalNotes", type: "text" }] } },
      { id: "end", title: "End", type: "end" },
    ];
    const edges = [
      { id: "e1", from: "Task1", to: "GW_A", label: "Proceed" },
      { id: "e2", from: "GW_A", to: "Task2A", label: "Branch A1", condition: { source: "serviceForm", path: "amount", op: "gte", value: 500 }, priority: 1 },
      { id: "e3", from: "GW_A", to: "Task2B", label: "Branch A2", condition: { source: "serviceForm", path: "riskScore", op: "gte", value: 2 }, priority: 0 },
      { id: "e4", from: "Task2A", to: "GW_B", label: "Proceed" },
      { id: "e5", from: "GW_B", to: "Task3A1", label: "Path 1", condition: { source: "serviceForm", path: "routeToA2", op: "eq", value: 1 }, priority: 1 },
      { id: "e6", from: "GW_B", to: "Task3A2", label: "Path 2", isDefault: true },
      { id: "e7", from: "Task3A1", to: "Merge_B", label: "Proceed" },
      { id: "e8", from: "Task3A2", to: "Merge_B", label: "Proceed" },
      { id: "e9", from: "Merge_B", to: "Task4A", label: "Proceed" },
      { id: "e10", from: "Task4A", to: "Merge_A", label: "Proceed" },
      { id: "e11", from: "Task2B", to: "Task4B", label: "Proceed" },
      { id: "e12", from: "Task4B", to: "Merge_A", label: "Proceed" },
      { id: "e13", from: "Merge_A", to: "FinalTask", label: "Proceed" },
      { id: "e14", from: "FinalTask", to: "end", label: "Proceed" },
    ];
    const wv = await WorkflowVersion.create({
      serviceId: service._id,
      versionNumber: 1,
      startStepId: "Task1",
      nodes,
      edges,
      publishedAt: new Date(),
    });
    await Service.findByIdAndUpdate(service._id, { activeWorkflowVersionId: wv._id });

    const exampleInputs = {
      a_onlyOneBranch: { nationality: "US", riskScore: 1, amount: 600, routeToA2: 1 },
      b_bothBranches: { nationality: "US", riskScore: 3, amount: 600, routeToA2: 1 },
      c_nestedExclusivePath2: { nationality: "US", riskScore: 1, amount: 600, routeToA2: 2 },
    };

    res.json({
      message: "Reset and reseeded",
      serviceId: service._id.toString(),
      userIds: createdUsers.map((u) => u._id.toString()),
      exampleInputs,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
