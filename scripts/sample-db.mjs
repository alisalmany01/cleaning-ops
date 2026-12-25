// A throwaway PostgreSQL that lives in memory, for previews with no real database.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const server = new PGLiteSocketServer({ db: await PGlite.create(), host: "127.0.0.1", port: Number(process.argv[2]), maxConnections: 10 });
await server.start();
console.log("Sample database ready");
