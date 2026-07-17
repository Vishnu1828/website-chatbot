// Vercel serverless entry. The Express app handles all /api/* routing.
// vercel.json rewrites every /api/* request to this function.
import { createApp } from "../src/app.js";

const app = createApp();
export default app;
