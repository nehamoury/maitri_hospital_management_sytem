package printdocs

// styleBlock is the single stylesheet shared by every printed form. It is
// tuned for A4 (210×297mm): 14mm top/bottom and 12mm side margins, 11–12px
// body text so clinical tables stay readable on paper.
const styleBlock = `<style>
  :root { --ink:#111827; --muted:#475569; --line:#94a3b8; --teal:#0f766e; }
  * { box-sizing: border-box; }
  body { margin:0; background:#e5e7eb; color:var(--ink);
         font-family:"Segoe UI", Roboto, Arial, Helvetica, sans-serif; font-size:12px; line-height:1.45; }

  .toolbar { position:sticky; top:0; z-index:20; display:flex; gap:8px; align-items:center;
             justify-content:flex-end; padding:10px 18px; background:#0f172a; color:#fff; }
  .toolbar-note { margin-right:auto; font-size:12px; opacity:.85; }
  .toolbar button { font:inherit; font-weight:600; padding:7px 14px; border-radius:6px; border:0;
                    background:#0d9488; color:#fff; cursor:pointer; }
  .toolbar button.ghost { background:transparent; border:1px solid #94a3b8; }
  .toolbar button:hover { filter:brightness(1.08); }

  .page { position:relative; width:210mm; min-height:297mm; margin:14px auto; padding:14mm 12mm 12mm;
          background:#fff; box-shadow:0 4px 18px rgba(15,23,42,.18);
          display:flex; flex-direction:column; }
  .page.last { margin-bottom:14px; }

  .letterhead { display:flex; gap:12px; align-items:center; border-bottom:3px double var(--teal);
                padding-bottom:7px; }
  .logo { flex:0 0 46px; width:46px; height:46px; border-radius:50%; background:var(--teal); color:#fff;
          display:flex; align-items:center; justify-content:center; font-weight:800; font-size:10px;
          letter-spacing:.5px; text-align:center; }
  .lh-text { flex:1; }
  .lh-text h1 { margin:0; font-size:16.5px; line-height:1.2; letter-spacing:.2px; }
  .lh-tag { margin:1px 0 0; font-size:10.5px; font-weight:600; color:var(--teal);
            text-transform:uppercase; letter-spacing:.09em; }
  .lh-addr { margin:1px 0 0; font-size:9.5px; color:var(--muted); }

  .doc-title { margin:10px 0 0; padding:4px 0; text-align:center; font-size:13px; font-weight:700;
               letter-spacing:.18em; text-transform:uppercase; border-top:1px solid var(--line);
               border-bottom:1px solid var(--line); }
  .doc-sub { margin:3px 0 0; text-align:center; font-size:10px; color:var(--muted); }

  table.kv { width:100%; border-collapse:collapse; margin-top:8px; }
  table.kv td { border:1px solid #cbd5e1; padding:3px 5px; vertical-align:top; font-size:11px; }
  table.kv td.lbl { width:12%; background:#f1f5f9; font-size:8.8px; font-weight:700; color:#334155;
                    text-transform:uppercase; letter-spacing:.04em; }
  table.kv td.val { font-weight:600; }

  h3.section-title { margin:11px 0 4px; font-size:10px; font-weight:700; color:var(--teal);
                     text-transform:uppercase; letter-spacing:.09em;
                     border-bottom:1px solid #cbd5e1; padding-bottom:2px; }
  p.para { margin:2px 0 5px; font-size:11.5px; white-space:pre-wrap; text-align:justify; }
  ul.bullets { margin:2px 0 6px 16px; padding:0; font-size:11.5px; }
  ul.bullets li { margin:1px 0; }

  table.grid { width:100%; border-collapse:collapse; margin-top:5px; font-size:10.6px; }
  table.grid th, table.grid td { border:1px solid var(--line); padding:4px 5px; vertical-align:top; }
  table.grid th { background:#e2e8f0; font-size:9px; font-weight:700; text-align:left;
                  text-transform:uppercase; letter-spacing:.04em; }
  table.grid tbody tr:nth-child(even) td { background:#f8fafc; }
  table.grid td.empty { text-align:center; color:#64748b; font-style:italic; padding:10px; }

  .signatures { display:flex; justify-content:flex-end; gap:48px; margin-top:auto;
                padding-top:34px; }
  .sig { min-width:180px; border-top:1px solid var(--ink); padding-top:4px; text-align:center;
         font-size:10.5px; font-weight:600; }

  .page-footer { display:flex; justify-content:space-between; gap:12px; margin-top:10px;
                 padding-top:4px; border-top:1px solid #cbd5e1; font-size:8.8px; color:var(--muted); }

  .screen-note { text-align:center; font-size:11px; color:#64748b; padding:0 0 22px; }

  .pgno { display:none; }

  /* Measured documents flow as one continuous block so page breaks stay
     predictable; signatures follow the content instead of being pinned. */
  .page.flow { display:block; }
  .page.flow .signatures { margin-top:26px; padding-top:26px; }

  /* Page footer + explicit break injected by the measuring script. */
  .flow-foot { display:flex; justify-content:space-between; gap:12px; margin-top:14px;
               padding-top:3px; border-top:1px solid #cbd5e1; font-size:8.8px; color:var(--muted); }
  .flow-break { display:none; }

  @media print {
    html, body { background:#fff; }
    .no-print { display:none !important; }
    .page { width:auto; min-height:0; margin:0; padding:0; box-shadow:none; }
    .page:not(.last) { page-break-after:always; break-after:page; }
    .page.last { page-break-after:auto; }
    table.grid, table.kv { page-break-inside:auto; }
    tr { page-break-inside:avoid; break-inside:avoid; }
    thead { display:table-header-group; }
    h3.section-title { page-break-after:avoid; break-after:avoid; }
    .signatures { page-break-inside:avoid; break-inside:avoid; }

    /* Measured narrative forms carry their own page footer per sheet. */
    .flow .page-footer { display:none; }
    .flow-break { display:block; height:0; margin:0; padding:0; border:0;
                  break-after:page; page-break-after:always; }
    .flow-foot { break-inside:avoid; page-break-inside:avoid; }

    @page { size:A4; margin:14mm 12mm 12mm; }
  }
</style>
`

// pageNumberScript overlays "Page X of Y" markers at each A4 boundary for
// narrative forms. It measures the real rendered height, so a two-page
// consultation note is labelled 1 of 2 / 2 of 2 instead of claiming 1 of 1.
const pageNumberScript = `<script>
(function () {
  // Printable content height of one A4 sheet: 297mm - 14mm - 12mm top/bottom
  // margins at 96dpi. Keep 26px in reserve for the page footer line.
  var PRINTABLE = 1024 - 26;

  function outerHeight(el) {
    var cs = getComputedStyle(el);
    return el.getBoundingClientRect().height +
      (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
  }

  function layout() {
    var page = document.querySelector('.page.flow');
    if (!page) { return; }
    var body = page.querySelector('.flow-body');
    if (!body) { return; }

    // Remove artifacts from a previous run so recalculating is idempotent.
    var junk = page.querySelectorAll('.flow-break, .flow-foot');
    for (var j = 0; j < junk.length; j++) { junk[j].parentNode.removeChild(junk[j]); }

    var kids = [];
    for (var i = 0; i < body.children.length; i++) { kids.push(body.children[i]); }

    // A section title travels with the block that follows it, so a heading is
    // never orphaned at the bottom of a page. Signatures + built-in footer
    // form one unsplittable tail group.
    var head = [], groups = [], tail = [], cur = null;
    for (var k = 0; k < kids.length; k++) {
      var n = kids[k];
      if (n.classList.contains('signatures') || n.classList.contains('page-footer')) {
        tail.push(n);
        cur = null;
        continue;
      }
      if (n.classList.contains('section-title')) {
        cur = { nodes: [n] };
        groups.push(cur);
      } else if (cur) {
        cur.nodes.push(n);
      } else {
        head.push(n);
      }
    }

    function measure(nodes) {
      var h = 0;
      for (var q = 0; q < nodes.length; q++) { h += outerHeight(nodes[q]); }
      return h;
    }

    var used = measure(head);
    var breaks = [];
    var pages = 1;
    for (var g = 0; g < groups.length; g++) {
      var hgt = measure(groups[g].nodes);
      groups[g].height = hgt;
      if (used > 0 && used + hgt > PRINTABLE) {
        breaks.push(g);
        pages++;
        used = 0;
      }
      used += hgt;
    }
    if (tail.length > 0) {
      var tailH = measure(tail);
      if (used > 0 && used + tailH > PRINTABLE) {
        pages++;
        used = 0;
      }
    }

    var footerText = page.getAttribute('data-footer') || '';
    function footer(n) {
      var f = document.createElement('div');
      f.className = 'flow-foot';
      var l = document.createElement('span');
      l.textContent = footerText;
      var r = document.createElement('span');
      r.textContent = 'Page ' + n + ' of ' + pages;
      f.appendChild(l);
      f.appendChild(r);
      return f;
    }

    var pageNo = 1;
    for (var b = 0; b < breaks.length; b++) {
      var group = groups[breaks[b]];
      var brk = document.createElement('div');
      brk.className = 'flow-break';
      body.insertBefore(brk, group.nodes[0]);
      body.insertBefore(footer(pageNo), brk);
      pageNo++;
    }
    body.appendChild(footer(pageNo));
  }

  document.addEventListener('DOMContentLoaded', layout);
  window.addEventListener('load', layout);
  window.addEventListener('beforeprint', layout);
})();
</script>
`
