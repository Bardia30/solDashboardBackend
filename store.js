import { Low } from "lowdb";
import { JSONFile } from "lowdb/node";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(__dirname, "data", "data.json");
const adapter = new JSONFile(file);
export const db = new Low(adapter);

// init & defaults
export async function initDB() {
  await db.read();
  db.data ||= { teachers: [], students: [], lessons: [], timeSlots: [] };
  await db.write();
}
