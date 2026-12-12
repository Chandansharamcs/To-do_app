// tasks.sh entry point.  The app itself lives in src/ (see AGENTS.md "Layout").
// The bare imports below pin module evaluation order to the original file
// order: several modules build constants at load time from earlier ones.
import React from "react";
import ReactDOM from "react-dom/client";
import "./src/core.jsx";
import "./src/links.jsx";
import "./src/achievements.jsx";
import "./src/pet.jsx";
import "./src/themes.jsx";
import "./src/sound.jsx";
import "./src/charts.jsx";
import "./src/chrome.jsx";
import "./src/routines.jsx";
import "./src/vault.jsx";
import "./src/questModel.jsx";
import "./src/quest.jsx";
import "./src/daily.jsx";
import "./src/overlays.jsx";
import "./src/companion.jsx";
import "./src/cloud.jsx";
import "./src/appUpdate.jsx";
import "./src/pomodoro.jsx";
import "./src/captions.jsx";
import "./src/rngdle.jsx";
import "./src/expenses.jsx";
import "./src/sight.jsx";
import "./src/tools.jsx";
import { TodoApp } from "./src/todoApp.jsx";
import { AppErrorBoundary } from "./src/shell.jsx";

import { runMigrations } from "./src/lib/schema.mjs";

// data-shape upgrades run before React reads a single key (src/lib/schema.mjs)
try { runMigrations(window.localStorage); } catch { /* storage blocked: the app still runs */ }

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  React.createElement(AppErrorBoundary, null, React.createElement(TodoApp))
);
