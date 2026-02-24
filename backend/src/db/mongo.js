import mongoose from "mongoose";

let connected = false;

export async function connectMongo() {
  if (connected) return;
  const uri = process.env.MONGODB_URL || "mongodb://127.0.0.1:27017/db-name-here";
  await mongoose.connect(uri);
  connected = true;
}
