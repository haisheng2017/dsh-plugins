CUR.CSS = `
.cur-root {
  --cur-gutter: 24px;
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 14px;
  line-height: 1.6;
  container: cur / inline-size;
}

.cur-root *,
.cur-root *::before,
.cur-root *::after {
  box-sizing: border-box;
}

.cur-root h1,
.cur-root h2,
.cur-root h3,
.cur-root p,
.cur-root pre {
  margin: 0;
  padding: 0;
}

.cur-root pre,
.cur-root code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
}

.cur-header {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 28px var(--cur-gutter) 12px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}

html[data-platform='darwin'] .cur-header {
  padding-top: max(52px, calc(28px + var(--dsh-frame-top-clearance, 0px)));
}

.cur-heading {
  flex: 1 1 260px;
  min-width: 0;
}

.cur-heading h1 {
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
}

.cur-heading p {
  margin-top: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-header-actions,
.cur-actions {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cur-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background-color: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.cur-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.cur-btn--primary {
  border-color: transparent;
  background-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-base));
}

.cur-root button:focus-visible,
.cur-root input:focus-visible,
.cur-root select:focus-visible,
.cur-root summary:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 2px;
}

.cur-input,
.cur-select {
  min-width: 0;
  height: 32px;
  padding: 0 9px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background-color: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
}

.cur-input {
  width: 100%;
}

.cur-select {
  width: 100%;
  max-width: 420px;
}

.cur-filter {
  width: min(220px, 100%);
  margin-left: auto;
}

.cur-input:focus-visible,
.cur-select:focus-visible {
  border-color: var(--dsw-alias-brand-primary);
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 1px;
}

.cur-input::placeholder {
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
}

.cur-progress {
  flex: none;
  height: 2px;
  overflow: hidden;
  background: var(--dsw-alias-border-l1);
}

.cur-progress i {
  display: block;
  width: 35%;
  height: 100%;
  background: var(--dsw-alias-brand-primary);
  animation: cur-indeterminate 1.2s ease-in-out infinite;
}

@keyframes cur-indeterminate {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(300%); }
}

.cur-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 18px var(--cur-gutter) 40px;
}

.cur-content {
  display: grid;
  gap: 16px;
  max-width: 960px;
  margin: 0 auto;
}

.cur-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
  gap: 10px;
}

.cur-stat {
  display: grid;
  gap: 2px;
  min-width: 0;
  padding: 12px 14px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}

.cur-stat-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}

.cur-stat-value {
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.cur-stat-sub {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}

.cur-card {
  display: grid;
  gap: 12px;
  min-width: 0;
  padding: 16px 18px 18px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}

.cur-usage-meters {
  display: grid;
  gap: 10px;
}

.cur-usage-row {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.cur-usage-row-head,
.cur-usage-events-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.cur-usage-row-head {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-usage-row-head span:last-child {
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.cur-usage-bar {
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dsw-alias-border-l1);
}

.cur-usage-bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--dsw-alias-brand-primary);
}

.cur-usage-fact {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}

.cur-usage-fact-label {
  color: var(--dsw-alias-label-secondary);
}

.cur-usage-events {
  display: grid;
  gap: 6px;
  padding-top: 10px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}

.cur-usage-events-head {
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
}

.cur-usage-events-head span:last-child {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 400;
}

.cur-usage-tokens {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 8px 12px;
}

.cur-usage-token {
  display: grid;
  gap: 1px;
  min-width: 0;
}

.cur-usage-token-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}

.cur-usage-token-value {
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.cur-card-head {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.cur-card-head h2 {
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
}

.cur-card-head p {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-card-head--split {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.cur-card-head--split > div {
  min-width: 0;
}

.cur-notices {
  display: grid;
  gap: 8px;
}

.cur-notice {
  display: grid;
  gap: 2px;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-left-width: 3px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.cur-notice--info {
  border-left-color: var(--dsw-alias-brand-primary);
}

.cur-notice--success {
  border-left-color: var(--dsw-alias-state-success-primary);
}

.cur-notice--warning {
  border-left-color: var(--dsw-alias-state-warn-primary);
}

.cur-notice--error {
  border-left-color: var(--dsw-alias-state-error-primary);
}

.cur-notice-title {
  font-size: 13px;
  font-weight: 600;
}

.cur-notice-body {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-state {
  display: grid;
  gap: 12px;
  align-content: start;
  padding: 24px 0;
}

.cur-state-title {
  font-size: 16px;
  line-height: 24px;
  font-weight: 600;
}

.cur-state-body {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-state-actions {
  display: flex;
  gap: 8px;
}

.cur-signedout {
  display: grid;
  gap: 12px;
  max-width: 720px;
}

.cur-signedout h2 {
  font-size: 16px;
  line-height: 24px;
  font-weight: 600;
}

.cur-signedout p {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-command {
  padding: 10px 12px;
  overflow-x: auto;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}

.cur-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-form-row,
.cur-field {
  display: grid;
  gap: 6px;
  min-width: 0;
  max-width: 720px;
}

.cur-field-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-test-output {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.cur-result-block {
  display: grid;
  gap: 4px;
  min-width: 0;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
}

.cur-result-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-result-text {
  max-height: 280px;
  overflow: auto;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.cur-details summary {
  margin-bottom: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}

.cur-test-success {
  color: var(--dsw-alias-state-success-primary);
  font-size: 12px;
  line-height: 18px;
}

.cur-model-list {
  display: grid;
  gap: 4px;
  max-height: 360px;
  padding-top: 10px;
  overflow: auto;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}

.cur-model {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-width: 0;
  padding: 8px 10px;
  border: 0.5px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.cur-model--selected {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-2);
}

.cur-model:disabled {
  opacity: 0.6;
  cursor: default;
}

.cur-model-main {
  display: grid;
  gap: 1px;
  min-width: 0;
}

.cur-model-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.cur-model-id {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  overflow-wrap: anywhere;
}

.cur-model-meta {
  flex: none;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}

.cur-badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
  color: var(--dsw-alias-brand-primary);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
}

.cur-empty {
  padding: 10px 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-footer {
  display: grid;
  gap: 4px;
  padding-top: 12px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

@media (hover: hover) {
  .cur-btn:hover:not(:disabled) {
    background-color: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
  }

  .cur-btn--primary:hover:not(:disabled) {
    background-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary));
  }

  .cur-model:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
  }
}

@media (pointer: coarse) {
  .cur-input,
  .cur-select {
    height: 36px;
    font-size: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cur-progress i {
    width: 100%;
    animation: none;
    opacity: 0.55;
  }

  .cur-btn {
    transition: none;
  }
}

@container cur (max-width: 620px) {
  .cur-header,
  .cur-body {
    --cur-gutter: 16px;
  }

  .cur-header {
    padding-top: 22px;
  }

  html[data-platform='darwin'] .cur-header {
    padding-top: max(52px, calc(22px + var(--dsh-frame-top-clearance, 0px)));
  }

  .cur-body {
    padding-bottom: 28px;
  }

  .cur-card {
    padding: 14px;
  }

  .cur-card-head--split {
    align-items: stretch;
  }

  .cur-filter {
    width: 100%;
    margin-left: 0;
  }

  .cur-model {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .cur-model-meta {
    white-space: normal;
  }
}
`
