// Runs the desk as its own service, on its own port. Only the Sleeper is let through to it.
import { openHouse, readSecret } from './setup.js';
import { makeDesk } from './desk.js';

const port = Number(process.env.PORT ?? 8081);
makeDesk(openHouse(), readSecret()).listen(port, () => console.log(`desk open on ${port}`));
