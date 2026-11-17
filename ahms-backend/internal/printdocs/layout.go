// Package printdocs renders the hospital's paper forms as print-ready A4
// HTML documents. Every document shares one letterhead, one stylesheet and
// one signature footer so the printed output matches the physical forms.
//
// Documents are always built from records that were already authorised by
// the calling module's service layer (data scope + permissions), never from
// request parameters.
package printdocs

import (
	"fmt"
	"html"
	"strings"
	"time"
)

// Hospital identity used on every printed form. Kept in one place so a
// change here updates all documents.
const (
	HospitalName    = "MAITRI COLLEGE OF AYURVEDIC MEDICAL & RESEARCH INSTITUTE"
	HospitalAddress = "G.E. ROAD, ANJORA, DURG (C.G.) 491001"
	HospitalContact = "Ph. : 0788-0788-2991355, 0788-2998135 · mcdrcmcn@gmail.com"
	HospitalTagline = "RUN BY : MAITRI EDUCATIONAL SOCIETY"
	HospitalShort   = "MAITRI"
)

// Field is one label/value pair in a document's header grid.
type Field struct {
	Label string
	Value string
}

// Section is a titled block of arbitrary HTML (a table, list or paragraph).
type Section struct {
	Title string
	HTML  string
}

// Page is one physical A4 sheet of a document.
type Page struct {
	// Sections rendered on this page.
	Sections []Section
	// FooterNote is printed at the bottom-left of the page.
	FooterNote string
	// PageNo/TotalPages enable "Page X of Y". TotalPages 0 means single page.
	PageNo     int
	TotalPages int
}

// Document is a complete printable form.
type Document struct {
	// Title is the form name printed in the centre banner, e.g. "OPD SLIP".
	Title string
	// Subtitle optionally qualifies the form, e.g. "Indoor Case File".
	Subtitle string
	// MetaFields render in the header grid below the banner.
	MetaFields []Field
	// MetaPerRow is the number of label/value pairs per meta row (default 2).
	MetaPerRow int
	// Pages are the sheets of the document. At least one is required.
	Pages []Page
	// Signatures are the signature captions, right-aligned at the bottom of
	// the last page.
	Signatures []string
	// AutoPrint triggers the browser print dialog on load.
	AutoPrint bool
	// Paginate enables measured page numbering for narrative forms whose
	// height is not known server-side (consultation note, case history ...).
	// The script measures the rendered content and overlays "Page X of Y"
	// markers at each A4 boundary, so the printed paper is never mislabelled.
	Paginate bool
	// ToolbarNote is shown next to the print button on screen.
	ToolbarNote string
	// GeneratedAt stamps the document. Zero means time.Now().
	GeneratedAt time.Time
}

// Render turns a Document into a self-contained HTML page.
func Render(doc Document) string {
	if doc.MetaPerRow <= 0 {
		doc.MetaPerRow = 2
	}
	if len(doc.Pages) == 0 {
		doc.Pages = []Page{{}}
	}
	generated := doc.GeneratedAt
	if generated.IsZero() {
		generated = time.Now()
	}

	var b strings.Builder
	b.WriteString("<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n")
	b.WriteString("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n")
	fmt.Fprintf(&b, "<title>%s — %s</title>\n", esc(doc.Title), esc(HospitalName))
	b.WriteString(styleBlock)

	// Auto print (opt-in) — the toolbar button is the primary path.
	if doc.AutoPrint {
		b.WriteString("<script>window.addEventListener('load',function(){setTimeout(function(){window.print()},350)})</script>\n")
	}
	if doc.Paginate {
		b.WriteString(pageNumberScript)
	}
	b.WriteString("</head>\n<body>\n")

	b.WriteString("<div class=\"toolbar no-print\">\n")
	if doc.ToolbarNote != "" {
		fmt.Fprintf(&b, "<span class=\"toolbar-note\">%s</span>\n", esc(doc.ToolbarNote))
	}
	b.WriteString("<button type=\"button\" onclick=\"window.print()\">Print / Save as PDF</button>\n")
	b.WriteString("<button type=\"button\" class=\"ghost\" onclick=\"window.close()\">Close</button>\n")
	b.WriteString("</div>\n")

	last := len(doc.Pages) - 1
	for i, page := range doc.Pages {
		b.WriteString(renderPage(doc, page, i == last))
	}

	fmt.Fprintf(&b, "<div class=\"screen-note no-print\">%s · %s · computer-generated document</div>\n",
		esc(HospitalName), esc(generated.Format("02 Jan 2006 15:04")))
	b.WriteString("</body>\n</html>\n")
	return b.String()
}

func renderPage(doc Document, page Page, isLast bool) string {
	var b strings.Builder
	class := ""
	if isLast {
		class += " last"
	}
	if doc.Paginate {
		class += " flow"
	}
	fmt.Fprintf(&b, "<section class=\"page%s\" data-footer=\"%s\">\n", class, esc(page.FooterNote))
	if doc.Paginate {
		b.WriteString("<div class=\"flow-body\">\n")
	}

	b.WriteString("<header class=\"letterhead\">\n")
	fmt.Fprintf(&b, "<div class=\"logo\">%s</div>\n", esc(HospitalShort))
	b.WriteString("<div class=\"lh-text\">\n")
	fmt.Fprintf(&b, "<h1>%s</h1>\n", esc(HospitalName))
	fmt.Fprintf(&b, "<p class=\"lh-tag\">%s</p>\n", esc(HospitalTagline))
	fmt.Fprintf(&b, "<p class=\"lh-addr\">%s · %s</p>\n", esc(HospitalAddress), esc(HospitalContact))
	b.WriteString("</div>\n</header>\n")

	b.WriteString("<h2 class=\"doc-title\">")
	b.WriteString(esc(doc.Title))
	b.WriteString("</h2>\n")
	if doc.Subtitle != "" {
		fmt.Fprintf(&b, "<p class=\"doc-sub\">%s</p>\n", esc(doc.Subtitle))
	}

	// Meta grid only on the first page; continuation pages repeat the title.
	if page.PageNo <= 1 && len(doc.MetaFields) > 0 {
		b.WriteString(KVGrid(doc.MetaFields, doc.MetaPerRow))
	}

	for _, s := range page.Sections {
		if s.Title != "" {
			fmt.Fprintf(&b, "<h3 class=\"section-title\">%s</h3>\n", esc(s.Title))
		}
		b.WriteString(s.HTML)
	}

	if isLast && len(doc.Signatures) > 0 {
		b.WriteString("<div class=\"signatures\">\n")
		for _, s := range doc.Signatures {
			fmt.Fprintf(&b, "<div class=\"sig\"><span>%s</span></div>\n", esc(s))
		}
		b.WriteString("</div>\n")
	}

	b.WriteString("<footer class=\"page-footer\">\n")
	fmt.Fprintf(&b, "<span>%s</span>\n", esc(page.FooterNote))
	switch {
	case page.TotalPages > 1:
		fmt.Fprintf(&b, "<span>Page %d of %d</span>\n", page.PageNo, page.TotalPages)
	case page.TotalPages == 1:
		b.WriteString("<span>Page 1 of 1</span>\n")
	default:
		fmt.Fprintf(&b, "<span>%s</span>\n", esc(doc.Title))
	}
	b.WriteString("</footer>\n")
	if doc.Paginate {
		b.WriteString("</div>\n")
	}
	b.WriteString("</section>\n")
	return b.String()
}

// KVGrid renders label/value pairs in a bordered grid. perRow is the number
// of label+value pairs on each row (2, 3 or 4).
func KVGrid(fields []Field, perRow int) string {
	if perRow <= 0 {
		perRow = 2
	}
	var b strings.Builder
	b.WriteString("<table class=\"kv\">\n")
	for i := 0; i < len(fields); i += perRow {
		b.WriteString("<tr>")
		for j := 0; j < perRow; j++ {
			idx := i + j
			if idx < len(fields) {
				f := fields[idx]
				fmt.Fprintf(&b, "<td class=\"lbl\">%s</td><td class=\"val\">%s</td>", esc(f.Label), val(f.Value))
			} else {
				b.WriteString("<td class=\"lbl\"></td><td class=\"val\"></td>")
			}
		}
		b.WriteString("</tr>\n")
	}
	b.WriteString("</table>\n")
	return b.String()
}

// Table renders a bordered data table. widths may be empty; otherwise it must
// match the header count (values like "12%", "22%").
func Table(headers []string, rows [][]string, widths []string) string {
	var b strings.Builder
	b.WriteString("<table class=\"grid\">\n<thead><tr>")
	for i, h := range headers {
		if i < len(widths) && widths[i] != "" {
			fmt.Fprintf(&b, "<th style=\"width:%s\">%s</th>", esc(widths[i]), esc(h))
		} else {
			fmt.Fprintf(&b, "<th>%s</th>", esc(h))
		}
	}
	b.WriteString("</tr></thead>\n<tbody>\n")
	if len(rows) == 0 {
		fmt.Fprintf(&b, "<tr><td colspan=\"%d\" class=\"empty\">No records</td></tr>\n", max(len(headers), 1))
	}
	for _, r := range rows {
		b.WriteString("<tr>")
		for _, c := range r {
			fmt.Fprintf(&b, "<td>%s</td>", val(c))
		}
		b.WriteString("</tr>\n")
	}
	b.WriteString("</tbody>\n</table>\n")
	return b.String()
}

// TextBlock renders a labelled free-text paragraph. Empty values print an
// em dash rather than a fabricated value.
func TextBlock(label, body string) string {
	var b strings.Builder
	if label != "" {
		fmt.Fprintf(&b, "<h3 class=\"section-title\">%s</h3>\n", esc(label))
	}
	fmt.Fprintf(&b, "<p class=\"para\">%s</p>\n", val(body))
	return b.String()
}

// Bullets renders a list, or a dash placeholder when empty.
func Bullets(items []string) string {
	var clean []string
	for _, it := range items {
		if strings.TrimSpace(it) != "" {
			clean = append(clean, it)
		}
	}
	if len(clean) == 0 {
		return "<p class=\"para\">—</p>\n"
	}
	var b strings.Builder
	b.WriteString("<ul class=\"bullets\">")
	for _, it := range clean {
		fmt.Fprintf(&b, "<li>%s</li>", esc(it))
	}
	b.WriteString("</ul>\n")
	return b.String()
}

// Chunk splits rows into pages of at most n rows.
func Chunk(rows [][]string, n int) [][][]string {
	if n <= 0 {
		n = 20
	}
	var out [][][]string
	for i := 0; i < len(rows); i += n {
		end := i + n
		if end > len(rows) {
			end = len(rows)
		}
		out = append(out, rows[i:end])
	}
	if len(out) == 0 {
		out = append(out, [][]string{})
	}
	return out
}

// esc escapes untrusted text for HTML output.
func esc(s string) string { return html.EscapeString(strings.TrimSpace(s)) }

// val renders a value or an em dash when the record has no value. It never
// invents data.
func val(s string) string {
	if strings.TrimSpace(s) == "" {
		return "—"
	}
	return esc(s)
}

// Date formats a time as the hospital's date style.
func Date(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.Format("02 Jan 2006")
}

// DateTime formats a timestamp with time, unless the time component is
// midnight — bed-history and other date-only columns then print just the date
// instead of a misleading "00:00".
func DateTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	if t.Hour() == 0 && t.Minute() == 0 && t.Second() == 0 {
		return t.Format("02 Jan 2006")
	}
	return t.Format("02 Jan 2006, 15:04")
}

// AgeSex builds the "34 yrs / MALE" cell used across forms.
func AgeSex(age int, gender string) string {
	switch {
	case age > 0 && gender != "":
		return fmt.Sprintf("%d yrs / %s", age, gender)
	case gender != "":
		return gender
	case age > 0:
		return fmt.Sprintf("%d yrs", age)
	}
	return ""
}

// JSONString reads a string value out of a models.JSONB map.
func JSONString(m map[string]interface{}, keys ...string) string {
	for _, k := range keys {
		v, ok := m[k]
		if !ok || v == nil {
			continue
		}
		switch t := v.(type) {
		case string:
			if strings.TrimSpace(t) != "" {
				return t
			}
		case float64:
			return trimFloat(t)
		case int:
			return fmt.Sprintf("%d", t)
		case bool:
			if t {
				return "Yes"
			}
			return "No"
		}
	}
	return ""
}

func trimFloat(f float64) string {
	if f == float64(int64(f)) {
		return fmt.Sprintf("%d", int64(f))
	}
	return strings.TrimRight(strings.TrimRight(fmt.Sprintf("%.2f", f), "0"), ".")
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}
