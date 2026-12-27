"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { areas, modulesByArea } from "@/content/content";
import { Icon } from "./Icon";

export function ModulesExplorer() {
  const [active, setActive] = useState(areas[0].id);
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % areas.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (index - 1 + areas.length) % areas.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = areas.length - 1;
    else return;
    e.preventDefault();
    setActive(areas[next].id);
    tabRefs.current[next]?.focus();
  };

  const activeArea = areas.find((a) => a.id === active) ?? areas[0];
  const modules = modulesByArea[activeArea.id] ?? [];

  return (
    <div className="explorer">
      <div className="explorer-tabs" role="tablist" aria-label="Module areas" aria-orientation="vertical">
        <h3 className="explorer-all" role="presentation">
          <Icon name="dashboard" size={24} />
          All Modules
        </h3>
        {areas.map((area, i) => {
          const selected = area.id === active;
          return (
            <button
              key={area.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              id={`${baseId}-tab-${area.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`${baseId}-panel`}
              tabIndex={selected ? 0 : -1}
              className={`explorer-tab${selected ? " is-active" : ""}`}
              onClick={() => setActive(area.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <span className="explorer-tab-icon">
                <Icon name={area.icon} size={24} />
              </span>
              <span className="explorer-tab-text">
                <span className="explorer-tab-title">{area.title}</span>
                <span className="explorer-tab-count">
                  {(modulesByArea[area.id] ?? []).length} module
                  {(modulesByArea[area.id] ?? []).length === 1 ? "" : "s"}
                </span>
              </span>
              <Icon name="chevronRight" size={20} className="explorer-tab-go" />
            </button>
          );
        })}
      </div>

      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeArea.id}`}
        className="explorer-panel"
        tabIndex={0}
      >
        <div className="explorer-head">
          <span className="explorer-head-icon">
            <Icon name={activeArea.icon} size={34} />
          </span>
          <div>
            <h3 className="explorer-title">{activeArea.title}</h3>
            <p className="explorer-summary">{activeArea.summary}</p>
          </div>
        </div>
        <div className="module-grid">
          {modules.map((m) => (
            <article key={m.title} className="module-card">
              <header className="module-head">
                <span className="module-icon">
                  <Icon name={m.icon} size={28} />
                </span>
                <div>
                  <h4>{m.title}</h4>
                  <p className="module-lead">{m.lead}</p>
                </div>
              </header>
              <ul className="check-list">
                {m.functions.map((f) => (
                  <li key={f}>
                    <Icon name="check" size={16} />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <p className="module-value">
                {m.value}
              </p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
