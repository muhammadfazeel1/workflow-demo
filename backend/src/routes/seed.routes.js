import { Router } from "express";
import User from "../models/User.js";
import * as ctrl from "../controllers/seed.controller.js";

const router = Router();
router.post("/users", ctrl.seedUsers);
router.get("/users", async (req, res) => {
  try {
    const users = await User.find();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router.post("/demo-service", ctrl.seedDemoService);
router.post("/reset", ctrl.seedReset);
export default router;
