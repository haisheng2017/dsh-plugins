/* Styles for the A-share index panel. Host tokens for surfaces and text; class names carry the ash- prefix. */
ASH.CSS = `
.ash-root {
  --ash-gutter: 20px;
  /* A-share convention: red for a rise, green for a fall. */
  --ash-up: #d92d20;
  --ash-down: #0f9d58;
  --ash-price: #b7791f;
  /* Bars stay neutral; the price line is amber. */
  --ash-bar: var(--dsw-alias-label-secondary);
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 14px;
  line-height: 1.6;
  /* The breakpoints below follow the panel's own width, not the window's. */
  container-type: inline-size;
}

body[data-ds-dark-theme] .ash-root {
  --ash-up: #ff6b5e;
  --ash-down: #34c27b;
  --ash-price: #f0b429;
}

.ash-root *,
.ash-root *::before,
.ash-root *::after {
  box-sizing: border-box;
}

.ash-root h1,
.ash-root h2,
.ash-root p {
  margin: 0;
}

/* Header: the title on the left, the toolbar on the right. On macOS desktop the traffic
   lights and, while the sidebar is collapsed, its reopen controls sit in the window's top
   strip; the frame publishes that strip's height as --dsh-frame-top-clearance, and the
   header starts below it (never less than the sidebar's own 52px strip), so the title and
   the toolbar never land under the window buttons in either sidebar state. The row marks
   itself data-window-drag so its blank area drags the window; its controls stay clickable. */
.ash-header {
  flex: none;
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  /* The host entry pages' 28px top inset, so this title sits level with theirs. */
  padding: 28px var(--ash-gutter) 12px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2));
}

html[data-platform='darwin'] .ash-header {
  padding-top: max(52px, calc(28px + var(--dsh-frame-top-clearance, 0px)));
}

.ash-heading {
  flex: 1 1 240px;
  min-width: 0;
}

.ash-heading h1 {
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
}

.ash-heading p {
  margin-top: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.ash-toolbar {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* Controls follow the host button geometry. */
.ash-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
}

.ash-btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.ash-btn--outline {
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
}

.ash-btn--ghost {
  height: 24px;
  padding: 0 8px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}

.ash-btn:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-active, var(--dsw-alias-bg-layer-2));
}

.ash-seg {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-bg-layer-2);
}

.ash-seg button {
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: var(--dsw-radius-xs, 4px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}

.ash-seg button[aria-pressed='true'] {
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}

.ash-btn:focus-visible,
.ash-seg button:focus-visible,
.ash-tab:focus-visible,
.ash-legend:focus-visible,
.ash-svg:focus-visible {
  outline: var(--dsw-focus-ring-width, 1.5px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 1px;
}

@media (hover: hover) {
  .ash-btn:hover:not(:disabled),
  .ash-seg button:hover,
  .ash-tab:hover,
  .ash-legend:hover {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
  }
}

/* Indeterminate progress for the one operation the reader waits for; it lies on the
   header's bottom edge so showing it never moves the content below. */
.ash-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  overflow: hidden;
}

.ash-progress i {
  position: absolute;
  inset: 0;
  width: 40%;
  background: var(--dsw-alias-brand-primary);
  animation: ash-progress 1.2s ease-in-out infinite;
}

@keyframes ash-progress {
  from { transform: translateX(-100%); }
  to { transform: translateX(250%); }
}

.ash-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  min-height: 0;
  padding: 16px var(--ash-gutter) 24px;
  overflow-y: auto;
  scrollbar-gutter: stable;
}

.ash-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.ash-banner {
  padding: 8px 12px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.ash-banner--error {
  color: var(--dsw-alias-state-error-primary);
}

/* Index cards double as the tab list. */
.ash-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.ash-tab {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 12px 14px;
  border: 0;
  border-radius: var(--dsw-radius-lg, 12px);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.ash-tab--on {
  background: var(--dsw-alias-bg-base);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary);
}

.ash-tab-name {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}

.ash-tab-name small {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.ash-tab-points {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 22px;
  line-height: 30px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ash-tab-points em {
  font-size: 13px;
  font-style: normal;
  font-weight: 400;
}

.ash-tab-meta {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-tab-kv {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}

.ash-tab-kv b {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ash-tab-failed {
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.ash-pos {
  color: var(--ash-up);
}

.ash-neg {
  color: var(--ash-down);
}

.ash-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 20px;
  padding: 10px 14px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-1);
}

.ash-kv {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-size: 13px;
  line-height: 20px;
}

.ash-kv-label {
  color: var(--dsw-alias-label-secondary);
}

.ash-kv b {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ash-readout-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-readout-title {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-pinned {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-warnings {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--dsw-alias-state-warn-primary);
  font-size: 12px;
  line-height: 18px;
}

.ash-hints {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-config {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 680px;
  padding: 16px 18px 14px;
  border-radius: var(--dsw-radius-lg, 12px);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 13px;
  line-height: 20px;
}

.ash-config-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ash-config-head h3 {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
}

.ash-config-head p,
.ash-config-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

/* One field: its name and note on the left, its control on the right. */
.ash-config-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: start;
  gap: 4px 24px;
}

.ash-config-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.ash-config-label {
  font-weight: 500;
}

.ash-config-control {
  width: 100%;
  min-width: 0;
  padding: 6px 10px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
}

.ash-config-control:disabled {
  opacity: 0.55;
}

.ash-config-control:focus-visible {
  outline: var(--dsw-focus-ring-width, 1.5px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 1px;
}

.ash-config-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding-top: 14px;
  border-top: var(--dsh-hairline-width, 0.5px) solid var(--dsw-alias-border-l1);
}

.ash-config-apply {
  margin-left: auto;
}

@container (max-width: 480px) {
  .ash-config-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .ash-config-apply {
    margin-left: 0;
  }
}

.ash-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ash-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 12px 14px 10px;
  border-radius: var(--dsw-radius-lg, 12px);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
}

.ash-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 4px 12px;
}

.ash-card-title h2 {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
}

.ash-card-title p {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-legends {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.ash-card-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
}

.ash-legend {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
}

button.ash-legend {
  cursor: pointer;
}

.ash-legend[aria-pressed='false'] {
  opacity: 0.45;
}

.ash-legend i,
.ash-tip i {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.ash-plot {
  position: relative;
  min-width: 0;
}

.ash-svg {
  display: block;
  cursor: crosshair;
  touch-action: pan-y;
}

.ash-svg:focus-visible {
  outline-offset: -2px;
}

.ash-gridline {
  stroke: var(--dsw-alias-border-l1);
  stroke-width: 0.5;
}

.ash-zero {
  stroke: var(--dsw-alias-border-l2);
  stroke-width: 1;
}

.ash-axis-text {
  fill: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.ash-bar {
  opacity: 0.9;
}

/* A bar that sums fewer funds than the index has. */
.ash-bar--partial {
  opacity: 0.5;
}

/* While one day is under the crosshair, the other bars step back. */
.ash-svg--focus .ash-bar {
  opacity: 0.32;
}

.ash-svg--focus .ash-bar--partial {
  opacity: 0.2;
}

.ash-line {
  fill: none;
  stroke-width: 1.6;
  stroke-linejoin: round;
  stroke-linecap: round;
}

/* The price line over the bars, told apart from them without relying on colour. */
.ash-line--alt {
  stroke-dasharray: 5 3;
}

.ash-cursor {
  stroke: var(--dsw-alias-label-secondary);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.ash-dot {
  stroke: var(--dsw-alias-bg-base);
  stroke-width: 1.5;
}

.ash-tip {
  position: absolute;
  top: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 10px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--dsw-elevation-soft, 0 4px 12px rgb(0 0 0 / 12%));
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  pointer-events: none;
}

.ash-tip[data-side='left'] {
  transform: translateX(-100%);
}

.ash-tip strong {
  font-weight: 500;
}

.ash-tip > span {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
}

.ash-tip-label {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ash-tip b {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}

.ash-notes {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 160px;
  padding: 24px;
  color: var(--dsw-alias-label-secondary);
  text-align: center;
}

.ash-dim {
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}

@container (max-width: 720px) {
  /* A container query cannot restyle its own container, so the gutter moves on the rows that read it. */
  .ash-header,
  .ash-body {
    --ash-gutter: 14px;
  }

  .ash-tabs {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ash-progress i {
    width: 100%;
    animation: none;
    opacity: 0.5;
  }
}
`
