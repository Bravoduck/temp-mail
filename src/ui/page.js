import { escapeHtml } from "../utils/common.js";
import { isValidUsername, parseMailboxInput } from "../utils/validation.js";

export function renderPage(cfg) {
  const domain = escapeHtml(cfg.domain);
  const maxEmails = String(cfg.maxEmailsPerInbox);
  const jsDomain = JSON.stringify(cfg.domain);
  const jsMaxEmails = JSON.stringify(maxEmails);

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover">
  <title>Temp Mail @${domain}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Comfortaa:wght@700&family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --ink: #1A1A1A;
      --cream: #FFFDF5;
      --white: #FFFFFF;
      --blue: #BCE6F4;
      --yellow: #FFD644;
      --peach: #FAD6A5;
      --mint: #A8E6CF;
      --red: #E53935;
      --orange: #FAAE2B;
      --green: #10B981;
      --radius-lg: 18px;
      --radius-md: 12px;
      --radius-sm: 10px;
      --border: 3px solid var(--ink);
      --border-sm: 2.5px solid var(--ink);
      --shadow-lg: 7px 7px 0px var(--ink);
      --shadow-md: 4px 4px 0px var(--ink);
      --shadow-sm: 3px 3px 0px var(--ink);
    }

    * {
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
    }

    html {
      -webkit-text-size-adjust: 100%;
      scroll-behavior: smooth;
    }

    body {
      margin: 0;
      min-height: 100vh;
      color: var(--ink);
      background-color: var(--cream);
      background-image: radial-gradient(rgba(26, 26, 26, 0.08) 1px, transparent 1px);
      background-size: 24px 24px;
      overflow-x: hidden;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
      padding-bottom: env(safe-area-inset-bottom, 24px);
    }

    h1, h2, h3, .brand-title, .sticker {
      font-family: "Comfortaa", "Plus Jakarta Sans", cursive, sans-serif;
      font-weight: 700;
    }

    .mono, .address-pill, .domain-suffix, .quota-row strong, .mail-time, .chip {
      font-family: "Space Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }

    button, input, select {
      font: inherit;
      color: inherit;
    }

    button {
      cursor: pointer;
      user-select: none;
    }

    button:disabled {
      opacity: 0.48;
      cursor: not-allowed;
      transform: none !important;
      box-shadow: var(--shadow-sm) !important;
    }

    .ico {
      width: 18px;
      height: 18px;
      stroke: currentColor;
      stroke-width: 2.3;
      stroke-linecap: round;
      stroke-linejoin: round;
      fill: none;
      flex-shrink: 0;
      display: inline-block;
      vertical-align: middle;
    }
    .ico-lg {
      width: 30px;
      height: 30px;
      stroke-width: 2.2;
    }

    .marquee {
      background: var(--orange);
      border-bottom: var(--border);
      overflow: hidden;
      padding: 9px 0;
      position: relative;
      z-index: 20;
    }
    .marquee-inner {
      display: flex;
      width: max-content;
      animation: scrollX 90s linear infinite;
      will-change: transform;
    }
    .marquee-inner span {
      white-space: nowrap;
      flex: none;
      padding: 0 28px;
      font-family: "Space Mono", monospace;
      font-weight: 700;
      font-size: 13px;
      letter-spacing: -0.2px;
    }
    .marquee::before,
    .marquee::after {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      width: 56px;
      z-index: 3;
      pointer-events: none;
    }
    .marquee::before {
      left: 0;
      background: linear-gradient(to right, var(--orange), transparent);
    }
    .marquee::after {
      right: 0;
      background: linear-gradient(to left, var(--orange), transparent);
    }
    @keyframes scrollX {
      to { transform: translateX(-50%); }
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      width: min(1240px, calc(100% - 32px));
      margin: 22px auto 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }
    .brand-mark {
      width: 54px;
      height: 54px;
      flex-shrink: 0;
      display: grid;
      place-items: center;
      background: var(--yellow);
      border: var(--border);
      border-radius: 15px;
      box-shadow: var(--shadow-md);
      transition: transform 0.2s cubic-bezier(0.2, 1.3, 0.4, 1);
    }
    .brand-mark:hover {
      transform: rotate(-6deg) scale(1.05);
    }
    .brand-text {
      min-width: 0;
    }
    .brand h1 {
      margin: 0;
      font-size: 24px;
      letter-spacing: -0.6px;
      line-height: 1.15;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .brand p {
      margin: 3px 0 0;
      font-size: 12.5px;
      font-weight: 700;
      opacity: 0.82;
    }

    .top-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: var(--white);
      border: var(--border-sm);
      border-radius: 999px;
      padding: 7px 14px;
      font-size: 12.5px;
      font-weight: 800;
      box-shadow: var(--shadow-sm);
      white-space: nowrap;
    }
    .status-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #9aa3ad;
      border: 2px solid var(--ink);
      transition: background-color 0.25s ease;
    }
    .status[data-mode="online"] .status-dot {
      background: var(--green);
      box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.25);
    }
    .status[data-mode="loading"] .status-dot {
      background: var(--orange);
      animation: pulseDot 1s ease-in-out infinite;
    }
    .status[data-mode="error"] .status-dot {
      background: var(--red);
    }
    .status[data-mode="offline"] .status-dot {
      background: var(--red);
      box-shadow: 0 0 0 3px rgba(229, 57, 53, 0.22);
    }
    .status[data-mode="offline"] #statusText {
      color: #C62828;
    }
    @keyframes pulseDot {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.3); }
    }

    .lang-switch {
      display: inline-flex;
      gap: 4px;
      background: var(--white);
      border: var(--border-sm);
      border-radius: 999px;
      padding: 3px;
      box-shadow: var(--shadow-sm);
    }
    .lang-btn {
      border: 0;
      background: transparent;
      border-radius: 999px;
      padding: 5px 13px;
      font-weight: 800;
      font-size: 12px;
      transition: background-color 0.15s, color 0.15s;
    }
    .lang-btn.active {
      background: var(--ink);
      color: var(--white);
    }

    .mobile-tabs {
      display: none;
      gap: 10px;
      width: min(1240px, calc(100% - 32px));
      margin: 16px auto 0;
    }
    .tab-btn {
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background: var(--white);
      border: var(--border-sm);
      border-radius: var(--radius-md);
      padding: 11px 12px;
      font-weight: 800;
      font-size: 13.5px;
      box-shadow: var(--shadow-sm);
      transition: transform 0.1s, box-shadow 0.1s, background-color 0.15s;
    }
    .tab-btn:active {
      transform: translate(2px, 2px);
      box-shadow: 1px 1px 0 var(--ink);
    }
    .tab-btn.active {
      background: var(--ink);
      color: var(--white);
    }
    .tab-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 999px;
      background: var(--red);
      color: var(--white);
      font-family: "Space Mono", monospace;
      font-size: 11px;
      font-weight: 700;
      border: 2px solid var(--ink);
      flex: none;
    }
    .tab-btn.active .tab-badge {
      border-color: var(--white);
    }

    .app {
      width: min(1240px, calc(100% - 32px));
      margin: 24px auto 48px;
    }
    .workspace-grid {
      display: grid;
      grid-template-columns: 400px minmax(0, 1fr);
      gap: 26px;
      align-items: stretch;
    }
    .left-col, .right-col {
      display: grid;
      gap: 26px;
      min-width: 0;
    }
    .right-col {
      grid-template-rows: 1fr auto;
    }

    .card {
      position: relative;
      background: var(--white);
      border: var(--border);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-lg);
      padding: 24px;
      min-width: 0;
      transition: transform 0.18s ease;
    }
    .card.blue { background: var(--blue); }
    .card.yellow { background: var(--yellow); }
    .card.peach { background: var(--peach); }
    .card.mint { background: var(--mint); }

    .card-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
    }
    .card-title-group {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }
    .card-emoji {
      width: 56px;
      height: 56px;
      flex-shrink: 0;
      display: grid;
      place-items: center;
      background: var(--white);
      border: var(--border);
      border-radius: 16px;
      box-shadow: var(--shadow-md);
      color: var(--ink);
    }
    .card h2 {
      margin: 0;
      font-size: 24px;
      line-height: 1.2;
      letter-spacing: -0.5px;
    }
    .card .desc {
      margin: 0 0 18px;
      font-size: 13.5px;
      line-height: 1.55;
      font-weight: 600;
      color: rgba(26, 26, 26, 0.88);
    }

    .sticker {
      position: absolute;
      top: -15px;
      right: 18px;
      background: var(--white);
      border: 2.5px solid var(--red);
      color: var(--red);
      font-weight: 700;
      font-size: 12px;
      padding: 5px 13px;
      border-radius: 10px;
      transform: rotate(3deg);
      box-shadow: var(--shadow-sm);
      white-space: nowrap;
      z-index: 5;
    }
    .sticker-hidden {
      display: none !important;
    }

    .kicker {
      margin: 0 0 4px;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.9px;
      opacity: 0.75;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background: var(--white);
      border: var(--border-sm);
      border-radius: var(--radius-md);
      padding: 11px 16px;
      font-weight: 800;
      font-size: 14px;
      line-height: 1.2;
      box-shadow: var(--shadow-md);
      transition: transform 0.1s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.1s cubic-bezier(0.2, 0.8, 0.2, 1), background-color 0.15s;
      text-decoration: none;
      color: var(--ink);
      white-space: nowrap;
    }
    .btn:hover:not(:disabled) {
      transform: translate(-1.5px, -1.5px);
      box-shadow: 5.5px 5.5px 0px var(--ink);
    }
    .btn:active:not(:disabled) {
      transform: translate(2.5px, 2.5px);
      box-shadow: 1.5px 1.5px 0px var(--ink);
    }
    .btn-primary {
      background: var(--ink);
      color: var(--white);
    }
    .btn-primary:hover:not(:disabled) {
      background: #2b2b2b;
    }
    .btn-danger {
      background: #FFE2DF;
      color: #9E1C18;
    }
    .btn-otp {
      background: var(--mint);
    }
    .btn-otp span {
      font-family: "Space Mono", monospace;
      font-weight: 700;
      letter-spacing: 0.4px;
    }
    .btn-small {
      padding: 8px 12px;
      font-size: 13px;
      border-radius: var(--radius-sm);
      box-shadow: var(--shadow-sm);
    }
    .btn-small:hover:not(:disabled) {
      box-shadow: 4px 4px 0px var(--ink);
    }

    .btn-row {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 10px;
      margin-top: 14px;
    }

    .field-label {
      display: block;
      margin: 0 0 8px;
      font-size: 12.5px;
      font-weight: 800;
    }
    .input-shell {
      display: flex;
      align-items: stretch;
      background: var(--white);
      border: var(--border-sm);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-md);
      overflow: hidden;
      transition: box-shadow 0.18s ease, border-color 0.18s ease;
    }

    .input-shell input {
      flex: 1 1 140px;
      min-width: 0;
      border: 0;
      outline: 0;
      background: transparent;
      padding: 12px 14px;
      font-family: "Space Mono", monospace;
      font-weight: 700;
      font-size: 14.5px;
      color: var(--ink);
    }
    .input-shell input::placeholder {
      color: #888;
      font-weight: 400;
    }
    .domain-suffix {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 12px;
      background: #FFF4CE;
      border-left: var(--border-sm);
      border-radius: 0 10px 10px 0; 
      font-size: 12.5px;
      font-weight: 700;
      white-space: nowrap;
      color: var(--ink);
      flex-shrink: 0;
    }
    .input-shell.invalid {
      border-color: var(--red);
      box-shadow: 4px 4px 0 var(--red);
    }

    .form-error {
      display: none;
      margin-top: 10px;
      background: #FFE2DF;
      border: 2.5px solid var(--red);
      border-radius: var(--radius-sm);
      padding: 9px 12px;
      font-size: 12.5px;
      font-weight: 700;
      color: #A31B16;
    }
    .form-error.show {
      display: block;
    }

    .address-strip {
      margin-top: 18px;
      background: rgba(255, 255, 255, 0.78);
      border: 2.5px dashed var(--ink);
      border-radius: var(--radius-md);
      padding: 14px;
      display: none;
    }
    .address-strip.show {
      display: block;
      animation: fadeSlideIn 0.25s ease;
    }
    ::-webkit-scrollbar { width: 10px; height: 10px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb {
      background: var(--ink);
      border: 2px solid var(--cream);
      border-radius: 999px;
      background-clip: padding-box;
    }
    ::-webkit-scrollbar-thumb:hover { background: var(--orange); }
    ::-webkit-scrollbar-thumb:active { background: var(--orange); }
    ::-webkit-scrollbar-corner { background: transparent; }
    * { scrollbar-width: thin; scrollbar-color: var(--ink) transparent; }
    .address-pill::-webkit-scrollbar { height: 6px; }
    .address-pill::-webkit-scrollbar-thumb { border-width: 1px; }

    .address-pill {
      display: block;
      font-size: 15px;
      font-weight: 700;
      background: var(--white);
      border: 2px solid var(--ink);
      border-radius: 8px;
      padding: 8px 10px;
      margin: 6px 0 8px;
      white-space: nowrap;
      overflow-x: auto;
      scrollbar-width: thin;
      box-shadow: 2px 2px 0 var(--ink);
    }
    .address-sub {
      margin: 0 0 10px;
      font-size: 12.5px;
      line-height: 1.5;
      font-weight: 600;
    }
    .address-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }

    .toolbar-filters {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 10px;
    }
    .toolbar-filters .search {
      grid-column: 1 / -1;
    }
    .toolbar-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 14px;
    }
    .toolbar-actions .btn {
      width: 100%;
      justify-content: center;
    }
    .toolbar-actions .btn {
      flex: 1 1 auto;
    }

    .search, .control {
      background: var(--white);
      border: var(--border-sm);
      border-radius: var(--radius-sm);
      padding: 9px 12px;
      font-size: 13px;
      font-weight: 700;
      box-shadow: var(--shadow-sm);
      outline: 0;
      min-width: 0;
      transition: box-shadow 0.15s;
    }
    .search:focus, .control:focus {
      box-shadow: var(--shadow-sm), 0 0 0 3px rgba(26, 26, 26, 0.15);
    }
    .control {
      cursor: pointer;
    }

    .toggle .switch {
      width: 34px;
      height: 20px;
      border: 2px solid var(--ink);
      border-radius: 999px;
      background: #E5E7EB;
      position: relative;
      transition: background-color 0.2s;
      flex: none;
    }
    .toggle .switch:after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--ink);
      transition: transform 0.2s cubic-bezier(0.2, 1.2, 0.3, 1), background-color 0.2s;
    }
    .toggle.active .switch {
      background: var(--green);
    }
    .toggle.active .switch:after {
      transform: translateX(14px);
      background: var(--white);
    }

    .quota {
      margin: 0 0 14px;
      background: rgba(255, 255, 255, 0.72);
      border: var(--border-sm);
      border-radius: var(--radius-md);
      padding: 10px 13px;
    }
    .quota-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      font-weight: 800;
      margin-bottom: 6px;
    }
    .quota-bar {
      height: 13px;
      border: 2px solid var(--ink);
      border-radius: 999px;
      background: var(--white);
      overflow: hidden;
    }
    .quota-bar span {
      display: block;
      height: 100%;
      width: 0%;
      background: var(--green);
      transition: width 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    .refresh-badge {
      width: 38px;
      height: 38px;
      border-radius: 11px;
      background: var(--white);
      border: var(--border-sm);
      box-shadow: var(--shadow-sm);
      display: grid;
      place-items: center;
      opacity: 0.45;
      transition: opacity 0.25s ease, background-color 0.25s ease, transform 0.25s ease;
      flex-shrink: 0;
    }
    .refresh-badge.spin {
      opacity: 1;
      background: #FFF4CE;
    }
    .refresh-badge.spin svg,
    .btn.is-refreshing .refresh-ico {
      animation: smoothSpin 0.85s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
    }
    @keyframes smoothSpin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    .mail-list {
      display: grid;
      gap: 10px;
      max-height: 520px;
      overflow-y: auto;
      padding: 2px 4px 6px 2px;
      overscroll-behavior: contain;
      transition: opacity 0.25s ease;
    }
    .mail-item {
      width: 100%;
      text-align: left;
      background: var(--white);
      border: var(--border-sm);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-sm);
      padding: 13px 14px;
      display: grid;
      gap: 6px;
      transition: transform 0.12s ease, box-shadow 0.12s ease, background-color 0.15s ease;
    }
    .mail-item:hover {
      transform: translate(-1.5px, -1.5px);
      box-shadow: 4.5px 4.5px 0px var(--ink);
    }
    .mail-item.active {
      background: #FFF3C4;
      border-width: 3px;
    }
    .mail-title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .mail-subject {
      font-weight: 800;
      font-size: 14.5px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }
    .mail-item.unread .mail-subject::before {
      content: "";
      display: inline-block;
      width: 9px;
      height: 9px;
      margin-right: 8px;
      border-radius: 50%;
      background: var(--red);
      border: 1.5px solid var(--ink);
      vertical-align: middle;
    }
    .mail-time {
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      opacity: 0.7;
      flex-shrink: 0;
    }
    .mail-from {
      font-size: 12.5px;
      font-weight: 700;
      color: #374151;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mail-snippet {
      font-size: 12.5px;
      line-height: 1.45;
      color: #4B5563;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 2px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border: 2px solid var(--ink);
      border-radius: 999px;
      padding: 1px 9px;
      font-size: 10.5px;
      font-weight: 700;
      background: var(--white);
    }
    .chip.warn {
      background: #FFE8B3;
    }

    .viewer-body {
      min-height: 360px;
      transition: opacity 0.2s ease;
      display: flex;
      flex-direction: column;
    }
    #messageCard {
      display: flex;
      flex-direction: column;
    }
    #messageCard .viewer-body {
      flex: 1;
    }
    .viewer-body .empty {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .viewer-body.loading {
      opacity: 0.55;
      pointer-events: none;
    }
    .mobile-back-btn {
      display: none;
      margin-bottom: 14px;
      width: 100%;
    }
    .message-title {
      margin: 0 0 12px;
      font-size: 21px;
      line-height: 1.3;
      overflow-wrap: anywhere;
    }
    .viewer-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }
    .detail-meta {
      display: grid;
      grid-template-columns: 100px minmax(0, 1fr);
      gap: 8px 14px;
      margin: 0 0 16px;
      padding: 14px;
      background: rgba(255, 255, 255, 0.72);
      border: var(--border-sm);
      border-radius: var(--radius-md);
      font-size: 13px;
    }
    .detail-meta strong {
      font-size: 11.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      opacity: 0.75;
    }
    .detail-meta div {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .body-box {
      border: var(--border-sm);
      border-radius: var(--radius-md);
      overflow: hidden;
      background: var(--white);
      box-shadow: var(--shadow-md);
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .body-box.text-mode {
      padding: 18px;
    }
    .mail-body {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font-family: "Space Mono", monospace;
      font-size: 13.5px;
      line-height: 1.65;
    }
    .mail-frame {
      display: block;
      width: 100%;
      flex: 1;
      min-height: 420px;
      border: 0;
      background: var(--white);
    }

    .info-list {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    .info-list li {
      background: rgba(255, 255, 255, 0.75);
      border: var(--border-sm);
      border-radius: var(--radius-md);
      padding: 14px 16px;
      font-size: 13px;
      font-weight: 600;
      line-height: 1.6;
      box-shadow: var(--shadow-sm);
    }

    .empty {
      border: 2.5px dashed var(--ink);
      border-radius: var(--radius-md);
      padding: 36px 20px;
      text-align: center;
      background: rgba(255, 255, 255, 0.58);
    }
    .empty-icon {
      width: 56px;
      height: 56px;
      margin: 0 auto 12px;
      display: grid;
      place-items: center;
      background: var(--white);
      border: var(--border-sm);
      border-radius: 16px;
      box-shadow: var(--shadow-sm);
      animation: floaty 3.2s ease-in-out infinite;
    }
    .empty h3 {
      margin: 0 0 6px;
      font-size: 18px;
    }
    .empty p {
      margin: 0 auto;
      max-width: 380px;
      font-size: 13px;
      font-weight: 600;
      line-height: 1.55;
      opacity: 0.85;
    }
    .empty .btn {
      margin-top: 14px;
    }

    .toast {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 400;
      max-width: min(400px, calc(100% - 32px));
      display: flex;
      gap: 10px;
      align-items: center;
      background: var(--white);
      border: var(--border);
      border-radius: 14px;
      box-shadow: 6px 6px 0 var(--ink);
      padding: 12px 16px;
      font-size: 13.5px;
      font-weight: 800;
      transform: translateY(20px);
      opacity: 0;
      pointer-events: none;
      transition: transform 0.22s cubic-bezier(0.2, 1.2, 0.4, 1), opacity 0.22s;
    }
    .toast.show {
      transform: translateY(0);
      opacity: 1;
    }
    .toast.error {
      border-color: var(--red);
      box-shadow: 6px 6px 0 var(--red);
    }

    .confirm-overlay {
      position: fixed;
      inset: 0;
      z-index: 300;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 18px;
      background: rgba(26, 26, 26, 0.6);
      backdrop-filter: blur(2px);
    }
    .confirm-overlay.show {
      display: flex;
    }
    .confirm-card {
      width: min(480px, 100%);
      background: var(--cream);
      border: var(--border);
      border-radius: var(--radius-lg);
      box-shadow: 9px 9px 0 var(--ink);
      overflow: hidden;
      animation: popIn 0.22s cubic-bezier(0.2, 1.3, 0.4, 1);
    }
    .confirm-top {
      display: flex;
      gap: 14px;
      padding: 20px 20px 6px;
      align-items: flex-start;
    }
    .confirm-icon {
      width: 48px;
      height: 48px;
      display: grid;
      place-items: center;
      background: #FFE2DF;
      border: var(--border-sm);
      border-radius: 14px;
      box-shadow: var(--shadow-sm);
      flex: none;
    }
    .confirm-kicker {
      margin: 0 0 4px;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 1px;
      opacity: 0.65;
    }
    .confirm-title {
      margin: 0;
      font-size: 20px;
    }
    .confirm-desc {
      margin: 6px 0 0;
      font-size: 13px;
      font-weight: 600;
      line-height: 1.55;
    }
    .confirm-preview {
      margin: 14px 20px 0;
      border: var(--border-sm);
      border-radius: var(--radius-md);
      background: var(--white);
      padding: 12px 14px;
      font-size: 13px;
      display: none;
    }
    .confirm-preview strong {
      display: block;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      opacity: 0.6;
      margin-bottom: 2px;
    }
    .confirm-preview div {
      font-weight: 700;
      margin-bottom: 10px;
      overflow-wrap: anywhere;
    }
    .confirm-preview div:last-child {
      margin-bottom: 0;
    }
    .confirm-note {
      margin: 12px 20px 0;
      background: #FFE8B3;
      border: var(--border-sm);
      border-radius: var(--radius-md);
      padding: 10px 14px;
      font-size: 12px;
      font-weight: 700;
      display: none;
    }
    .confirm-actions {
      display: flex;
      gap: 10px;
      padding: 18px 20px 20px;
    }
    .confirm-actions .btn {
      flex: 1;
    }

    @keyframes fadeSlideIn {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes popIn {
      from { opacity: 0; transform: scale(0.94) translateY(10px); }
      to { opacity: 1; transform: none; }
    }
    @keyframes floaty {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-6px); }
    }
    @keyframes wiggle {
      0%, 100% { transform: rotate(3deg); }
      30% { transform: rotate(-6deg) scale(1.1); }
      60% { transform: rotate(6deg) scale(1.05); }
    }
    .sticker.wiggle {
      animation: wiggle 0.6s ease;
    }

    .toolbar-actions.hide { display: none; }
    .trash-count {
      background: var(--red);
      color: #fff;
      border: 2px solid var(--ink);
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      padding: 0 6px;
      margin-left: 6px;
    }
    .trash-count[hidden] { display: none !important; }
    .claim-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 14px;
      background: #FFF6D9;
      border: var(--border-sm);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-sm);
      padding: 10px 12px;
      font-size: 13px;
      font-weight: 700;
    }
    .claim-bar[hidden] { display: none !important; }
    .key-input {
      width: calc(100% - 40px);
      margin: 14px 20px 0;
      padding: 12px 14px;
      border: var(--border-sm);
      border-radius: var(--radius-md);
      background: var(--white);
      font-family: "Space Mono", monospace;
      font-size: 13px;
      color: var(--ink);
      box-sizing: border-box;
    }
    .key-error {
      margin: 10px 20px 0;
      font-size: 12.5px;
      font-weight: 700;
      color: var(--red);
      display: none;
    }
    .key-error.show { display: block; }
    body.modal-open { overflow: hidden !important; }
    .key-notice {
      border: 2px dashed var(--ink);
      background: var(--blue);
      border-radius: 12px;
      padding: 8px 12px;
      font-size: 12.5px;
      font-weight: 700;
      line-height: 1.5;
      margin: 14px 20px 0;
    }
    .copy-key-btn { margin-top: 8px; }
    .trash-view { margin-bottom: 14px; }
    .trash-view[hidden] { display: none !important; }
    .mail-list[hidden] { display: none !important; }
    .trash-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 10px;
    }
    .trash-head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .trash-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: var(--white);
      border: var(--border-sm);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-sm);
      padding: 10px 12px;
      margin-bottom: 8px;
    }
    .trash-main { display: grid; gap: 2px; min-width: 0; }
    .trash-main strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .trash-main span { font-size: 12px; opacity: 0.75; }
    .trash-empty { font-size: 13px; font-weight: 700; opacity: 0.75; padding: 8px 2px; }
    .select-bar {
      display: none;
      margin-bottom: 14px;
      background: #FFF6D9;
      border: var(--border-sm);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-sm);
      padding: 10px 12px;
    }
    .select-bar.show {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .select-bar-head {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 2px;
    }
    .select-count {
      font-size: 13px;
      font-weight: 800;
      white-space: nowrap;
    }
    .select-bar .btn {
      width: 100%;
      justify-content: center;
      white-space: nowrap;
      min-width: 0;
    }
    .select-bar-head .btn { width: auto; }
    .mail-check {
      display: none;
      width: 24px;
      height: 24px;
      border: 2.5px solid var(--ink);
      border-radius: 7px;
      background: var(--white);
      color: var(--ink);
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      grid-row: 1 / -1;
      align-self: center;
      box-shadow: 2px 2px 0 var(--ink);
      pointer-events: none;
    }
    .mail-check svg { width: 14px; height: 14px; opacity: 0; }
    .mail-item.checked .mail-check { background: var(--green); }
    .mail-item.checked .mail-check svg { opacity: 1; }
    .mail-item.select-mode { grid-template-columns: auto 1fr; cursor: pointer; }
    .mail-item.select-mode .mail-check { display: flex; }
    .mail-item.select-mode > :not(.mail-check) { grid-column: 2; }
    .mail-item.checked { background: #FFF3C4; }
    @keyframes mailEnter { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
    .mail-item.mail-enter { animation: mailEnter 0.25s ease; }

    @media (max-width: 1040px) {
      .workspace-grid {
        grid-template-columns: 1fr;
        gap: 22px;
      }
      .left-col, .right-col {
        gap: 22px;
        grid-row: auto;
        grid-template-rows: none;
      }
      .info-list {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 768px) {
      .topbar {
        width: calc(100% - 24px);
        margin-top: 14px;
        gap: 12px;
        flex-direction: column;
        align-items: stretch;
      }
      .top-actions {
        justify-content: space-between;
        width: 100%;
      }
      .brand h1 {
        font-size: 20px;
      }
      .brand p {
        font-size: 11.5px;
      }
      .brand-mark {
        width: 46px;
        height: 46px;
        border-radius: 13px;
      }
      .mobile-tabs {
        display: flex;
        width: calc(100% - 24px);
      }
      .app {
        width: calc(100% - 24px);
        margin: 16px auto 36px;
      }

      body[data-mtab="inbox"] #messageCard {
        display: none;
      }
      body[data-mtab="viewer"] #addressCard,
      body[data-mtab="viewer"] #inboxCard {
        display: none;
      }
      .mobile-back-btn {
        display: inline-flex;
      }

      .card {
        padding: 18px 16px;
        border-radius: 16px;
        box-shadow: 5px 5px 0px var(--ink);
      }
      .card h2 {
        font-size: 20px;
      }
      .card .desc {
        font-size: 12.5px;
        margin-bottom: 14px;
      }
      .card-emoji {
        width: 46px;
        height: 46px;
        border-radius: 13px;
      }
      .sticker {
        font-size: 11px;
        padding: 4px 10px;
        top: -12px;
        right: 14px;
      }

      .input-shell input {
        font-size: 16px;
        padding: 11px 12px;
      }
      .domain-suffix {
        font-size: 12px;
        padding: 0 10px;
      }

      .toolbar-filters .search {
        font-size: 15px; 
      }

      .detail-meta {
        grid-template-columns: 1fr;
        gap: 3px;
        padding: 12px;
      }
      .detail-meta strong {
        margin-top: 6px;
      }
      .detail-meta strong:first-child {
        margin-top: 0;
      }
      .mail-frame {
        min-height: 55vh;
      }
      .toast {
        left: 12px;
        right: 12px;
        bottom: 14px;
        max-width: none;
      }
    }

    @media (max-width: 420px) {

      .input-shell {
        flex-direction: row;
      }
      .input-shell input {
        font-size: 13px;
        padding: 10px 10px;
      }
      .domain-suffix {
        font-size: 11px;
        padding: 0 8px;
        border-left: var(--border-sm);
        border-top: 0;
      }

      .viewer-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
      }
      .viewer-actions .btn {
        width: 100%;
      }
    }

    @media (max-width: 380px) {
      .tab-btn {
        font-size: 12px;
        padding: 9px 8px;
        gap: 6px;
      }
      .tab-badge {
        min-width: 20px;
        height: 20px;
        font-size: 10px;
      }
      .brand h1 {
        font-size: 18px;
      }
      .brand p {
        font-size: 11px;
      }
      .address-actions {
        gap: 6px;
      }
      .btn-small {
        padding: 7px 8px;
        font-size: 12px;
      }
      .input-shell input {
        font-size: 12px;
        padding: 9px 8px;
      }
      .domain-suffix {
        font-size: 10px;
        padding: 0 6px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body data-mtab="inbox">

  <div class="marquee" aria-hidden="true">
    <div class="marquee-inner">
      <span data-i18n="marquee"></span>
      <span data-i18n="marquee"></span>
    </div>
  </div>


  <header class="topbar">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <svg class="ico ico-lg" viewBox="0 0 24 24">
          <path d="M16 3c-2.5 0-4.5 1.8-4.9 4.2L9 9c-3.3 0-6 2.7-6 6 0 2.2 1.8 4 4 4h10c2.8 0 5-2.2 5-5 0-1.9-1.1-3.6-2.7-4.4.4-.8.7-1.7.7-2.6 0-2.2-1.8-4-4-4z"/>
          <circle cx="15.5" cy="6.5" r="1" fill="currentColor"/>
          <path d="M19 6.5h3"/>
        </svg>
      </div>
      <div class="brand-text">
        <h1>Temp Mail</h1>
        <p data-i18n="brandSub"></p>
      </div>
    </div>
    <div class="top-actions">
      <div class="status" id="statusBadge" data-mode="idle">
        <span class="status-dot"></span>
        <span id="statusText" data-i18n="statusIdle"></span>
      </div>
      <div class="lang-switch" role="group" aria-label="Language">
        <button class="lang-btn active" id="lang-id" type="button">ID</button>
        <button class="lang-btn" id="lang-en" type="button">EN</button>
      </div>
    </div>
  </header>


  <div class="mobile-tabs" role="tablist">
    <button class="tab-btn active" id="tabInbox" type="button" data-tab="inbox">
      <svg class="ico" viewBox="0 0 24 24"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
      <span data-i18n="tabInbox"></span>
      <span class="tab-badge" id="tabInboxCount">0</span>
    </button>
    <button class="tab-btn" id="tabViewer" type="button" data-tab="viewer">
      <svg class="ico" viewBox="0 0 24 24"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
      <span data-i18n="tabViewer"></span>
    </button>
  </div>


  <main class="app">
    <div class="workspace-grid">

      <div class="left-col">

        <section class="card blue" id="addressCard">
          <div class="card-header-row">
            <div class="card-title-group">
              <div class="card-emoji" aria-hidden="true">
                <svg class="ico ico-lg" viewBox="0 0 24 24"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
              </div>
              <h2 data-i18n="addrTitle"></h2>
            </div>
          </div>
          <p class="desc" data-i18n="addrDesc"></p>

          <label class="field-label" for="username" data-i18n="usernameLabel"></label>
          <div class="input-shell" id="inputShell">
            <input id="username" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" data-i18n-placeholder="usernamePlaceholder">
            <span class="domain-suffix">@${domain}</span>
          </div>
          <div class="form-error" id="formError"></div>

          <div class="btn-row">
            <button class="btn btn-primary" id="createBtn" type="button">
              <svg class="ico" viewBox="0 0 24 24"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
              <span data-i18n="createButton"></span>
            </button>
            <button class="btn" id="randomBtn" type="button">
              <svg class="ico" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="3" ry="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>
              <span data-i18n="randomButton"></span>
            </button>
          </div>

          <div class="address-strip" id="activeAddressCard">
            <p class="kicker" data-i18n="activeAddressLabel"></p>
            <strong class="address-pill" id="activeEmailText">-</strong>
            <p class="address-sub" data-i18n="activeAddressReady"></p>
            <div class="address-actions">
              <button class="btn btn-small" id="copyAddressBtn" type="button">
                <svg class="ico" viewBox="0 0 24 24"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                <span data-i18n="copyAddressButton"></span>
              </button>
              <button class="btn btn-small" id="copyLinkAddressBtn" type="button">
                <svg class="ico" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                <span data-i18n="copyLinkAddressButton"></span>
              </button>
            </div>
          </div>
        </section>


        <section class="card yellow" id="inboxCard">
          <div class="sticker sticker-hidden" id="stickerUnread"></div>
          <div class="card-header-row">
            <div class="card-title-group">
              <div class="card-emoji" aria-hidden="true">
                <svg class="ico ico-lg" viewBox="0 0 24 24"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
              </div>
              <h2 data-i18n="inboxTitle"></h2>
            </div>
            <div class="refresh-badge" id="refreshSpinner" title="Refresh status">
              <svg class="ico" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
            </div>
          </div>
          <p class="desc" id="workspaceMeta" data-i18n="workspaceMetaIdle"></p>

          <div class="toolbar-filters">
            <input class="search" id="searchInput" type="search" data-i18n-placeholder="searchPlaceholder">
            <select class="control" id="filterSelect" aria-label="Filter">
              <option value="all" data-i18n="filterAll"></option>
              <option value="unread" data-i18n="filterUnread"></option>
              <option value="read" data-i18n="filterRead"></option>
              <option value="html" data-i18n="filterHtml"></option>
              <option value="text" data-i18n="filterText"></option>
            </select>
            <select class="control" id="sortSelect" aria-label="Sort">
              <option value="desc" data-i18n="sortNewest"></option>
              <option value="asc" data-i18n="sortOldest"></option>
            </select>
          </div>

          <div class="toolbar-actions" id="toolbarActions">
            <button class="btn btn-small toggle active" id="autoRefreshBtn" type="button">
              <span class="switch"></span>
              <span data-i18n="autoRefresh"></span>
            </button>
            <button class="btn btn-small" id="refreshBtn" type="button">
              <svg class="ico refresh-ico" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
              <span data-i18n="refreshButton"></span>
            </button>
            <button class="btn btn-small toggle" id="notifyBtn" type="button">
              <span class="switch"></span>
              <span data-i18n="notifyButton"></span>
            </button>
            <button class="btn btn-small toggle" id="soundBtn" type="button">
              <span class="switch"></span>
              <span data-i18n="soundButton"></span>
            </button>
            <button class="btn btn-small" id="selectBtn" type="button">
              <svg class="ico" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8.5 12.5 2.5 2.5 5-5.5"/></svg>
              <span data-i18n="selectButton"></span>
            </button>
            <button class="btn btn-small btn-danger" id="deleteAllBtn" type="button">
              <svg class="ico" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
              <span data-i18n="deleteAllButton"></span>
            </button>
          </div>

          <div class="select-bar" id="selectBar">
            <div class="select-bar-head">
              <strong class="select-count" id="selectCount"></strong>
              <button class="btn btn-small" id="selCancelBtn" type="button">
                <svg class="ico" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>
                <span data-i18n="selectCancel"></span>
              </button>
            </div>
            <button class="btn btn-small" id="selReadBtn" type="button">
              <svg class="ico" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>
              <span data-i18n="markReadSel"></span>
            </button>
            <button class="btn btn-small" id="selUnreadBtn" type="button">
              <svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/></svg>
              <span data-i18n="markUnreadSel"></span>
            </button>
            <button class="btn btn-small btn-danger" id="selDeleteBtn" type="button">
              <svg class="ico" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
              <span data-i18n="deleteSel"></span>
            </button>
            <button class="btn btn-small" id="selAllBtn" type="button">
              <span data-i18n="selectAll"></span>
            </button>
          </div>

          <div class="quota">
            <div class="quota-row">
              <span data-i18n="quotaLabel"></span>
              <strong id="quotaText">0/${maxEmails}</strong>
            </div>
            <div class="quota-bar"><span id="quotaBar"></span></div>
          </div>

          <div class="mail-list" id="mailList"></div>
        </section>
      </div>


      <div class="right-col">

        <section class="card peach" id="messageCard">
          <button class="btn btn-small mobile-back-btn" id="mobileBackBtn" type="button">
            <svg class="ico" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
            <span data-i18n="backToInbox"></span>
          </button>
          <div class="card-header-row">
            <div class="card-title-group">
              <div class="card-emoji" aria-hidden="true">
                <svg class="ico ico-lg" viewBox="0 0 24 24"><path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z"/><path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10"/></svg>
              </div>
              <h2 data-i18n="messageViewerTitle"></h2>
            </div>
          </div>
          <p class="desc" id="viewerMeta" data-i18n="messageViewerMeta"></p>
          <div class="viewer-body" id="viewerBody"></div>
        </section>


        <section class="card mint">
          <div class="sticker" data-i18n="stickerImportant"></div>
          <div class="card-header-row">
            <div class="card-title-group">
              <div class="card-emoji" aria-hidden="true">
                <svg class="ico ico-lg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>
              </div>
              <h2 data-i18n="infoTitle"></h2>
            </div>
          </div>
          <ul class="info-list">
            <li data-i18n="infoPublic"></li>
            <li data-i18n="infoNoExpiry"></li>
          </ul>
        </section>
      </div>
    </div>
  </main>


  <div class="toast" id="toast" role="status" aria-live="polite">
    <span id="toastIcon"></span>
    <span id="toastMessage"></span>
  </div>


  <div class="confirm-overlay" id="confirmOverlay" aria-hidden="true">
    <div class="confirm-card" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
      <div class="confirm-top">
        <div class="confirm-icon" id="confirmIcon"></div>
        <div>
          <p class="confirm-kicker" id="confirmKicker"></p>
          <h3 class="confirm-title" id="confirmTitle"></h3>
          <p class="confirm-desc" id="confirmDesc"></p>
        </div>
      </div>
      <div class="confirm-preview" id="confirmPreview"></div>
      <div class="confirm-note" id="confirmNote"></div>
      <div class="confirm-actions">
        <button class="btn" id="confirmCancelBtn" type="button"></button>
        <button class="btn btn-danger" id="confirmActionBtn" type="button"></button>
      </div>
    </div>
  </div>

  <div class="confirm-overlay" id="keyOverlay" aria-hidden="true">
    <div class="confirm-card" role="dialog" aria-modal="true" aria-labelledby="keyTitle">
      <div class="confirm-top">
        <div class="confirm-icon" id="keyIcon"></div>
        <div>
          <p class="confirm-kicker" data-i18n="unlockKicker"></p>
          <h3 class="confirm-title" id="keyTitle" data-i18n="unlockTitle"></h3>
          <p class="confirm-desc" data-i18n="unlockDesc"></p>
        </div>
      </div>
      <div class="key-notice" id="keyNotice" hidden></div>
      <input class="key-input" id="keyInput" type="text" autocomplete="off" spellcheck="false" data-i18n-placeholder="unlockPlaceholder">
      <p class="key-error" id="keyError"></p>
      <div class="confirm-actions">
        <button class="btn" id="keyCancelBtn" type="button"><span data-i18n="confirmCancel"></span></button>
        <button class="btn" id="keySubmitBtn" type="button"><span data-i18n="lockButton"></span></button>
      </div>
    </div>
  </div>

  <script>
    const DOMAIN = ${jsDomain};
    const MAX_EMAILS = Number(${jsMaxEmails});
    const RESERVED_USERNAMES = ["admin","administrator","api","app","abuse","billing","contact","help","hostmaster","info","mail","mailer-daemon","no-reply","noreply","postmaster","privacy","root","security","support","webmaster","www"];

    const ICONS = {
      inbox: '<svg class="ico ico-lg" viewBox="0 0 24 24"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
      search: '<svg class="ico ico-lg" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
      mail: '<svg class="ico ico-lg" viewBox="0 0 24 24"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
      trash: '<svg class="ico" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
      copy: '<svg class="ico" viewBox="0 0 24 24"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
      code: '<svg class="ico" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
      image: '<svg class="ico" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
      warn: '<svg class="ico" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>',
      check: '<svg class="ico" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>'
    };

    const I18N = {
      id: {
        brandSub: "Temp Mail Profesional",
        marquee: "TEMP MAIL — TANPA DAFTAR, TANPA PASSWORD! • INBOX PUBLIK @" + DOMAIN + " • EMAIL MASUK OTOMATIS TIAP 5 DETIK • ".repeat(6),
        stickerFree: "GRATIS!",
        stickerImportant: "PENTING!",
        addrTitle: "Alamat Email",
        addrDesc: "Ketik username apa pun atau klik Acak. Alamat langsung aktif dan siap menerima email masuk.",
        inboxTitle: "Kotak Masuk",
        usernameLabel: "Username atau alamat email",
        usernamePlaceholder: "ketik username...",
        createButton: "Buka inbox",
        randomButton: "Acak",
        activeAddressLabel: "Alamat Aktif",
        activeAddressReady: "Inbox aktif! Kirim email ke alamat ini, pesannya muncul otomatis di bawah.",
        copyAddressButton: "Salin alamat",
        copyLinkAddressButton: "Salin tautan",
        addressCopied: "Alamat email berhasil disalin",
        linkAddressCopied: "Tautan inbox berhasil disalin",
        quotaLabel: "Kapasitas Inbox",
        statusIdle: "Siap",
        statusLoading: "Memuat...",
        statusOnline: "Online",
        statusOffline: "Offline",
        statusError: "Gangguan",
        workspaceMetaIdle: "Buka inbox terlebih dahulu untuk menerima email.",
        workspaceMetaActive: "Menerima pesan untuk",
        tabInbox: "Kotak Masuk",
        tabViewer: "Baca Pesan",
        backToInbox: "Kembali ke Kotak Masuk",
        searchPlaceholder: "Cari subjek, pengirim, atau isi pesan...",
        filterAll: "Semua",
        filterUnread: "Belum dibaca",
        filterRead: "Sudah dibaca",
        filterHtml: "HTML",
        filterText: "Teks",
        sortNewest: "Terbaru",
        sortOldest: "Terlama",
        autoRefresh: "Otomatis",
        refreshButton: "Muat ulang",
        markReadButton: "Tandai dibaca",
        selectButton: "Pilih",
        notifyButton: "Notifikasi",
        soundButton: "Suara",
        notifyTitle: "Email baru masuk",
        notifyOn: "Notifikasi email baru aktif",
        notifyOff: "Notifikasi email baru mati",
        notifyBlocked: "Izin notifikasi diblokir - aktifkan di pengaturan browser.",
        notifyUnsupported: "Browser ini tidak mendukung notifikasi.",
        soundOn: "Suara notifikasi aktif",
        soundOff: "Suara notifikasi mati",
        selectCancel: "Batal",
        selectAll: "Pilih semua",
        selectedSuffix: "dipilih",
        markReadSel: "Tandai dibaca",
        markUnreadSel: "Blm dibaca",
        deleteSel: "Hapus",
        markSelReadSuccess: "Email terpilih ditandai sudah dibaca",
        markSelUnreadSuccess: "Email terpilih ditandai belum dibaca",
        deleteSelSuccess: "Email terpilih berhasil dihapus",
        confirmDeleteSelTitle: "Hapus email terpilih?",
        confirmDeleteSelDesc: "{n} email akan dipindah ke tong sampah dan terhapus permanen setelah 24 jam.",
        confirmDeleteSelButton: "Ya, hapus",
        deleteSelNote: "Tindakan ini hanya menghapus email yang kamu pilih.",
        deleteAllButton: "Hapus semua",
        trashButton: "Tong sampah",
        trashTitle: "Tong sampah",
        trashEmpty: "Tong sampah kosong.",
        trashRestore: "Pulihkan",
        trashEmptyAll: "Kosongkan",
        trashBack: "Kembali",
        trashDeletedAt: "Dihapus",
        trashEmptied: "Tong sampah dikosongkan",
        emailRestored: "Email dipulihkan ke inbox",
        confirmEmptyTrashDesc: "Semua email di tong sampah akan dihapus permanen sekarang.",
        confirmEmptyTrashNote: "Email yang dikosongkan tidak bisa dipulihkan lagi.",
        claimText: "Inbox ini belum diamankan. Buat kunci pemilik agar hanya browser ini yang bisa menghapus email.",
        claimButton: "Amankan inbox",
        claimDone: "Kunci pemilik tersimpan di browser ini.",
        owner_key_required: "Tindakan ini memerlukan kunci akses.",
        access_key_required: "Membuat inbox baru dan menghapus email memerlukan kunci akses.",
        notCreatedNotice: "Inbox {addr} belum dibuat. Masukkan kunci akses untuk membuatnya sekarang.",
        mailboxNotCreated: "Inbox ini belum dibuat. Membuat inbox memerlukan kunci akses.",
        too_many_attempts: "Terlalu banyak kunci yang salah. Coba lagi beberapa menit lagi.",
        lockText: "Inbox ini terkunci kunci pemilik dan browser ini tidak menyimpan kuncinya.",
        lockButton: "Buka akses",
        unlockKicker: "Kunci akses",
        unlockTitle: "Masukkan kunci akses",
        unlockDesc: "Membuat inbox baru dan menghapus email memerlukan kunci akses. Sekali dimasukkan, kunci berlaku 24 jam di browser ini.",
        unlockPlaceholder: "Ketik kunci akses di sini",
        unlockDone: "Kunci diterima. Buat inbox dan hapus aktif selama 24 jam di browser ini.",
        invalid_key: "Kunci akses salah. Periksa lagi ketikannya.",
        ownerKeyTitle: "Kunci pemilik inbox ini",
        ownerKeyDesc: "Simpan kunci ini baik-baik. Kunci hanya tampil satu kali. Pakai kunci ini untuk membuka hapus di browser lain lewat tombol Buka kunci.",
        ownerKeySaved: "Sudah kusimpan",
        keyCopied: "Kunci tersalin.",
        copyKey: "Salin kunci",
        already_claimed: "Inbox ini sudah punya kunci pemilik.",
        messageViewerTitle: "Isi Pesan",
        messageViewerMeta: "Pilih salah satu pesan di Kotak Masuk untuk membaca isinya di sini.",
        invalidUsername: "Username tidak valid atau dicadangkan sistem.",
        invalid_username: "Username tidak valid atau dicadangkan sistem.",
        invalidInput: "Gunakan username atau alamat email yang valid.",
        invalid_domain: "Gunakan alamat yang berakhiran @" + DOMAIN + ".",
        invalidDomain: "Gunakan alamat yang berakhiran @" + DOMAIN + ".",
        serverError: "Server sedang sibuk. Silakan coba lagi.",
        bodyCopied: "Isi pesan berhasil disalin",
        copyFailed: "Gagal menyalin ke clipboard.",
        createFirst: "Buka inbox terlebih dahulu.",
        fetchError: "Gagal memuat pesan.",
        deleteSuccess: "Email berhasil dihapus",
        deleteAllSuccess: "Semua email berhasil dihapus",
        markReadSuccess: "Semua pesan ditandai sudah dibaca",
        autoOn: "Muat ulang otomatis aktif",
        autoOff: "Muat ulang otomatis nonaktif",
        newMail: "Email baru masuk!",
        noSubject: "(Tanpa subjek)",
        unknownSender: "(Pengirim tidak diketahui)",
        emptyBody: "(Pesan kosong)",
        emptyNoMailboxTitle: "Belum ada inbox aktif",
        emptyNoMailboxDesc: "Ketik username di kartu Alamat Email lalu tekan Buka inbox.",
        emptyNoMessagesTitle: "Kotak masuk masih kosong",
        emptyNoMessagesDesc: "Kirim email ke alamat aktifmu, pesannya akan muncul otomatis di sini.",
        emptyNoSearchTitle: "Tidak ditemukan",
        emptyNoSearchDesc: "Coba gunakan kata kunci atau filter lainnya.",
        emptyViewerTitle: "Belum ada pesan dipilih",
        emptyViewerDesc: "Klik salah satu email di Kotak Masuk untuk menampilkan detail pesannya di sini.",
        openInboxCta: "Buat Inbox Sekarang",
        fromLabel: "Dari",
        toLabel: "Kepada",
        dateLabel: "Tanggal",
        bodyLabel: "Format",
        sizeLabel: "Ukuran",
        attachmentLabel: "Lampiran",
        copyBodyButton: "Salin isi",
        copyOtpButton: "Salin OTP",
        otpCopied: "Kode OTP tersalin.",
        deleteButton: "Hapus",
        textModeButton: "Mode Teks",
        htmlModeButton: "Mode HTML",
        remoteImagesButton: "Muat gambar eksternal",
        attachmentsIgnored: "Lampiran terdeteksi namun tidak disimpan.",
        confirmActionLabel: "Konfirmasi",
        confirmDeleteTitle: "Hapus email ini?",
        confirmDeleteDesc: "Email ini akan dihapus permanen dan tidak bisa dipulihkan.",
        confirmDeleteAllTitle: "Hapus semua email?",
        confirmDeleteAllDesc: "Seluruh pesan di dalam inbox ini akan dihapus permanen dan tidak bisa dipulihkan.",
        confirmCancel: "Batal",
        confirmDeleteButton: "Ya, Hapus",
        confirmDeleteAllButton: "Hapus Semua",
        previewEmail: "Subjek Email",
        mailboxLabel: "Kotak Masuk",
        totalEmailsLabel: "Total Pesan",
        emptyInboxAction: "Kotak masuk sudah kosong.",
        listLoadingTitle: "Sedang memuat pesan…",
        listLoadingDesc: "Menghubungi server. Koneksi yang lambat bisa memakan waktu hingga satu menit. Pesanmu tetap aman di server.",
        listErrorTitle: "Gagal memuat pesan",
        listErrorDesc: "Koneksi ke server gagal atau terlalu lambat. Pesanmu tidak hilang. Coba muat ulang.",
        retryButton: "Coba lagi",
        deleteAllNote: "Penghapusan bersifat permanen dan berlaku untuk semua pengguna yang mengakses alamat ini.",
        infoTitle: "Perlu Diketahui",
        infoPublic: "Inbox ini bersifat PUBLIK. Siapa pun yang mengetahui nama pengguna dapat membuka dan membaca pesan. Membuat inbox dan menghapus pesan memerlukan kunci akses. Jangan gunakan untuk data rahasia atau perbankan.",
        infoNoExpiry: "Alamat email tidak memiliki masa kedaluwarsa waktu dan selalu aktif menyimpan hingga " + MAX_EMAILS + " email terbaru secara otomatis."
      }
    };

    I18N.en = Object.assign({}, I18N.id, {
      brandSub: "Professional Temp Mail",
      marquee: "TEMP MAIL — NO SIGNUP, NO PASSWORD! • PUBLIC INBOX @" + DOMAIN + " • AUTO-REFRESH EVERY 5 SECONDS • ".repeat(6),
      stickerFree: "FREE!",
      stickerImportant: "IMPORTANT!",
      addrTitle: "Email Address",
      addrDesc: "Type any username or hit Random. Your address activates instantly and starts receiving mail.",
      inboxTitle: "Inbox",
      usernameLabel: "Username or email address",
      usernamePlaceholder: "type username...",
      createButton: "Open inbox",
      randomButton: "Random",
      activeAddressLabel: "Active Address",
      activeAddressReady: "Inbox is live! Send mail to this address and it will appear below automatically.",
      copyAddressButton: "Copy address",
      copyLinkAddressButton: "Copy link",
      addressCopied: "Email address copied",
      linkAddressCopied: "Inbox link copied",
      quotaLabel: "Inbox Storage",
      statusIdle: "Ready",
      statusLoading: "Loading...",
      statusOnline: "Online",
      statusOffline: "Offline",
      statusError: "Issue",
      workspaceMetaIdle: "Open an inbox first to start receiving emails.",
      workspaceMetaActive: "Receiving messages for",
      tabInbox: "Inbox",
      tabViewer: "Message",
      backToInbox: "Back to Inbox",
      searchPlaceholder: "Search subject, sender, or body...",
      filterAll: "All",
      filterUnread: "Unread",
      filterRead: "Read",
      filterHtml: "HTML",
      filterText: "Text",
      sortNewest: "Newest",
      sortOldest: "Oldest",
      autoRefresh: "Auto",
      refreshButton: "Refresh",
      markReadButton: "Mark read",
      selectButton: "Select",
      notifyButton: "Notify",
      soundButton: "Sound",
      notifyTitle: "New email arrived",
      notifyOn: "New email notifications on",
      notifyOff: "New email notifications off",
      notifyBlocked: "Notification permission blocked - enable it in browser settings.",
      notifyUnsupported: "This browser does not support notifications.",
      soundOn: "Notification sound on",
      soundOff: "Notification sound off",
      selectCancel: "Cancel",
      selectAll: "Select all",
      selectedSuffix: "selected",
      markReadSel: "Mark read",
      markUnreadSel: "Mark unread",
      deleteSel: "Delete",
      markSelReadSuccess: "Selected emails marked as read",
      markSelUnreadSuccess: "Selected emails marked as unread",
      deleteSelSuccess: "Selected emails deleted",
      confirmDeleteSelTitle: "Delete selected emails?",
      confirmDeleteSelDesc: "{n} emails will move to the trash and be permanently deleted after 24 hours.",
      confirmDeleteSelButton: "Yes, delete",
      deleteSelNote: "This only deletes the emails you selected.",
      deleteAllButton: "Delete all",
      trashButton: "Trash",
      trashTitle: "Trash",
      trashEmpty: "Trash is empty.",
      trashRestore: "Restore",
      trashEmptyAll: "Empty trash",
      trashBack: "Back",
      trashDeletedAt: "Deleted",
      trashEmptied: "Trash emptied",
      emailRestored: "Email restored to inbox",
      confirmEmptyTrashDesc: "Every email in the trash will be permanently deleted now.",
      confirmEmptyTrashNote: "Emptied emails cannot be restored.",
      claimText: "This inbox is not secured yet. Create an owner key so only this browser can delete emails.",
      claimButton: "Secure inbox",
      claimDone: "Owner key saved in this browser.",
      owner_key_required: "This action needs the access key.",
      access_key_required: "Creating an inbox and deleting emails need the access key.",
      notCreatedNotice: "Inbox {addr} has not been created yet. Enter the access key to create it now.",
      mailboxNotCreated: "This inbox has not been created yet. Creating an inbox needs the access key.",
      too_many_attempts: "Too many wrong keys. Try again in a few minutes.",
      lockText: "This inbox is locked by an owner key and this browser does not hold the key.",
      lockButton: "Unlock access",
      unlockKicker: "Access key",
      unlockTitle: "Enter the access key",
      unlockDesc: "Creating an inbox and deleting emails need the access key. Once entered, the key stays valid for 24 hours in this browser.",
      unlockPlaceholder: "Type the access key here",
      unlockDone: "Key accepted. Creating and deleting stay active for 24 hours in this browser.",
      invalid_key: "Wrong access key. Check the typing and try again.",
      ownerKeyTitle: "This inbox's owner key",
      ownerKeyDesc: "Save this key somewhere safe. It is shown only once. Use it to enable deletes in another browser through the Unlock button.",
      ownerKeySaved: "I saved it",
      keyCopied: "Key copied.",
      copyKey: "Copy key",
      already_claimed: "This inbox already has an owner key.",
      messageViewerTitle: "Message Viewer",
      messageViewerMeta: "Select a message from the Inbox to read its contents here.",
      invalidUsername: "Username is invalid or reserved.",
      invalid_username: "Username is invalid or reserved.",
      invalidInput: "Use a valid username or email address.",
      invalid_domain: "Use an address ending in @" + DOMAIN + ".",
      invalidDomain: "Use an address ending in @" + DOMAIN + ".",
      serverError: "Server hiccup. Please try again.",
      bodyCopied: "Message content copied",
      copyFailed: "Failed to copy to clipboard.",
      createFirst: "Please open an inbox first.",
      fetchError: "Failed to fetch messages.",
      deleteSuccess: "Email deleted",
      deleteAllSuccess: "All emails deleted",
      markReadSuccess: "All messages marked as read",
      autoOn: "Auto refresh enabled",
      autoOff: "Auto refresh paused",
      newMail: "New email arrived!",
      noSubject: "(No subject)",
      unknownSender: "(Unknown sender)",
      emptyBody: "(Empty message)",
      emptyNoMailboxTitle: "No active inbox",
      emptyNoMailboxDesc: "Enter a username in the Email Address card and click Open inbox.",
      emptyNoMessagesTitle: "Inbox is empty",
      emptyNoMessagesDesc: "Send an email to your active address and it will show up here automatically.",
      emptyNoSearchTitle: "No matches found",
      emptyNoSearchDesc: "Try another keyword or change your filter.",
      emptyViewerTitle: "No message selected",
      emptyViewerDesc: "Click any message in your Inbox to view its full content here.",
      openInboxCta: "Create Inbox Now",
      fromLabel: "From",
      toLabel: "To",
      dateLabel: "Date",
      bodyLabel: "Format",
      sizeLabel: "Size",
      attachmentLabel: "Attachment",
      copyBodyButton: "Copy body",
      copyOtpButton: "Copy OTP",
      otpCopied: "OTP code copied.",
      deleteButton: "Delete",
      textModeButton: "Text Mode",
      htmlModeButton: "HTML Mode",
      remoteImagesButton: "Load external images",
      attachmentsIgnored: "Attachments detected but not stored.",
      confirmActionLabel: "Confirm",
      confirmDeleteTitle: "Delete this email?",
      confirmDeleteDesc: "This email will be permanently deleted and cannot be recovered.",
      confirmDeleteAllTitle: "Delete all emails?",
      confirmDeleteAllDesc: "Every message in this inbox will be permanently deleted and cannot be recovered.",
      confirmCancel: "Cancel",
      confirmDeleteButton: "Yes, Delete",
      confirmDeleteAllButton: "Delete All",
      previewEmail: "Email Subject",
      mailboxLabel: "Mailbox",
      totalEmailsLabel: "Total Messages",
      emptyInboxAction: "Inbox is already empty.",
      listLoadingTitle: "Loading messages…",
      listLoadingDesc: "Contacting the server. A slow connection can take up to a minute. Your messages are safe on the server.",
      listErrorTitle: "Could not load messages",
      listErrorDesc: "The server connection failed or was too slow. Your messages are not gone. Try reloading.",
      retryButton: "Retry",
      deleteAllNote: "Deleting is permanent and affects everyone viewing this address.",
      infoTitle: "Good to Know",
      infoPublic: "This inbox is PUBLIC. Anyone who knows the username can open and read its messages. Creating an inbox and deleting messages need the access key. Never use it for sensitive or banking accounts.",
      infoNoExpiry: "Addresses never expire by time and automatically keep the latest " + MAX_EMAILS + " messages."
    });

    function el(id) { return document.getElementById(id); }
    function t(k) { return I18N[state.lang][k] || k; }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function getActiveEmail() { return state.username ? state.username + "@" + DOMAIN : ""; }
    function getInboxLink() { return state.username ? location.origin + "/" + encodeURIComponent(state.username) : location.origin + location.pathname; }
    function normDomain(v) { return String(v || "").toLowerCase().trim().replace(/^@+/, "").replace(/\\.+$/, ""); }
    function sanitizeUsername(v) { return String(v || "").toLowerCase().trim().replace(/@.*/, "").replace(/[^a-z0-9._-]/g, "").replace(/^[._-]+/, "").slice(0, 64); }
    function isValidUsername(u) { return /^[a-z0-9][a-z0-9._-]{1,63}$/.test(u) && RESERVED_USERNAMES.indexOf(u) === -1; }

    function parseMailboxInput(v) {
      var raw = String(v || "").trim().toLowerCase();
      if (!raw) return { username: "", error: "" };
      if (raw.indexOf("@") > -1) {
        var p = raw.split("@");
        if (p.length !== 2 || !p[0] || !p[1]) return { username: "", error: "invalidInput" };
        if (normDomain(p[1]) !== normDomain(DOMAIN)) return { username: "", error: "invalidDomain" };
        return { username: sanitizeUsername(p[0]), error: "" };
      }
      return { username: sanitizeUsername(raw), error: "" };
    }

    function randomUsername() {
      const first = [
        "liam", "noah", "oliver", "theodore", "henry", "james", "elijah", "mateo", "william", "lucas",
        "benjamin", "levi", "ezra", "sebastian", "jack", "leo", "alexander", "mason", "ethan", "logan",
        "daniel", "hudson", "owen", "luca", "asher", "gabriel", "arthur", "oscar", "louis", "finn",
        "freddie", "george", "harry", "archie", "albie", "arlo", "jude", "ellis", "rory", "max",
        "charlie", "alfie", "thomas", "isaac", "jacob", "joseph", "samuel", "david", "roman", "rowan",
        "miles", "nolan", "kai", "elias", "milo", "jasper", "felix", "hugo", "atlas", "august",
        "axel", "caleb", "dylan", "wyatt", "carter", "logan", "ryder", "austin", "brooks", "weston",
        "beau", "blake", "chase", "cole", "dean", "hayes", "knox", "reid", "rhys", "sawyer",
        "tristan", "xavier", "zane", "enzo", "matteo", "lorenzo", "leonardo", "francesco", "alessandro", "andrea",
        "niccolo", "giovanni", "marco", "davide", "tommaso", "riccardo", "edoardo", "samuele", "antonio", "diego",
        "gabriel", "raphael", "louis", "noe", "jules", "adam", "arthur", "sacha", "gaspard", "lucien",
        "emile", "baptiste", "nathan", "mathis", "hugo", "leo", "mael", "eliott", "maxime", "theo",
        "olivia", "charlotte", "emma", "amelia", "sophia", "mia", "isabella", "evelyn", "sofia", "eliana",
        "ava", "harper", "luna", "camila", "gianna", "elizabeth", "eleanor", "ella", "abigail", "avery",
        "scarlett", "emily", "aria", "penelope", "chloe", "layla", "mila", "nora", "hazel", "madison",
        "ellie", "lily", "isla", "aurora", "nova", "willow", "stella", "violet", "ivy", "grace",
        "zoe", "ruby", "sienna", "maeve", "clara", "alice", "florence", "freya", "matilda", "imogen",
        "elodie", "eloise", "adeline", "aurelia", "celeste", "delilah", "daphne", "margot", "thea", "vera",
        "rose", "jade", "louise", "ambre", "alba", "alma", "romy", "anna", "lou", "ines",
        "leonie", "camille", "manon", "chloe", "lea", "juliette", "anais", "noemie", "lena", "clemence",
        "sofia", "aurora", "giulia", "ginevra", "vittoria", "beatrice", "alice", "greta", "emma", "matilde",
        "ludovica", "chiara", "bianca", "azzurra", "camilla", "martina", "elena", "francesca", "viola", "arianna"
      ];

      const last = [
        "anderson", "bennett", "brooks", "carter", "collins", "cooper", "dawson", "ellis", "fletcher", "foster",
        "graham", "gray", "griffin", "harrison", "hayes", "hudson", "hunter", "kennedy", "lawson", "mason",
        "miller", "mitchell", "morgan", "parker", "porter", "reid", "rhodes", "riley", "spencer", "walker",
        "west", "wood", "wright", "stone", "kingsley", "lockwood", "blackwood", "hawthorne", "harrington", "montgomery",
        "westbrook", "fairchild", "sterling", "winslow", "prescott", "ashford", "beaumont", "crawford", "chandler", "ellington",
        "sinclair", "whitaker", "whitmore", "remington", "carmichael", "calloway", "davenport", "stratton", "langford", "rosewood",
        "laurent", "moreau", "dubois", "lefevre", "garnier", "rousseau", "fontaine", "chevalier", "mercier", "delacroix",
        "duval", "marchand", "perrin", "girard", "lambert", "renard", "blanchard", "fournier", "caron", "dumas",
        "boucher", "legrand", "morel", "leroux", "dupont", "martin", "bernard", "robert", "richard", "durand",
        "romano", "ricci", "moretti", "conti", "bellini", "ferraro", "lombardi", "mancini", "rinaldi", "costa",
        "deluca", "vitale", "fiore", "benedetti", "marchetti", "monti", "greco", "leone", "rossetti", "gallo",
        "amato", "caputo", "ferri", "esposito", "santoro", "marino", "fabbri", "barbieri", "fontana", "bianchi",
        "alvarez", "navarro", "castillo", "herrera", "molina", "ortega", "vargas", "vega", "cabrera", "santos",
        "silva", "duarte", "pereira", "ribeiro", "batista", "almeida", "fonseca", "mendes", "cardoso", "teixeira",
        "garcia", "lopez", "martinez", "romero", "sanchez", "torres", "morales", "delgado", "villar", "ibarra",
        "adler", "bauer", "becker", "bergmann", "fischer", "hartmann", "keller", "kramer", "meyer", "richter",
        "schneider", "vogel", "wagner", "weber", "weiss", "hoffmann", "schmidt", "wolf", "neumann", "kraus",
        "dahl", "dahlberg", "lindholm", "lindgren", "lindstrom", "holm", "holmberg", "nyberg", "bergstrom", "soderberg",
        "eriksen", "hansen", "nielsen", "larsen", "sorensen", "andersen", "johansson", "nilsson", "lund", "viklund"
      ];

      const a = first[Math.floor(Math.random() * first.length)];
      const b = last[Math.floor(Math.random() * last.length)];
      const n = Math.floor(100 + Math.random() * 900);
      return a + b + n;
    }

    function usernameFromUrl() {
      try {
        var url = new URL(location.href);
        var path = decodeURIComponent(url.pathname.replace(/^\\/+|\\/+$/g, "").split("/")[0] || "");
        var p = parseMailboxInput(path);
        if (!p.error && p.username && isValidUsername(p.username)) return p.username;
        p = parseMailboxInput(url.searchParams.get("inbox") || "");
        if (!p.error && p.username && isValidUsername(p.username)) return p.username;
      } catch (_) {}
      return "";
    }

    function loadStoredUsername() {
      var fromUrl = usernameFromUrl();
      if (fromUrl) return fromUrl;
      try {
        var p = parseMailboxInput(localStorage.getItem("tempmail.username") || "");
        if (!p.error && p.username && isValidUsername(p.username)) return p.username;
        localStorage.removeItem("tempmail.username");
      } catch (_) {}
      return "";
    }

    function updateUrl() {
      if (!state.username || !history.replaceState) return;
      history.replaceState(null, "", "/" + encodeURIComponent(state.username));
    }

    function formatDate(v) {
      try {
        return new Date(v).toLocaleString(state.lang === "id" ? "id-ID" : "en-US", { dateStyle: "medium", timeStyle: "short" });
      } catch (_) {
        return v || "-";
      }
    }

    function formatBytes(b) {
      b = Number(b || 0);
      if (b < 1024) return b + " B";
      if (b < 1024 * 1024) return (b / 1024).toFixed(1) + " KB";
      return (b / 1024 / 1024).toFixed(1) + " MB";
    }

    var state = {
      lang: localStorage.getItem("tempmail.lang") || "id",
      username: loadStoredUsername(),
      emails: [],
      selectedId: null,
      selectedEmail: null,
      viewerMode: "html",
      remoteImages: false,
      autoRefresh: localStorage.getItem("tempmail.autoRefresh") !== "false",
      statusMode: "idle",
      netDown: false,
      formError: "",
      timer: null,
      creating: false,
      creatingBtn: null,
      refreshing: false,
      listLoaded: false,
      listError: false,
      searchTimer: null,
      lastStats: null,
      selectMode: false,
      checkedIds: new Set(),
      notifyEnabled: localStorage.getItem("tempmail.notify") === "true",
      soundEnabled: localStorage.getItem("tempmail.sound") !== "false"
    };

    function authHeaders(extra) {
      return Object.assign({ "Accept": "application/json" }, extra || {});
    }

    async function api(url, opt) {
      var res;
      var ctrl = null;
      var timer = null;
      try {
        if (typeof AbortController !== "undefined") {
          ctrl = new AbortController();
          var merged = {};
          var srcOpt = opt || {};
          Object.keys(srcOpt).forEach(function (k) { merged[k] = srcOpt[k]; });
          merged.signal = ctrl.signal;
          opt = merged;
          timer = setTimeout(function () { ctrl.abort(); }, 75000);
        }
        try {
          var access = accessSession();
          if (access && opt && typeof opt === "object") {
            var hdrsIn = opt.headers || {};
            if (typeof hdrsIn === "object" && !(hdrsIn instanceof Headers) && !Array.isArray(hdrsIn)) {
              var mergedHeaders = {};
              Object.keys(hdrsIn).forEach(function (k) { mergedHeaders[k] = hdrsIn[k]; });
              mergedHeaders["X-Access-Token"] = access.token;
              var optCopy = {};
              Object.keys(opt).forEach(function (k) { optCopy[k] = opt[k]; });
              optCopy.headers = mergedHeaders;
              opt = optCopy;
            }
          }
        } catch (_) {}
        res = await fetch(url, opt || {});
      } catch (netErr) {
        if (timer) clearTimeout(timer);
        setNetDown(true);
        throw netErr;
      }
      if (timer) clearTimeout(timer);
      setNetDown(false);
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || data.ok === false) {
        var err = new Error(data.error || t("fetchError"));
        err.code = data.code;
        err.status = res.status;
        if (data.code === "access_key_required") {
          try { localStorage.removeItem("tm-access"); } catch (_) {}
          setTimeout(function () { openKeyDialog(); }, 350);
        }
        throw err;
      }
      return data;
    }

    function errorMessage(err) {
      if (err && err.code && I18N[state.lang][err.code]) return t(err.code);
      if (err && err.message) return err.message;
      return t("serverError");
    }

    function setStatus(mode) {
      state.statusMode = mode || "idle";
      renderStatus();
    }

    function renderStatus() {
      var m = state.netDown ? "offline" : state.statusMode;
      el("statusBadge").dataset.mode = m;
      var k = m === "loading" ? "statusLoading" : m === "online" ? "statusOnline" : m === "offline" ? "statusOffline" : m === "error" ? "statusError" : "statusIdle";
      el("statusText").textContent = t(k);
    }

    function setNetDown(down) {
      if (state.netDown === down) return;
      state.netDown = down;
      if (!down && state.statusMode === "error") state.statusMode = state.username ? "online" : "idle";
      renderStatus();
    }

    var probeBusy = false;

    async function probeConnectivity() {
      if (probeBusy) return;
      probeBusy = true;
      var ctl = new AbortController();
      var to = setTimeout(function () { ctl.abort(); }, 4000);
      try {
        await fetch("/healthz", { method: "GET", cache: "no-store", signal: ctl.signal });
        setNetDown(false);
      } catch (e) {
        setNetDown(true);
      } finally {
        clearTimeout(to);
        probeBusy = false;
      }
    }

    function startConnectivityWatch() {
      if (navigator.onLine === false) setNetDown(true);
      window.addEventListener("offline", function () { setNetDown(true); });
      window.addEventListener("online", function () { probeConnectivity(); });
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) probeConnectivity();
      });
      setInterval(probeConnectivity, 10000);
      probeConnectivity();
    }

    function setFormError(key) {
      var msg = key ? (I18N[state.lang][key] || key) : "";
      state.formError = key || "";
      el("formError").textContent = msg;
      el("formError").classList.toggle("show", Boolean(msg));
      el("inputShell").classList.toggle("invalid", Boolean(msg));
    }

    function showToast(msg, type) {
      var toast = el("toast");
      toast.className = "toast show" + (type ? " " + type : "");
      el("toastIcon").innerHTML = type === "error" || type === "warning" ? ICONS.warn : ICONS.check;
      el("toastMessage").textContent = msg;
      clearTimeout(showToast.timer);
      showToast.timer = setTimeout(function () {
        toast.classList.remove("show");
      }, 3200);
    }

    var confirmResolver = null;
    function openConfirmDialog(o) {
      o = o || {};
      return new Promise(function (resolve) {
        confirmResolver = resolve;
        el("confirmKicker").textContent = o.kicker || t("confirmActionLabel");
        el("confirmTitle").textContent = o.title || t("confirmActionLabel");
        el("confirmDesc").textContent = o.desc || "";
        el("confirmIcon").innerHTML = o.iconSvg || ICONS.trash;
        el("confirmCancelBtn").textContent = o.cancelText || t("confirmCancel");
        el("confirmActionBtn").textContent = o.confirmText || t("confirmDeleteButton");
        var note = el("confirmNote");
        note.textContent = o.note || "";
        note.style.display = o.note ? "block" : "none";
        var p = el("confirmPreview");
        p.innerHTML = "";
        (o.preview || []).forEach(function (line) {
          if (line.label) {
            var l = document.createElement("strong");
            l.textContent = line.label;
            p.appendChild(l);
          }
          if (line.value) {
            var v = document.createElement("div");
            v.textContent = line.value;
            p.appendChild(v);
          }
          if (line.copy && line.value) {
            var cb = document.createElement("button");
            cb.type = "button";
            cb.className = "btn btn-small copy-key-btn";
            cb.textContent = t("copyKey");
            cb.addEventListener("click", function () {
              try { navigator.clipboard.writeText(line.value); } catch (_) {}
              showToast(t("keyCopied"));
            });
            p.appendChild(cb);
          }
        });
        p.style.display = p.children.length ? "block" : "none";
        el("confirmOverlay").classList.add("show");
        document.body.classList.add("modal-open");
      });
    }

    function closeConfirmDialog(result) {
      el("confirmOverlay").classList.remove("show");
      if (!el("keyOverlay").classList.contains("show")) document.body.classList.remove("modal-open");
      if (confirmResolver) {
        var r = confirmResolver;
        confirmResolver = null;
        r(result);
      }
    }

    function saveSession(d) {
      state.username = d.username || state.username;
      localStorage.setItem("tempmail.username", state.username);
      updateUrl();
    }

    async function openMailbox(options) {
      options = options || {};
      if (state.creating) return;
      state.creatingBtn = options.btn || null;
      var raw = options.random ? randomUsername() : options.username !== undefined ? options.username : el("username").value;
      var parsed = parseMailboxInput(raw);
      if (parsed.error) {
        setFormError(parsed.error);
        setStatus("idle");
        return;
      }
      var username = parsed.username || randomUsername();
      el("username").value = username;
      if (!isValidUsername(username)) {
        setFormError("invalidUsername");
        setStatus("idle");
        return;
      }
      try {
        state.creating = true;
        setFormError("");
        setStatus("loading");
        updateActionButtons();
        var data = await api("/api/mailbox", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({ username: username })
        });
        saveSession(data);
        state.selectedId = null;
        state.selectedEmail = null;
        state.emails = [];
        state.lastStats = null;
        state.listLoaded = false;
        state.listError = false;
        setMobileTab("inbox");
        renderAll();
        await loadEmails({ silent: true, minSpin: 650 });
        startAutoRefresh();
        state.wsFails = 0;
        connectWs();
        setStatus("online");
      } catch (err) {
        if (err && (err.code === "invalid_domain" || err.code === "invalid_username")) setFormError(err.code);
        else if (err && err.code === "access_key_required" && !options.keyRetried) {
          setStatus("idle");
          setFormError("mailboxNotCreated");
          openKeyDialog(function () {
            var retry = {};
            Object.keys(options).forEach(function (k) { retry[k] = options[k]; });
            retry.keyRetried = true;
            openMailbox(retry);
          }, t("notCreatedNotice").split("{addr}").join(username + "@" + DOMAIN));
        }
        else showToast(errorMessage(err), "error");
        if (!err || err.code !== "access_key_required") setStatus("error");
      } finally {
        state.creating = false;
        state.creatingBtn = null;
        updateActionButtons();
      }
    }

    var audioCtx = null;
    function ensureAudio() {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx.state === "suspended") audioCtx.resume();
      } catch (_) {}
    }
    function playDing() {
      try {
        if (!state.soundEnabled) return;
        ensureAudio();
        if (!audioCtx) return;
        var t0 = audioCtx.currentTime;

        [[880, 0], [1318.5, 0.18]].forEach(function (nt) {
          var o = audioCtx.createOscillator();
          var g = audioCtx.createGain();
          o.type = "sine";
          o.frequency.value = nt[0];
          g.gain.setValueAtTime(0.0001, t0 + nt[1]);
          g.gain.exponentialRampToValueAtTime(0.4, t0 + nt[1] + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + nt[1] + 0.6);
          o.connect(g);
          g.connect(audioCtx.destination);
          o.start(t0 + nt[1]);
          o.stop(t0 + nt[1] + 0.7);
        });
      } catch (_) {}
    }
    function notifyNewMail(list) {
      if (!list || !list.length) return;
      if (state.soundEnabled) playDing();
      if (!state.notifyEnabled) return;
      try {
        if (!("Notification" in window) || Notification.permission !== "granted") return;
        var m = list[0];
        var title = t("notifyTitle") + (list.length > 1 ? " (" + list.length + ")" : "");
        var n = new Notification(title, {
          body: (m.from || "") + "\\n" + (m.subject || t("noSubject")),
          tag: "temp-mail"
        });
        n.onclick = function () { try { window.focus(); } catch (_) {} };
      } catch (_) {}
    }
    async function toggleNotify() {
      if (!("Notification" in window)) { showToast(t("notifyUnsupported"), "warning"); return; }
      if (state.notifyEnabled) {
        state.notifyEnabled = false;
        localStorage.setItem("tempmail.notify", "false");
        showToast(t("notifyOff"));
      } else {
        var perm = Notification.permission;
        if (perm === "default") { try { perm = await Notification.requestPermission(); } catch (_) {} }
        if (perm === "granted") {
          state.notifyEnabled = true;
          localStorage.setItem("tempmail.notify", "true");
          showToast(t("notifyOn"));
        } else {
          showToast(t("notifyBlocked"), "warning");
          return;
        }
      }
      updateActionButtons();
    }
    function toggleSound() {
      state.soundEnabled = !state.soundEnabled;
      localStorage.setItem("tempmail.sound", String(state.soundEnabled));
      if (state.soundEnabled) { ensureAudio(); playDing(); }
      showToast(t(state.soundEnabled ? "soundOn" : "soundOff"));
      updateActionButtons();
    }
    async function loadEmails(options) {
      var silent = typeof options === "boolean" ? options : Boolean(options && options.silent);
      var minSpin = (options && options.minSpin) ? options.minSpin : (silent ? 550 : 950);
      if (!state.username || state.refreshing) {
        if (!state.username) renderAll();
        return;
      }
      try {
        state.refreshing = true;
        el("refreshSpinner").classList.add("spin");
        el("refreshBtn").classList.add("is-refreshing");
        if (!silent) {
          setStatus("loading");
          updateActionButtons();
        }
        var oldCount = state.emails.length;
        var params = new URLSearchParams({
          username: state.username,
          limit: "80",
          filter: el("filterSelect").value,
          sort: el("sortSelect").value,
          q: el("searchInput").value.trim()
        });

        var results = await Promise.all([
          api("/api/emails?" + params.toString(), { headers: authHeaders() }),
          sleep(minSpin)
        ]);
        var data = results[0];

        var oldIds = {};
        state.emails.forEach(function (e) { oldIds[String(e.id)] = true; });
        var fresh = Array.isArray(data.emails) ? data.emails : [];
        var newOnes = fresh.filter(function (e) { return !oldIds[String(e.id)]; });
        state.emails = fresh;
        state.listLoaded = true;
        state.listError = false;
        if (newOnes.length > 0 && oldCount > 0) {
          if (silent) showToast(t("newMail"));
          notifyNewMail(newOnes);
        }
        if (state.selectedId && !state.emails.some(function (i) { return i.id === state.selectedId; })) {
          state.selectedId = null;
          state.selectedEmail = null;
        }
        renderStats(data.stats);
        renderMailList();
        if (!state.selectedEmail) renderViewer();
        setStatus("online");
      } catch (err) {
        if (!state.listLoaded && !silent) state.listError = true;
        if (err && (err.code === "invalid_domain" || err.code === "invalid_username")) setFormError(err.code);
        else if (!silent) showToast(errorMessage(err), "error");
        setStatus("error");
        if (!silent) renderAll();
      } finally {
        state.refreshing = false;
        el("refreshSpinner").classList.remove("spin");
        el("refreshBtn").classList.remove("is-refreshing");
        updateActionButtons();
      }
    }

    async function openEmail(id, allowRemoteImages) {
      if (!state.username || !id) return;
      try {
        state.selectedId = id;
        state.remoteImages = Boolean(allowRemoteImages);
        renderMailList();
        setMobileTab("viewer");
        el("viewerBody").classList.add("loading");
        var params = new URLSearchParams({ username: state.username, id: id });
        if (allowRemoteImages) params.set("remote", "1");
        var data = await api("/api/email?" + params.toString(), { headers: authHeaders() });
        state.selectedEmail = data.email;
        state.viewerMode = data.email.hasHtml ? "html" : "text";
        state.emails = state.emails.map(function (item) {
          if (item.id === id) item.isRead = true;
          return item;
        });
        if (state.lastStats && state.lastStats.unread > 0) {
          state.lastStats.unread = Math.max(0, Number(state.lastStats.unread) - 1);
        }
        renderStats();
        renderMailList();
        renderViewer();
        setStatus("online");
      } catch (err) {
        showToast(errorMessage(err), "error");
        setStatus("error");
      } finally {
        el("viewerBody").classList.remove("loading");
      }
    }

    async function deleteEmail(id) {
      var selected = state.selectedEmail || state.emails.find(function (i) { return i.id === id; }) || {};
      var ok = await openConfirmDialog({
        iconSvg: ICONS.trash,
        title: t("confirmDeleteTitle"),
        desc: t("confirmDeleteDesc"),
        confirmText: t("confirmDeleteButton"),
        preview: [
          { label: t("previewEmail"), value: selected.subject || t("noSubject") },
          { label: t("fromLabel"), value: selected.from || t("unknownSender") }
        ]
      });
      if (!ok) return;
      try {
        var params = new URLSearchParams({ username: state.username, id: id });
        await api("/api/email?" + params.toString(), { method: "DELETE", headers: authHeaders() });
        state.emails = state.emails.filter(function (i) { return i.id !== id; });
        if (state.lastStats) state.lastStats.total = Math.max(0, Number(state.lastStats.total || 0) - 1);
        state.selectedId = null;
        state.selectedEmail = null;
        setMobileTab("inbox");
        renderAll();
        showToast(t("deleteSuccess"));
      } catch (err) {
        showToast(errorMessage(err), "error");
      }
    }

    async function deleteAllEmails() {
      if (!state.listLoaded && state.username) {
        showToast(t("listLoadingTitle"), "warning");
        return;
      }
      if (!state.username) {
        setFormError("createFirst");
        el("username").focus();
        return;
      }
      if (state.emails.length === 0) {
        showToast(t("emptyInboxAction"), "warning");
        updateActionButtons();
        return;
      }
      var ok = await openConfirmDialog({
        iconSvg: ICONS.warn,
        title: t("confirmDeleteAllTitle"),
        desc: t("confirmDeleteAllDesc"),
        confirmText: t("confirmDeleteAllButton"),
        note: t("deleteAllNote"),
        preview: [
          { label: t("mailboxLabel"), value: getActiveEmail() },
          { label: t("totalEmailsLabel"), value: String(state.emails.length) }
        ]
      });
      if (!ok) return;
      try {
        state.refreshing = true;
        updateActionButtons();
        var data = { deleted: 0 };
        try {
          data = await api("/api/emails/delete-all", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ username: state.username })
          });
        } catch (_) {
          var params = new URLSearchParams({ username: state.username });
          data = await api("/api/emails?" + params.toString(), { method: "DELETE", headers: authHeaders() });
        }
        state.emails = [];
        state.selectedId = null;
        state.selectedEmail = null;
        state.lastStats = { total: 0, unread: 0, html: 0 };
        renderAll();
        showToast(t("deleteAllSuccess") + (typeof data.deleted === "number" ? " (" + data.deleted + ")" : ""));
      } catch (err) {
        showToast(errorMessage(err), "error");
      } finally {
        state.refreshing = false;
        updateActionButtons();
      }
    }

    function toggleSelectMode(force) {
      state.selectMode = typeof force === "boolean" ? force : !state.selectMode;
      if (!state.selectMode) state.checkedIds.clear();
      el("selectBar").classList.toggle("show", state.selectMode);
      el("toolbarActions").classList.toggle("hide", state.selectMode);
      el("selectBtn").classList.toggle("active", state.selectMode);
      updateSelectBar();
      renderMailList();
    }
    function toggleCheck(id) {
      id = String(id);
      if (state.checkedIds.has(id)) state.checkedIds.delete(id);
      else state.checkedIds.add(id);
      updateSelectBar();
      renderMailList();
    }
    function toggleSelectAll() {
      var all = state.emails.map(function (m) { return String(m.id); });
      var every = all.length > 0 && all.every(function (id) { return state.checkedIds.has(id); });
      if (every) state.checkedIds.clear();
      else all.forEach(function (id) { state.checkedIds.add(id); });
      updateSelectBar();
      renderMailList();
    }
    function setSelectBusy(busy) {
      var ids = ["selReadBtn", "selUnreadBtn", "selDeleteBtn", "selAllBtn", "selCancelBtn"];
      ids.forEach(function (id) { setButtonState(el(id), busy); });
      if (!busy) updateSelectBar();
    }
    function updateSelectBar() {
      var n = state.checkedIds.size;
      el("selectCount").textContent = n + " " + t("selectedSuffix");
      var idle = n === 0;
      setButtonState(el("selReadBtn"), idle);
      setButtonState(el("selUnreadBtn"), idle);
      setButtonState(el("selDeleteBtn"), idle);
      setButtonState(el("selAllBtn"), state.emails.length === 0);
    }
    async function markSelected(isRead) {
      if (state.refreshing) return;
      var ids = Array.from(state.checkedIds);
      if (!ids.length || !state.username) return;
      try {
        setSelectBusy(true);
        await api("/api/emails/mark", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ username: state.username, ids: ids, isRead: isRead })
        });
        await loadEmails({ silent: true });
        showToast(t(isRead ? "markSelReadSuccess" : "markSelUnreadSuccess"));
      } catch (err) {
        showToast(errorMessage(err), "error");
      } finally {
        setSelectBusy(false);
      }
    }
    async function deleteSelected() {
      var ids = Array.from(state.checkedIds);
      if (!ids.length || !state.username) return;
      if (!state.listLoaded) {
        showToast(t("listLoadingTitle"), "warning");
        return;
      }
      var ok = await openConfirmDialog({
        iconSvg: ICONS.warn,
        title: t("confirmDeleteSelTitle"),
        desc: t("confirmDeleteSelDesc").replace("{n}", String(ids.length)),
        confirmText: t("confirmDeleteSelButton"),
        note: t("deleteSelNote")
      });
      if (!ok) return;
      try {
        setSelectBusy(true);
        await api("/api/emails/delete", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ username: state.username, ids: ids })
        });
        ids.forEach(function (id) { state.checkedIds.delete(id); });
        if (state.selectedId && ids.indexOf(String(state.selectedId)) !== -1) {
          state.selectedId = null;
          state.selectedEmail = null;
        }
        await loadEmails({ silent: true });
        showToast(t("deleteSelSuccess") + " (" + ids.length + ")");
      } catch (err) {
        showToast(errorMessage(err), "error");
      } finally {
        setSelectBusy(false);
      }
      if (state.checkedIds.size === 0) toggleSelectMode(false);
    }

    async function copyAddress() {
      if (!state.username) {
        setFormError("createFirst");
        el("username").focus();
        return;
      }
      try {
        await navigator.clipboard.writeText(getActiveEmail());
        showToast(t("addressCopied"));
      } catch (_) {
        showToast(t("copyFailed"), "error");
      }
    }

    async function copyLinkAddress() {
      if (!state.username) {
        setFormError("createFirst");
        el("username").focus();
        return;
      }
      try {
        await navigator.clipboard.writeText(getInboxLink());
        showToast(t("linkAddressCopied"));
      } catch (_) {
        showToast(t("copyFailed"), "error");
      }
    }

    function closeWs() {
      if (state.ws) {
        try { state.ws.close(); } catch (e) {}
        state.ws = null;
      }
    }

    function connectWs() {
      closeWs();
      if (!state.username) return;
      if ((state.wsFails || 0) >= 3) return;
      var ws;
      try {
        var proto = location.protocol === "https:" ? "wss://" : "ws://";
        ws = new WebSocket(proto + location.host + "/api/ws?username=" + encodeURIComponent(state.username));
      } catch (e) {
        return;
      }
      state.ws = ws;
      ws.onopen = function () {
        state.wsFails = 0;
      };
      ws.onmessage = function () {
        if (state.username && !state.refreshing) loadEmails({ silent: true, minSpin: 0 });
      };
      ws.onclose = function () {
        if (state.ws === ws) state.ws = null;
        state.wsFails = (state.wsFails || 0) + 1;
        if (state.wsFails < 3) {
          setTimeout(function () {
            if (state.username && !state.ws) connectWs();
          }, 8000);
        }
      };
      ws.onerror = function () {
        try { ws.close(); } catch (e) {}
      };
    }

    function startAutoRefresh() {
      clearInterval(state.timer);
      if (!state.autoRefresh) return;
      state.timer = setInterval(function () {
        if (state.username && !state.refreshing && !state.creating && !state.ws) {
          loadEmails({ silent: true, minSpin: 550 });
        }
      }, 5000);
    }

    function setMobileTab(tab) {
      if (tab !== "viewer") tab = "inbox";
      document.body.dataset.mtab = tab;
      el("tabInbox").classList.toggle("active", tab === "inbox");
      el("tabViewer").classList.toggle("active", tab === "viewer");
    }

    function setButtonState(b, d) {
      if (!b) return;
      b.disabled = Boolean(d);
    }

    function updateActionButtons() {
      var has = Boolean(state.username);
      var hasEmails = state.emails.length > 0;
      setButtonState(el("createBtn"), state.creating && state.creatingBtn === "createBtn");
      setButtonState(el("randomBtn"), state.creating && state.creatingBtn === "randomBtn");
      setButtonState(el("copyAddressBtn"), !has);
      setButtonState(el("copyLinkAddressBtn"), !has);
      setButtonState(el("refreshBtn"), !has || state.refreshing);
      setButtonState(el("selectBtn"), !has || !hasEmails);
      el("notifyBtn").classList.toggle("active", state.notifyEnabled);
      el("soundBtn").classList.toggle("active", state.soundEnabled);
      setButtonState(el("deleteAllBtn"), !has || !hasEmails);
    }

    function renderStats(stats) {
      if (stats) state.lastStats = stats;
      var src = stats || state.lastStats || {};
      var total = src.total !== undefined ? Number(src.total || 0) : state.emails.length;
      var unread = src.unread !== undefined ? Number(src.unread || 0) : state.emails.filter(function (i) { return !i.isRead; }).length;
      el("quotaText").textContent = (!stats && !state.lastStats && !state.listLoaded) ? "…/" + MAX_EMAILS : total + "/" + MAX_EMAILS;
      el("quotaBar").style.width = Math.min(100, Math.round((total / MAX_EMAILS) * 100)) + "%";
      el("tabInboxCount").textContent = String(unread || total || 0);
      var st = el("stickerUnread");
      var prev = Number(st.dataset.count || 0);
      st.dataset.count = unread;
      if (unread > 0) {
        st.textContent = (state.lang === "en" ? "NEW! " : "BARU! ") + unread;
        st.classList.remove("sticker-hidden");
        if (unread > prev) {
          st.classList.remove("wiggle");
          void st.offsetWidth;
          st.classList.add("wiggle");
        }
      } else {
        st.classList.add("sticker-hidden");
      }
    }

    function renderAddress() {
      var has = Boolean(state.username);
      el("activeAddressCard").classList.toggle("show", has);
      if (has) {
        el("activeEmailText").textContent = getActiveEmail();
        el("workspaceMeta").textContent = t("workspaceMetaActive") + " " + getActiveEmail();
      } else {
        el("workspaceMeta").textContent = t("workspaceMetaIdle");
      }
    }

    function emptyState(iconSvg, title, desc, cta, onClick) {
      var w = document.createElement("div");
      w.className = "empty";
      var ic = document.createElement("div");
      ic.className = "empty-icon";
      ic.innerHTML = iconSvg;
      var h = document.createElement("h3");
      h.textContent = title;
      var p = document.createElement("p");
      p.textContent = desc;
      w.appendChild(ic);
      w.appendChild(h);
      w.appendChild(p);
      if (cta && onClick) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-small btn-primary";
        b.textContent = cta;
        b.addEventListener("click", onClick);
        w.appendChild(b);
      }
      return w;
    }

    var lastListSig = "";
    function mailContentSig(m) {
      return [m.subject || "", m.from || "", m.snippet || "", m.date || "",
        m.hasHtml ? 1 : 0, m.attachmentCount || 0, m.remoteImageCount || 0].join("\\u0001");
    }
    function fillMailItem(b, m) {
      var kids = Array.prototype.slice.call(b.children);
      kids.forEach(function (c) { if (!c.classList.contains("mail-check")) b.removeChild(c); });
      var row = document.createElement("div");
      row.className = "mail-title-row";
      var subj = document.createElement("span");
      subj.className = "mail-subject";
      subj.textContent = m.subject || t("noSubject");
      var time = document.createElement("span");
      time.className = "mail-time";
      time.textContent = formatDate(m.date);
      row.appendChild(subj);
      row.appendChild(time);
      var from = document.createElement("div");
      from.className = "mail-from";
      from.textContent = m.from || t("unknownSender");
      var chips = document.createElement("div");
      chips.className = "chips";
      var c1 = document.createElement("span");
      c1.className = "chip";
      c1.textContent = m.hasHtml ? "HTML" : "TEXT";
      chips.appendChild(c1);
      if (m.attachmentCount > 0) {
        var c2 = document.createElement("span");
        c2.className = "chip warn";
        c2.textContent = "\\uD83D\\uDCCE " + m.attachmentCount;
        chips.appendChild(c2);
      }
      if (m.remoteImageCount > 0) {
        var c3 = document.createElement("span");
        c3.className = "chip warn";
        c3.textContent = "IMG " + m.remoteImageCount;
        chips.appendChild(c3);
      }
      b.appendChild(row);
      b.appendChild(from);
      if (m.snippet) {
        var snip = document.createElement("div");
        snip.className = "mail-snippet";
        snip.textContent = m.snippet;
        b.appendChild(snip);
      }
      b.appendChild(chips);
      b.dataset.csig = mailContentSig(m);
    }
    function syncMailItem(b, m) {
      if (b.dataset.csig !== mailContentSig(m)) fillMailItem(b, m);
      b.classList.toggle("unread", !m.isRead);
      b.classList.toggle("active", String(m.id) === String(state.selectedId));
      b.classList.toggle("checked", state.checkedIds.has(String(m.id)));
      b.classList.toggle("select-mode", !!state.selectMode);
    }
    function buildMailItem(m) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mail-item";
      b.dataset.mid = String(m.id);
      var check = document.createElement("span");
      check.className = "mail-check";
      check.setAttribute("aria-hidden", "true");
      check.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><path d="M20 6 9 17l-5-5"/></svg>';
      b.appendChild(check);
      b.addEventListener("click", function () {
        var id = b.dataset.mid;
        if (state.selectMode) toggleCheck(id);
        else openEmail(id, true);
      });
      fillMailItem(b, m);
      syncMailItem(b, m);
      return b;
    }
    function renderMailList() {
      var list = el("mailList");
      var q = el("searchInput").value.trim();
      if (!state.username) {
        lastListSig = "empty:nomailbox";
        list.dataset.built = "";
        list.innerHTML = "";
        list.appendChild(emptyState(ICONS.inbox, t("emptyNoMailboxTitle"), t("emptyNoMailboxDesc"), t("openInboxCta"), function () {
          el("username").focus();
        }));
        return;
      }
      if (!state.listLoaded) {
        lastListSig = "empty:loading";
        list.dataset.built = "";
        list.innerHTML = "";
        if (state.listError) list.appendChild(emptyState(ICONS.warn, t("listErrorTitle"), t("listErrorDesc"), t("retryButton"), function () { loadEmails(); }));
        else list.appendChild(emptyState(ICONS.inbox, t("listLoadingTitle"), t("listLoadingDesc")));
        return;
      }
      if (state.emails.length === 0) {
        lastListSig = "empty:" + (q ? "nosearch" : "nomsg");
        list.dataset.built = "";
        list.innerHTML = "";
        if (q) list.appendChild(emptyState(ICONS.search, t("emptyNoSearchTitle"), t("emptyNoSearchDesc")));
        else list.appendChild(emptyState(ICONS.inbox, t("emptyNoMessagesTitle"), t("emptyNoMessagesDesc")));
        return;
      }

      var sig = state.emails.map(function (m) { return m.id + ":" + (m.isRead ? 1 : 0); }).join("|")
        + "#sel=" + (state.selectedId || "")
        + "#mode=" + (state.selectMode ? 1 : 0)
        + "#chk=" + Array.from(state.checkedIds).sort().join(",");
      if (sig === lastListSig && list.dataset.built === "1") return;
      lastListSig = sig;
      list.dataset.built = "1";
      var existing = {};
      var i, ch;
      for (i = list.children.length - 1; i >= 0; i--) {
        ch = list.children[i];
        if (ch.dataset && ch.dataset.mid) existing[ch.dataset.mid] = ch;
        else list.removeChild(ch); 
      }
      var frag = document.createDocumentFragment();
      var seen = {};
      state.emails.forEach(function (m) {
        var id = String(m.id);
        seen[id] = true;
        var node = existing[id];
        if (node) syncMailItem(node, m);
        else { node = buildMailItem(m); node.classList.add("mail-enter"); }
        frag.appendChild(node);
      });
      for (var k in existing) {
        if (!seen[k] && existing[k].parentNode === list) list.removeChild(existing[k]);
      }
      list.appendChild(frag);
    }

    function addMeta(p, l, v) {
      var a = document.createElement("strong");
      a.textContent = l;
      var b = document.createElement("div");
      b.textContent = v || "-";
      p.appendChild(a);
      p.appendChild(b);
    }

    function detectOtps(text, subjLen) {
      if (typeof subjLen !== "number" || subjLen < 0) subjLen = 0;
      var clean = String(text || "")
        .replace(/https?:[/][/][^ ]+/gi, " ")
        .replace(/www[.][^ ]+/gi, " ")
        .replace(/[A-Za-z0-9.+-]+@[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+/g, " ");
      var keyRe = /(otp|passcode|verification|verifikasi|konfirmasi|confirmation|security|keamanan|temporary|kode|code|pin)/gi;
      var keyPos = [];
      var km;
      function isWordChar(ch) { return ch && "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(ch) >= 0; }
      while ((km = keyRe.exec(clean)) !== null) {
        if (isWordChar(clean.charAt(km.index - 1))) continue;
        if (isWordChar(clean.charAt(km.index + km[0].length))) continue;
        keyPos.push(km.index);
      }
      var keyPosSubj = [], keyPosBody = [];
      for (var ki = 0; ki < keyPos.length; ki++) (keyPos[ki] < subjLen ? keyPosSubj : keyPosBody).push(keyPos[ki]);
      function nearestKey(pos) {
        var arr = pos < subjLen ? keyPosSubj : keyPosBody;
        var best = -1;
        for (var i = 0; i < arr.length; i++) {
          var d = Math.abs(arr[i] - pos);
          if (best < 0 || d < best) best = d;
        }
        return best;
      }
      var found = [];
      function consider(code, pos, base) {
        var dist = nearestKey(pos);
        var dKey = dist < 0 ? 9999 : dist;
        var score = base;
        if (dist >= 0 && dist <= 40) score += 60;
        else if (dist >= 0 && dist <= 120) score += 35;
        for (var i = 0; i < found.length; i++) {
          if (found[i].code !== code) continue;
          if (score > found[i].score) found[i].score = score;
          if (pos < found[i].pos) found[i].pos = pos;
          if (dKey < found[i].dist) found[i].dist = dKey;
          return;
        }
        found.push({ code: code, score: score, pos: pos, dist: dKey });
      }
      var m, j;
      var claimed = [];
      var alnumRe = /[A-Za-z0-9]+(-[A-Za-z0-9]+)?/g;
      while ((m = alnumRe.exec(clean)) !== null) {
        var plain = m[0].replace(/-/g, "");
        if (plain.length < 5 || plain.length > 10) continue;
        if (!/[A-Za-z]/.test(plain) || !/[0-9]/.test(plain)) continue;
        var kd = nearestKey(m.index);
        if (kd < 0 || kd > 100) continue;
        var lowPlain = plain.toLowerCase();
        var prefs = ["passcode", "kode", "code", "otp", "pin"];
        for (var pi = 0; pi < prefs.length; pi++) {
          if (lowPlain.indexOf(prefs[pi]) !== 0) continue;
          var rest = plain.slice(prefs[pi].length);
          var allDig = rest.length >= 4 && rest.length <= 8;
          for (var qi = 0; qi < rest.length; qi++) if ("0123456789".indexOf(rest.charAt(qi)) < 0) allDig = false;
          if (allDig) plain = rest;
          break;
        }
        claimed.push([m.index, m.index + m[0].length]);
        consider(plain, m.index, 50);
      }
      var groupRe = /(?<![0-9])[0-9]{3}[ -][0-9]{3}(?![0-9])|(?<![0-9])[0-9]{4}[ -][0-9]{4}(?![0-9])/g;
      while ((m = groupRe.exec(clean)) !== null) {
        var gd = nearestKey(m.index);
        if (gd < 0 || gd > 120) continue;
        claimed.push([m.index, m.index + m[0].length]);
        consider(m[0].replace(/[ -]/g, ""), m.index, 40);
      }
      var numRe = /(?<![0-9])[0-9]{4,8}(?![0-9])/g;
      var runChars = "0123456789 ().+-/";
      while ((m = numRe.exec(clean)) !== null) {
        var tok = m[0], pos = m.index;
        var inside = false;
        for (j = 0; j < claimed.length; j++) if (pos >= claimed[j][0] && pos < claimed[j][1]) inside = true;
        if (inside) continue;
        var s = pos, e = pos + tok.length;
        while (s > 0 && runChars.indexOf(clean.charAt(s - 1)) >= 0) s--;
        while (e < clean.length && runChars.indexOf(clean.charAt(e)) >= 0) e++;
        var runDigits = (clean.slice(s, e).match(/[0-9]/g) || []).length;
        if (runDigits >= 10) continue;
        var pre = clean.slice(Math.max(0, pos - 3), pos).replace(/ /g, "");
        if (pre.charAt(pre.length - 1) === "/") continue;
        var post = clean.slice(pos + tok.length, pos + tok.length + 3).replace(/ /g, "");
        if (post.charAt(0) === "/") continue;
        var preTxt = clean.slice(Math.max(0, pos - 5), pos).replace(/ +$/, "").toLowerCase();
        if (preTxt.endsWith("rp") || preTxt.endsWith("usd") || preTxt.endsWith("$")) continue;
        var preLong = clean.slice(Math.max(0, pos - 12), pos).toLowerCase();
        if (preLong.indexOf("©") >= 0 || preLong.indexOf("copyright") >= 0) continue;
        var dist = nearestKey(pos);
        if (tok.length === 4) {
          var yearShape = /^19[0-9]{2}$|^20[0-9]{2}$/.test(tok);
          if (dist < 0 || dist > (yearShape ? 45 : 120)) continue;
        }
        if (tok.length === 5 && pos >= 5) {
          var upr = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
          if (clean.charAt(pos - 1) === " " && upr.indexOf(clean.charAt(pos - 2)) >= 0 && upr.indexOf(clean.charAt(pos - 3)) >= 0 && clean.charAt(pos - 4) === " " && clean.charAt(pos - 5) === ",") continue;
        }
        consider(tok, pos, tok.length === 6 ? 30 : 20);
      }
      var subjPool = [];
      for (var si = 0; si < found.length; si++) if (found[si].pos < subjLen && found[si].dist <= 40) subjPool.push(found[si]);
      var pool = subjPool;
      if (!pool.length) {
        var hasStrong = false;
        for (var hi = 0; hi < found.length; hi++) if (found[hi].dist <= 40) hasStrong = true;
        if (hasStrong) {
          pool = [];
          for (var fi = 0; fi < found.length; fi++) if (found[fi].dist <= 120) pool.push(found[fi]);
        } else pool = found;
      }
      pool.sort(function (a, b) { return b.score - a.score; });
      return pool.slice(0, 3).map(function (f) { return f.code; });
    }

    function renderViewer() {
      var v = el("viewerBody");
      v.innerHTML = "";
      var selected = state.selectedEmail;
      if (!selected) {
        v.appendChild(emptyState(ICONS.mail, t("emptyViewerTitle"), t("emptyViewerDesc")));
        el("viewerMeta").textContent = t("messageViewerMeta");
        return;
      }
      el("viewerMeta").textContent = selected.from || t("unknownSender");

      var title = document.createElement("h3");
      title.className = "message-title";
      title.textContent = selected.subject || t("noSubject");

      var actions = document.createElement("div");
      actions.className = "viewer-actions";

      function ab(label, svgIcon, fn, danger) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-small" + (danger ? " btn-danger" : "");
        b.innerHTML = svgIcon + " <span></span>";
        b.querySelector("span").textContent = label;
        b.addEventListener("click", fn);
        actions.appendChild(b);
      }

      if (selected.hasHtml) {
        ab(state.viewerMode === "html" ? t("textModeButton") : t("htmlModeButton"), ICONS.code, function () {
          state.viewerMode = state.viewerMode === "html" ? "text" : "html";
          renderViewer();
        });
      }
      if (selected.remoteImageCount > 0 && selected.hasHtml && !selected.remoteImagesAllowed) {
        ab(t("remoteImagesButton"), ICONS.image, function () {
          openEmail(selected.id, true);
        });
      }
      detectOtps((selected.subject || "") + "\\n" + (selected.body || ""), (selected.subject || "").length).forEach(function (otpCode) {
        var ob = document.createElement("button");
        ob.type = "button";
        ob.className = "btn btn-small btn-otp";
        ob.innerHTML = ICONS.copy + " <span></span>";
        ob.querySelector("span").textContent = t("copyOtpButton") + " · " + otpCode;
        ob.addEventListener("click", async function () {
          try {
            await navigator.clipboard.writeText(otpCode);
            showToast(t("otpCopied"));
          } catch (_) {
            showToast(t("copyFailed"), "error");
          }
        });
        actions.appendChild(ob);
      });
      ab(t("copyBodyButton"), ICONS.copy, async function () {
        try {
          await navigator.clipboard.writeText(selected.body || "");
          showToast(t("bodyCopied"));
        } catch (_) {
          showToast(t("copyFailed"), "error");
        }
      });
      ab(t("deleteButton"), ICONS.trash, function () {
        deleteEmail(selected.id);
      }, true);

      v.appendChild(title);
      v.appendChild(actions);

      var meta = document.createElement("div");
      meta.className = "detail-meta";
      addMeta(meta, t("fromLabel"), selected.from || t("unknownSender"));
      addMeta(meta, t("toLabel"), selected.to || getActiveEmail());
      addMeta(meta, t("dateLabel"), formatDate(selected.date));
      addMeta(meta, t("bodyLabel"), selected.hasHtml ? "HTML" : "Text");
      addMeta(meta, t("sizeLabel"), formatBytes(selected.size));
      if (selected.attachmentCount > 0) addMeta(meta, t("attachmentLabel"), t("attachmentsIgnored"));
      v.appendChild(meta);

      var box = document.createElement("div");
      box.className = "body-box";
      if (selected.hasHtml && selected.html && state.viewerMode === "html") {
        var fr = document.createElement("iframe");
        fr.className = "mail-frame";
        fr.setAttribute("sandbox", "allow-popups allow-popups-to-escape-sandbox");
        fr.setAttribute("referrerpolicy", "no-referrer");
        fr.srcdoc = selected.html;
        box.appendChild(fr);
      } else {
        box.classList.add("text-mode");
        var pre = document.createElement("pre");
        pre.className = "mail-body";
        pre.textContent = selected.body || t("emptyBody");
        box.appendChild(pre);
      }
      v.appendChild(box);
    }

    var keySuccessCallback = null;

    function accessSession() {
      try {
        var raw = localStorage.getItem("tm-access");
        if (!raw) return null;
        var data = JSON.parse(raw);
        if (!data || !data.token || !data.exp) return null;
        if (Number(data.exp) <= Math.floor(Date.now() / 1000)) return null;
        return data;
      } catch (_) {
        return null;
      }
    }

    function openKeyDialog(onSuccess, notice) {
      if (typeof onSuccess === "function") keySuccessCallback = onSuccess;
      var kn = el("keyNotice");
      if (kn) {
        if (notice) {
          kn.textContent = notice;
          kn.hidden = false;
        } else if (!el("keyOverlay").classList.contains("show")) {
          kn.hidden = true;
        }
      }
      if (el("keyOverlay").classList.contains("show")) return;
      el("keyIcon").innerHTML = ICONS.warn;
      el("keyInput").value = "";
      var ke = el("keyError");
      ke.textContent = "";
      ke.classList.remove("show");
      el("keyOverlay").classList.add("show");
      document.body.classList.add("modal-open");
      setTimeout(function () { try { el("keyInput").focus(); } catch (_) {} }, 60);
    }

    function closeKeyDialog() {
      el("keyOverlay").classList.remove("show");
      if (!el("confirmOverlay").classList.contains("show")) document.body.classList.remove("modal-open");
      keySuccessCallback = null;
    }

    async function submitAccessKey() {
      var key = el("keyInput").value.trim();
      if (!key) return;
      try {
        var data = await api("/api/access/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: key })
        });
        var exp = data.expiresAt ? Math.floor(new Date(data.expiresAt).getTime() / 1000) : Math.floor(Date.now() / 1000) + 24 * 60 * 60;
        try { localStorage.setItem("tm-access", JSON.stringify({ token: data.token, exp: exp })); } catch (_) {}
        var cb = keySuccessCallback;
        closeKeyDialog();
        showToast(t("unlockDone"));
        if (cb) cb();
      } catch (err) {
        var ke2 = el("keyError");
        ke2.textContent = errorMessage(err);
        ke2.classList.add("show");
      }
    }

    function renderAll() {
      renderAddress();
      renderStats();
      renderMailList();
      renderViewer();
      updateActionButtons();
    }

    function setLang(lang) {
      state.lang = lang === "en" ? "en" : "id";
      localStorage.setItem("tempmail.lang", state.lang);
      document.documentElement.lang = state.lang;
      el("lang-id").classList.toggle("active", state.lang === "id");
      el("lang-en").classList.toggle("active", state.lang === "en");
      document.querySelectorAll("[data-i18n]").forEach(function (n) {
        n.textContent = t(n.getAttribute("data-i18n"));
      });
      document.querySelectorAll("[data-i18n-placeholder]").forEach(function (n) {
        n.setAttribute("placeholder", t(n.getAttribute("data-i18n-placeholder")));
      });
      setStatus(state.statusMode);
      setFormError(state.formError);
      renderAll();
    }

    el("createBtn").addEventListener("click", function () { openMailbox({ silent: false, btn: "createBtn" }); });
    el("randomBtn").addEventListener("click", function () { openMailbox({ random: true, silent: false, btn: "randomBtn" }); });
    el("copyAddressBtn").addEventListener("click", copyAddress);
    el("copyLinkAddressBtn").addEventListener("click", copyLinkAddress);
    el("refreshBtn").addEventListener("click", function () { loadEmails({ silent: false, minSpin: 950 }); });
    el("notifyBtn").addEventListener("click", toggleNotify);
    el("soundBtn").addEventListener("click", toggleSound);
    document.addEventListener("pointerdown", ensureAudio, { once: true });
    el("selectBtn").addEventListener("click", function () { toggleSelectMode(); });
    el("selReadBtn").addEventListener("click", function () { markSelected(true); });
    el("selUnreadBtn").addEventListener("click", function () { markSelected(false); });
    el("selDeleteBtn").addEventListener("click", deleteSelected);
    el("selAllBtn").addEventListener("click", toggleSelectAll);
    el("selCancelBtn").addEventListener("click", function () { toggleSelectMode(false); });
    el("deleteAllBtn").addEventListener("click", deleteAllEmails);
    el("keyCancelBtn").addEventListener("click", closeKeyDialog);
    el("keySubmitBtn").addEventListener("click", submitAccessKey);
    el("keyOverlay").addEventListener("click", function (e) {
      if (e.target === el("keyOverlay")) closeKeyDialog();
    });
    el("keyInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") submitAccessKey();
      if (e.key === "Escape") closeKeyDialog();
    });
    el("searchInput").addEventListener("input", function () {
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(function () {
        loadEmails({ silent: true, minSpin: 400 });
      }, 260);
    });
    el("filterSelect").addEventListener("change", function () { loadEmails({ silent: false, minSpin: 650 }); });
    el("sortSelect").addEventListener("change", function () { loadEmails({ silent: false, minSpin: 650 }); });
    el("username").addEventListener("input", function () {
      if (state.formError) setFormError("");
    });
    el("username").addEventListener("keydown", function (e) {
      if (e.key === "Enter") openMailbox({ silent: false, btn: "createBtn" });
    });
    el("autoRefreshBtn").addEventListener("click", function () {
      state.autoRefresh = !state.autoRefresh;
      localStorage.setItem("tempmail.autoRefresh", String(state.autoRefresh));
      el("autoRefreshBtn").classList.toggle("active", state.autoRefresh);
      startAutoRefresh();
      showToast(state.autoRefresh ? t("autoOn") : t("autoOff"));
    });
    el("lang-id").addEventListener("click", function () { setLang("id"); });
    el("lang-en").addEventListener("click", function () { setLang("en"); });
    el("tabInbox").addEventListener("click", function () { setMobileTab("inbox"); });
    el("tabViewer").addEventListener("click", function () { setMobileTab("viewer"); });
    el("mobileBackBtn").addEventListener("click", function () { setMobileTab("inbox"); });
    el("confirmCancelBtn").addEventListener("click", function () { closeConfirmDialog(false); });
    el("confirmActionBtn").addEventListener("click", function () { closeConfirmDialog(true); });
    el("confirmOverlay").addEventListener("click", function (e) {
      if (e.target === el("confirmOverlay")) closeConfirmDialog(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && el("confirmOverlay").classList.contains("show")) closeConfirmDialog(false);
    });

    setLang(state.lang);
    if (state.username) {
      el("username").value = state.username;
      updateUrl();
      loadEmails({ silent: true, minSpin: 650 });
      setStatus("online");
    } else {
      renderAll();
    }
    startAutoRefresh();
    startConnectivityWatch();
  </script>
</body>
</html>`;
}
