import "dotenv/config";
import app from "./app.js";
import { connectMongo } from "./db/mongo.js";
import { initEngine } from "./engine/workflowEngine.js";

const PORT = process.env.PORT || 3001;

async function main() {
  await connectMongo();
  await initEngine();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
