// A copy of the whole thing on one computer, for trying to break it:  node tools/copy.js
// It uses a stand-in for the AI and for the wipe. See tools/local.js.
import { startLocal } from './local.js';

const port = Number(process.env.PORT ?? 8090);
const local = startLocal({ port, quiet: process.env.QUIET ?? 60_000, slow: 1000, loud: true });
console.log(`page    http://localhost:${port}/\nkeeper  http://localhost:${port}${local.keeper}\ndata    ${local.home}`);
const stop = () => { local.stop(); process.exit(); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
