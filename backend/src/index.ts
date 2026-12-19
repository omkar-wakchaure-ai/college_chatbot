import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), "../../.env");
dotenv.config({ path: envPath });

const [{ createApp }, { initializeDatabase }] = await Promise.all([
  import("./app.js"),
  import("./db.js"),
]);

const port = Number(process.env.PORT) || 3001;
const app = createApp();

initializeDatabase()
  .then(() => {
    app.listen(port, () => {
      console.log(`College complaint backend listening on http://localhost:${port}`);
    });
  })
  .catch((error: unknown) => {
    console.error("Database initialization failed:", error);
    process.exitCode = 1;
  });
