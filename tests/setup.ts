// Les tests écrivent dans une copie jetable de la base, jamais dans data/navigator.db.
import os from "node:os";
import path from "node:path";

process.env.NAVIGATOR_DB_PATH = path.join(os.tmpdir(), `navigator-test-${process.pid}-${Date.now()}.db`);
process.env.SOURCING_DB_PATH = path.join(os.tmpdir(), `sourcing-test-${process.pid}-${Date.now()}.db`);
