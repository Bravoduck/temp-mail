import { escapeHtml, escapeRegex } from "../utils/common.js";

export class EmailHtmlSanitizer {
sanitizeEmailHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?<\/embed>/gi, "")
    .replace(/<form[\s\S]*?<\/form>/gi, "")
    .replace(/<input[\s\S]*?>/gi, "")
    .replace(/<button[\s\S]*?<\/button>/gi, "")
    .replace(/<meta[\s\S]*?>/gi, "")
    .replace(/\son\w+=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(srcdoc|formaction|xlink:href)=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[\s\S]*?\2/gi, '$1="#"')
    .replace(/javascript:/gi, "#");
}

processRemoteImages(html, blockAll) {
  return String(html || "").replace(/<img\b([^>]*?)\s+src=(['"])(https?:\/\/[^'"]+)\2([^>]*)>/gi, function (match, before, quote, src, after) {
    const dims = before + " " + after;
    // 1x1 tracking pixels are hidden outright; a placeholder would leak stray text into the message body.
    const tracker = (/width\s*=\s*["']?[01]["']?[\s/>"']/i.test(dims) && /height\s*=\s*["']?[01]["']?[\s/>"']/i.test(dims)) || (/width\s*:\s*1px/i.test(dims) && /height\s*:\s*1px/i.test(dims));
    if (!blockAll && !tracker) return match;
    return '<img' + before + ' src="" data-remote-src="' + escapeHtml(src) + '" data-remote-blocked="true" alt=""' + (tracker ? ' data-tracker="true"' : '') + after + '>';
  });
}

blockRemoteImages(html) {
  return this.processRemoteImages(html, true);
}

hideTrackerImages(html) {
  return this.processRemoteImages(html, false);
}

countRemoteImages(html) {
  const matches = String(html || "").match(/<img\b[^>]*\s+src=(['"])https?:\/\//gi);
  return matches ? matches.length : 0;
}

injectEmailPreviewHelpers(html, options = {}) {
  const allowRemoteImages = Boolean(options.allowRemoteImages);
  const fitWidths = [320, 340, 360, 375, 380, 390, 400, 420, 430, 440, 450, 460, 480, 500, 520, 540, 550, 560, 580, 600, 620, 640, 650, 660, 680, 700, 720, 740, 750, 760, 772, 780, 800];
  let fitCss = "";
  for (const w of fitWidths) {
    fitCss += '@media (max-width: ' + (w + 8) + 'px) { table[width="' + w + '"], table[width="' + w + 'px"] { width: 100% !important; } img[width="' + w + '"]:not([data-remote-blocked]), img[width="' + w + 'px"]:not([data-remote-blocked]) { width: 100% !important; height: auto !important; } }\n      ';
  }
  const helperStyle = `
    <style>
      html, body { margin: 0 !important; padding: 0 !important; min-height: 100%; font-family: Arial, Helvetica, sans-serif; overflow-x: hidden !important; }
      img { max-width: 100% !important; }
      img:not([height]) { height: auto !important; }
      img[data-remote-blocked="true"] { display: inline-block; width: 180px !important; height: 36px !important; aspect-ratio: auto !important; border: 1px dashed #cbd5e1; border-radius: 10px; background: #f8fafc; }
      img[data-tracker="true"] { display: none !important; }
      @media (max-width: 820px) {
        div { width: auto !important; }
        td, div, section, article, header, footer, center, figure { max-width: 100% !important; }
        table, td, div, section, article, header, footer, center, figure { min-width: 0 !important; }
      }
      @media (max-width: 480px) {
        table[width]:not([width$="%"]) { width: 100% !important; }
      }
      ${fitCss}
      html { scrollbar-width: thin; scrollbar-color: #1a1a1a #eef1f4; }
      ::-webkit-scrollbar { width: 10px; height: 10px; }
      ::-webkit-scrollbar-track { background: #eef1f4; }
      ::-webkit-scrollbar-thumb { background: #1a1a1a; border: 2px solid #ffffff; border-radius: 999px; }
      ::-webkit-scrollbar-thumb:hover { background: #faae2b; }
      a { word-break: break-word; }
      pre { white-space: pre-wrap; overflow-wrap: anywhere; }
    </style>
  `;
  const base = '<base target="_blank"><meta name="referrer" content="no-referrer">';

  let safe = this.sanitizeEmailHtml(html);
  safe = allowRemoteImages ? this.hideTrackerImages(safe) : this.blockRemoteImages(safe);

  if (/<html[\s\S]*?>/i.test(safe)) {
    if (/<head[\s\S]*?>/i.test(safe)) {
      return "<!DOCTYPE html>" + safe.replace(/<head([\s\S]*?)>/i, function (match) {
        return match + base + helperStyle;
      });
    }

    return "<!DOCTYPE html>" + safe.replace(/<html([\s\S]*?)>/i, function (match) {
      return match + "<head>" + base + helperStyle + "</head>";
    });
  }

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    ${base}
    ${helperStyle}
  </head>
  <body>${safe}</body>
</html>`;
}

replaceCidImages(html, cidImages) {
  let output = String(html || "");
  Object.keys(cidImages || {}).forEach(function (cid) {
    const dataUrl = cidImages[cid];
    const pattern = new RegExp("cid:" + escapeRegex(cid), "gi");
    output = output.replace(pattern, dataUrl);
  });
  return output;
}

rewriteRemoteImagesViaProxy(html) {
  if (!html) return html;
  const swap = (m, pre, u, post) => {
    if (!/^https?:\/\//i.test(u)) return m;
    return pre + "/api/img?u=" + encodeURIComponent(u) + post;
  };
  return html.replace(/<img\b[^>]*>/gi, (tag) =>
    tag
      .replace(/(src\s*=\s*")([^"]+)(")/i, swap)
      .replace(/(src\s*=\s*')([^']+)(')/i, swap)
  );
}
}
