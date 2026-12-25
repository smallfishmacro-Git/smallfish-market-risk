import React from "react";
import ReactDOM from "react-dom/client";
import "./taillight/taillight.css";
import "./app.css";
import { markEmbedded } from "./taillight/embed.js";
import App from "./App";

markEmbedded();
ReactDOM.createRoot(document.getElementById("root")).render(<App />);
