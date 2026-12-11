import { createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import "@/index.css";
import "@/lib/i18n";
import { RepoItem } from "@/components/application/ai-chat/repo-tree";
import { SessionEngineFilterContext } from "@/components/application/ai-chat/session-engine-filter";
import type { AiChatRepo } from "@/components/application/ai-chat/sidebar-types";
import pluginCss from "../styles.css?inline";

const pluginStyle = document.createElement("style");
pluginStyle.textContent = `@layer ccgui-plugins {\n${pluginCss}\n}`;
document.head.append(pluginStyle);

const repo: AiChatRepo = {
  id: "fixture-workspace",
  path: "/fixture/workspace",
  label: "Sidebar fixture workspace",
  originalLabel: "Sidebar fixture workspace",
  defaultOpen: true,
  threadLimit: 150,
  threads: Array.from({ length: 120 }, (_, index) => ({
    id: `fixture-session-${String(index + 1).padStart(3, "0")}`,
    label: `Session ${String(index + 1).padStart(3, "0")}`,
    engine: "claude",
    time: "",
    isSelected: index === 0,
  })),
};

function Fixture() {
  const [expanded, setExpanded] = useState(true);
  const [selectedThreadId, setSelectedThreadId] = useState("fixture-session-001");
  const currentRepo = {
    ...repo,
    defaultOpen: expanded,
    threads: repo.threads.map((thread) => ({
      ...thread,
      isSelected: thread.id === selectedThreadId,
    })),
  };

  return createElement(
    SessionEngineFilterContext.Provider,
    { value: { hidden: [], grouped: false } },
    createElement("main", { id: "host-sidebar" },
      createElement("h1", null, "CC GUI RepoItem"),
      createElement("p", null, "Production RepoItem and SidebarDisclosure with 120 synthetic sessions."),
      createElement("div", { "data-workspace-id": repo.id },
        createElement(RepoItem, {
          repo: currentRepo,
          open: expanded,
          onToggleOpen: () => setExpanded((value) => !value),
          activeThreadId: selectedThreadId,
          onThreadSelect: setSelectedThreadId,
        }),
      ),
    ),
  );
}

createRoot(document.getElementById("fixture")!).render(createElement(Fixture));

declare global {
  interface Window {
    runCascadeChecks: () => Promise<Record<string, unknown>>;
  }
}

window.runCascadeChecks = async () => {
  const checks: Record<string, unknown> = {};
  const assert = (condition: boolean, message: string) => {
    if (!condition) throw new Error(message);
  };
  const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  const rows = () => [...document.querySelectorAll<HTMLElement>("[data-workspace-id] .group")]
    .filter((row) => row.querySelector(":scope > button > span[title]") &&
      !row.querySelector(":scope > button[aria-expanded], :scope > button[aria-label]"));
  const toggle = document.querySelector<HTMLButtonElement>("[data-workspace-id] button[aria-expanded]");
  assert(toggle, "workspace disclosure button was not found");
  await frame();

  const sessionRows = rows();
  assert(sessionRows.length === 120, `expected 120 production session rows, got ${sessionRows.length}`);
  const workspaceHeader = document.querySelector<HTMLElement>("[data-workspace-id] > div > div.group");
  assert(workspaceHeader && !sessionRows.includes(workspaceHeader), "workspace header was selected as a session card");
  const card = getComputedStyle(sessionRows[0]);
  assert(card.borderRadius === "8px", `session card selector missed the row: radius=${card.borderRadius}`);
  assert(card.boxShadow !== "none", "session card border was not applied");
  assert(card.transitionProperty.includes("opacity") && card.transitionProperty.includes("transform"),
    `host utilities override row motion: ${card.transitionProperty}`);
  checks.productionRows = sessionRows.length;
  checks.cardSelector = "pass";

  const delays = sessionRows.map((row) => {
    const delay = getComputedStyle(row).transitionDelay.split(",")[0].trim();
    return delay.endsWith("ms") ? Number.parseFloat(delay) : Number.parseFloat(delay) * 1000;
  });
  const maxDelayMs = Math.max(...delays);
  assert(maxDelayMs <= 40, `session row delay exceeds 40ms: ${maxDelayMs}ms`);
  checks.longList = { rowCount: sessionRows.length, maxTransitionDelayMs: maxDelayMs };

  const selectedRow = sessionRows.find((row) => row.querySelector('[aria-current="page"]'));
  assert(selectedRow === sessionRows[0], "selected-session styling did not resolve to the active row");
  const selectedShadow = getComputedStyle(selectedRow).boxShadow;
  assert(selectedShadow.includes("3px"), `selected-session marker was overridden: ${selectedShadow}`);
  checks.selectedSession = selectedShadow;

  toggle.click();
  await frame();
  await frame();
  const closedRows = rows();
  assert(toggle.getAttribute("aria-expanded") === "false", "workspace did not close");
  assert(closedRows[0].closest('[aria-hidden="true"]'), "closed rows were not inside the host-hidden disclosure");
  const lastRow = closedRows.at(-1)!;
  const hiddenSelector = `[data-workspace-id] [aria-hidden="true"] .group:has(> button > span[title]):not(:has(> button[aria-expanded])):not(:has(> button[aria-label]))`;
  assert(lastRow.matches(hiddenSelector), "closed production row did not match the plugin hidden-state selector");
  const closingStyle = getComputedStyle(lastRow);
  const closingOpacity = Number(closingStyle.opacity);
  assert(closingOpacity < 1, `close transition did not start: opacity=${closingOpacity}, duration=${closingStyle.transitionDuration}, delay=${closingStyle.transitionDelay}, hidden=${lastRow.closest('[aria-hidden="true"]')?.getAttribute("aria-hidden")}`);
  toggle.click();
  await frame();
  const reopenedRows = rows();
  assert(toggle.getAttribute("aria-expanded") === "true", "rapid reverse did not reopen the workspace");
  await new Promise<void>((resolve) => window.setTimeout(resolve, 50));
  const reversedOpacity = Number(getComputedStyle(reopenedRows.at(-1)!).opacity);
  assert(reversedOpacity > closingOpacity, `rapid reverse did not restore row visibility: ${closingOpacity} -> ${reversedOpacity}`);
  checks.rapidReverse = { closeOpacity: closingOpacity, reopenedOpacity: reversedOpacity };

  const finalRows = rows();
  document.documentElement.dataset.fixtureResult = JSON.stringify(checks);
  return checks;
};

window.runReducedMotionCheck = () => {
  const assert = (condition: boolean, message: string) => {
    if (!condition) throw new Error(message);
  };
  assert(matchMedia("(prefers-reduced-motion: reduce)").matches, "browser did not emulate reduced motion");
  const sessionRows = [...document.querySelectorAll<HTMLElement>("[data-workspace-id] .group")]
    .filter((row) => row.querySelector(":scope > button > span[title]") &&
      !row.querySelector(":scope > button[aria-expanded], :scope > button[aria-label]"));
  assert(sessionRows.length === 120, `expected 120 production session rows, got ${sessionRows.length}`);
  const movingRows = sessionRows.filter((row) => {
    const style = getComputedStyle(row);
    return style.transitionDuration !== "0s" || style.transform !== "none";
  });
  assert(movingRows.length === 0, `${movingRows.length} session rows still animate under reduced motion`);
  return { reducedMotion: true, rowCount: sessionRows.length, movingRows: movingRows.length };
};
