import express from "express";
import cors from "cors";
import seedRoutes from "./routes/seed.routes.js";
import debugRoutes from "./routes/debug.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import clientRoutes from "./routes/client.routes.js";
import inboxRoutes from "./routes/inbox.routes.js";
import tasksRoutes from "./routes/tasks.routes.js";

const app = express();
app.use(cors());
app.use(express.json());

app.use("/seed", seedRoutes);
app.use("/debug", debugRoutes);
app.use("/admin", adminRoutes);
app.use("/client", clientRoutes);
app.use("/inbox", inboxRoutes);
app.use("/tasks", tasksRoutes);

app.get("/health", (req, res) => res.json({ ok: true }));

export default app;
