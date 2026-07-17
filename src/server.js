// Local development server. Run with: npm run dev
import { createApp } from "./app.js";

const app = createApp();
const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`chatbot API listening on http://localhost:${port}`);
});
