package printdocs

import (
	"fmt"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// ---------------------------------------------------------------------------
// OPD Slip
// ---------------------------------------------------------------------------

// OPDSlip prints the registration slip for an encounter (the hospital's OPD
// slip). GET /encounters/{id}/opd-slip
func (h *Handler) OPDSlip(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		badRequest(c, "invalid encounter id")
		return
	}
	enc, err := h.encounters.GetByID(id, scopeFrom(c))
	if err != nil {
		notFound(c, "encounter not found")
		return
	}

	chief := latestChiefComplaint(enc)
	fee := ""
	if enc.ConsultationFee > 0 {
		fee = fmt.Sprintf("₹ %.2f", enc.ConsultationFee)
	}

	meta := []Field{
		{Label: "Registration / UHID", Value: enc.Patient.UHID},
		{Label: "Date", Value: Date(enc.VisitDate)},
		{Label: "Patient Name", Value: enc.Patient.FullName},
		{Label: "Age / Sex", Value: AgeSex(enc.Patient.Age, enc.Patient.Gender)},
		{Label: "Mobile", Value: enc.Patient.Mobile},
		{Label: "Token No.", Value: fmt.Sprintf("%d", enc.TokenNumber)},
		{Label: "Department", Value: enc.Department.Name},
		{Label: "Doctor", Value: doctorLabel(enc.Doctor)},
		{Label: "Encounter Type", Value: enc.EncounterType},
		{Label: "Visit Type", Value: strings.ReplaceAll(enc.VisitType, "_", " ")},
		{Label: "Consultation Fee", Value: fee},
		{Label: "Status", Value: enc.Status},
		{Label: "Address", Value: address(enc.Patient)},
	}

	sections := []Section{{
		Title: "Chief Complaint",
		HTML:  TextBlock("", chief),
	}}
	if enc.Patient.Allergies != "" {
		sections = append(sections, Section{Title: "Known Allergies", HTML: TextBlock("", enc.Patient.Allergies)})
	}

	doc := Document{
		Title:       "OPD Slip",
		Subtitle:    "Out-Patient Registration & Consultation Token",
		MetaFields:  meta,
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, PageNo: 1, TotalPages: 1, FooterNote: "Keep this slip safe — show it at the consultation room and pharmacy."}},
		Signatures:  []string{"Patient / Attendant", "Registration Desk"},
		AutoPrint:   autoPrint(c),
		ToolbarNote: "OPD slip · " + enc.Patient.UHID,
	}
	htmlOut(c, Render(doc))
	h.auditPrint(c, "encounter.print", "encounter", enc.ID.String())
}

// latestChiefComplaint returns the chief complaint from the most recent
// consultation of the encounter, or "" when none was recorded.
func latestChiefComplaint(enc *models.Encounter) string {
	var latest *models.Consultation
	for i := range enc.Consultations {
		con := &enc.Consultations[i]
		if latest == nil || con.CreatedAt.After(latest.CreatedAt) {
			latest = con
		}
	}
	if latest == nil {
		return ""
	}
	return latest.ChiefComplaints
}

// ---------------------------------------------------------------------------
// Consultation note & Case History (consultation based)
// ---------------------------------------------------------------------------

// ConsultationNote prints the doctor's consultation record. It is distinct
// from the prescription layout.
// GET /consultations/{id}/print
func (h *Handler) ConsultationNote(c *gin.Context) {
	con, enc, ok := h.loadConsultation(c)
	if !ok {
		return
	}
	doc := buildConsultationDoc(con, enc, consultationDocNote)
	htmlOut(c, Render(doc))
	h.auditPrint(c, "consultation.print", "consultation", con.ID.String())
}

// ConsultationCaseHistory prints the structured Case History form for a
// consultation (History + General Physical Examination + Ashtavidha
// Pariksha + Ayurveda assessment).
// GET /consultations/{id}/case-history
func (h *Handler) ConsultationCaseHistory(c *gin.Context) {
	con, enc, ok := h.loadConsultation(c)
	if !ok {
		return
	}
	doc := buildConsultationDoc(con, enc, consultationDocCaseHistory)
	htmlOut(c, Render(doc))
	h.auditPrint(c, "casehistory.print", "consultation", con.ID.String())
}

func (h *Handler) loadConsultation(c *gin.Context) (*models.Consultation, *models.Encounter, bool) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		badRequest(c, "invalid consultation id")
		return nil, nil, false
	}
	con, err := h.consultations.GetByID(id, scopeFrom(c))
	if err != nil {
		// Fallback: try resolving by Encounter ID in case caller passed encounter id
		con, err = h.consultations.GetByEncounterID(id, scopeFrom(c))
		if err != nil {
			notFound(c, "consultation not found")
			return nil, nil, false
		}
	}
	enc, err := h.encounters.GetByID(con.EncounterID, scopeFrom(c))
	if err != nil {
		notFound(c, "encounter not found")
		return nil, nil, false
	}
	return con, enc, true
}

type consultationDocKind int

const (
	consultationDocNote consultationDocKind = iota
	consultationDocCaseHistory
)

// buildConsultationDoc renders either the consultation note or the case
// history form from the same saved record.
func buildConsultationDoc(con *models.Consultation, enc *models.Encounter, kind consultationDocKind) Document {
	meta := []Field{
		{Label: "UHID", Value: enc.Patient.UHID},
		{Label: "Date", Value: Date(enc.VisitDate)},
		{Label: "Patient", Value: enc.Patient.FullName},
		{Label: "Age / Sex", Value: AgeSex(enc.Patient.Age, enc.Patient.Gender)},
		{Label: "Department", Value: enc.Department.Name},
		{Label: "Consultant", Value: doctorLabel(enc.Doctor)},
		{Label: "Encounter", Value: enc.EncounterType},
		{Label: "Token No.", Value: fmt.Sprintf("%d", enc.TokenNumber)},
		{Label: "Visit Type", Value: strings.ReplaceAll(enc.VisitType, "_", " ")},
		{Label: "Follow-up", Value: Date(deref(con.FollowUpDate))},
	}

	var sections []Section
	add := func(title, html string) {
		if strings.TrimSpace(html) != "" {
			sections = append(sections, Section{Title: title, HTML: html})
		}
	}

	// Vitals are shown whenever the doctor recorded any.
	if len(con.Vitals) > 0 {
		add("Vitals", Table(
			[]string{"Height", "Weight", "BMI", "Temp", "Pulse", "BP", "Resp.", "SpO₂", "Sugar"},
			[][]string{{
				unit(JSONString(con.Vitals, "height"), "cm"),
				unit(JSONString(con.Vitals, "weight"), "kg"),
				JSONString(con.Vitals, "bmi"),
				unit(JSONString(con.Vitals, "temperature"), "°F"),
				unit(JSONString(con.Vitals, "pulse"), "/min"),
				bpString(con.Vitals),
				unit(JSONString(con.Vitals, "respiratory_rate"), "/min"),
				unit(JSONString(con.Vitals, "spo2"), "%"),
				unit(JSONString(con.Vitals, "blood_sugar"), "mg/dL"),
			}},
			nil,
		))
	}

	if kind == consultationDocNote {
		add("Chief Complaints", TextBlock("", con.ChiefComplaints))
		add("History of Present Illness", TextBlock("", con.History))
		add("Family History", TextBlock("", con.FamilyHistory))
		add("Personal History", TextBlock("", con.PersonalHistory))
		add("General Physical Examination", gpeTable(con.GPE))
		add("Ashtavidha Pariksha", parikshaTable(con.AyurvedaFields, "ashtavidha", ashtavidhaKeys))
		add("Dashavidha Pariksha", parikshaTable(con.AyurvedaFields, "dashavidha", dashavidhaKeys))
		add("Ayurveda Assessment", ayurvedaScalarsTable(con))
		add("Systemic Examination", TextBlock("", con.Examination))
		add("Clinical Notes", TextBlock("", con.ClinicalNotes))
		add("Diagnosis", diagnosisBullets(con))
		add("Investigations Advised", Bullets([]string(con.Investigations)))
		add("Procedures / Panchakarma", Bullets([]string(con.Procedures)))
		add("Treatment Plan", TextBlock("", con.TreatmentPlan))
		add("Diet — Pathya", TextBlock("", con.DietPathya))
		add("Diet — Apathya", TextBlock("", con.DietApathya))
	} else {
		add("Chief Complaints (chronological)", TextBlock("", con.ChiefComplaints))
		add("History of Present Illness", TextBlock("", con.History))
		add("Family History", TextBlock("", con.FamilyHistory))
		add("Personal History", TextBlock("", con.PersonalHistory))
		add("General Physical Examination", gpeTable(con.GPE))
		add("Ashtavidha Pariksha", parikshaTable(con.AyurvedaFields, "ashtavidha", ashtavidhaKeys))
		add("Dashavidha Pariksha", parikshaTable(con.AyurvedaFields, "dashavidha", dashavidhaKeys))
		add("Ayurveda Assessment", ayurvedaScalarsTable(con))
		add("Diagnosis", diagnosisBullets(con))
		add("Treatment Plan", TextBlock("", con.TreatmentPlan))
	}

	title, subtitle := "Consultation Note", fmt.Sprintf("%s Consultation", enc.EncounterType)
	if kind == consultationDocCaseHistory {
		title = "Case History"
		subtitle = fmt.Sprintf("%s · Ayurvedic Case Record", enc.EncounterType)
	}

	return Document{
		Title:       title,
		Subtitle:    subtitle,
		MetaFields:  meta,
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, FooterNote: "Clinical record — confidential patient information."}},
		Signatures:  []string{"Consultant / Medical Officer"},
		Paginate:    true,
		ToolbarNote: title + " · " + enc.Patient.UHID,
	}
}

// gpeTable renders the General Physical Examination block.
func gpeTable(gpe models.JSONB) string {
	rows := [][]string{
		{"Build", JSONString(gpe, "build")},
		{"Cyanosis", JSONString(gpe, "cyanosis")},
		{"Pallor", JSONString(gpe, "pallor")},
		{"Oedema", JSONString(gpe, "oedema")},
		{"Rate of Respiration", JSONString(gpe, "respiratory_rate", "rr")},
		{"Temperature", JSONString(gpe, "temperature", "temp")},
		{"Blood Pressure", JSONString(gpe, "blood_pressure", "bp")},
		{"Pulse Rate", JSONString(gpe, "pulse_rate", "pulse")},
		{"Body Weight", JSONString(gpe, "weight")},
	}
	// Keep the paper form's two-column layout: 5 rows left, 4 rows right.
	left, right := rows[:5], rows[5:]
	var b strings.Builder
	b.WriteString("<table class=\"grid\"><thead><tr><th>Examination</th><th>Finding</th><th>Examination</th><th>Finding</th></tr></thead><tbody>")
	for i := 0; i < len(left); i++ {
		fmt.Fprintf(&b, "<tr><td>%s</td><td>%s</td>", esc(left[i][0]), val(left[i][1]))
		if i < len(right) {
			fmt.Fprintf(&b, "<td>%s</td><td>%s</td>", esc(right[i][0]), val(right[i][1]))
		} else {
			b.WriteString("<td></td><td></td>")
		}
		b.WriteString("</tr>")
	}
	b.WriteString("</tbody></table>")
	return b.String()
}

type parikshaKey struct {
	Key   string
	Label string
}

var ashtavidhaKeys = []parikshaKey{
	{"nadi", "Nadi (Pulse)"},
	{"mutra", "Mutra (Urine)"},
	{"mala", "Mala (Stool)"},
	{"jihva", "Jihva (Tongue)"},
	{"shabda", "Shabda (Voice)"},
	{"sparsha", "Sparsha (Touch)"},
	{"drik", "Drik (Eyes)"},
	{"aakruti", "Aakruti (Appearance)"},
}

var dashavidhaKeys = []parikshaKey{
	{"prakriti", "Prakriti (Constitution)"},
	{"vikriti", "Vikriti (Current State)"},
	{"sara", "Sara (Vitality)"},
	{"samhanana", "Samhanana (Build)"},
	{"pramana", "Pramana (Measurement)"},
	{"satmya", "Satmya (Adaptability)"},
	{"satva", "Satva (Mental Strength)"},
	{"ahara_shakti", "Ahara Shakti (Digestive Power)"},
	{"vyayama_shakti", "Vyayama Shakti (Exercise Capacity)"},
	{"vaya", "Vaya (Age)"},
}

// parikshaTable reads a nested JSONB block (ashtavidha/dashavidha) and
// renders it as a two-column examination table.
func parikshaTable(fields models.JSONB, block string, keys []parikshaKey) string {
	nested := nestedMap(fields, block)
	if len(nested) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("<table class=\"grid\"><thead><tr><th>Examination</th><th>Record</th><th>Examination</th><th>Record</th></tr></thead><tbody>")
	half := (len(keys) + 1) / 2
	for i := 0; i < half; i++ {
		k := keys[i]
		fmt.Fprintf(&b, "<tr><td>%s</td><td>%s</td>", esc(k.Label), val(JSONString(nested, k.Key)))
		if j := i + half; j < len(keys) {
			fmt.Fprintf(&b, "<td>%s</td><td>%s</td>", esc(keys[j].Label), val(JSONString(nested, keys[j].Key)))
		} else {
			b.WriteString("<td></td><td></td>")
		}
		b.WriteString("</tr>")
	}
	b.WriteString("</tbody></table>")
	return b.String()
}

func nestedMap(fields models.JSONB, key string) map[string]interface{} {
	if fields == nil {
		return nil
	}
	raw, ok := fields[key]
	if !ok {
		return nil
	}
	m, _ := raw.(map[string]interface{})
	return m
}

// ayurvedaScalarsTable renders the typed Ayurveda assessment columns.
func ayurvedaScalarsTable(con *models.Consultation) string {
	rows := [][]string{
		{"Prakriti", con.Prakriti},
		{"Vikriti", con.Vikriti},
		{"Dosha", con.Dosha},
		{"Agni", con.Agni},
		{"Nadi", con.Nadi},
		{"Mala", con.Mala},
		{"Mutra", con.Mutra},
		{"Jihva", con.Jihva},
		{"Nidra", con.Nidra},
	}
	// Skip the block entirely when every scalar is empty.
	empty := true
	for _, r := range rows {
		if strings.TrimSpace(r[1]) != "" {
			empty = false
			break
		}
	}
	if empty {
		return ""
	}
	var b strings.Builder
	b.WriteString("<table class=\"grid\"><thead><tr><th>Assessment</th><th>Finding</th><th>Assessment</th><th>Finding</th></tr></thead><tbody>")
	half := (len(rows) + 1) / 2
	for i := 0; i < half; i++ {
		fmt.Fprintf(&b, "<tr><td>%s</td><td>%s</td>", esc(rows[i][0]), val(rows[i][1]))
		if j := i + half; j < len(rows) {
			fmt.Fprintf(&b, "<td>%s</td><td>%s</td>", esc(rows[j][0]), val(rows[j][1]))
		} else {
			b.WriteString("<td></td><td></td>")
		}
		b.WriteString("</tr>")
	}
	b.WriteString("</tbody></table>")
	return b.String()
}

func diagnosisBullets(con *models.Consultation) string {
	var items []string
	for _, d := range con.Diagnoses {
		label := d.Diagnosis
		if d.DiagnosisType != "" {
			label += " (" + strings.ToLower(d.DiagnosisType) + ")"
		}
		if d.Notes != "" {
			label += " — " + d.Notes
		}
		items = append(items, label)
	}
	if len(items) == 0 {
		return ""
	}
	return Bullets(items)
}

func bpString(v models.JSONB) string {
	if bp := JSONString(v, "bp", "blood_pressure"); bp != "" {
		return bp
	}
	sys := JSONString(v, "bp_systolic", "systolic")
	dia := JSONString(v, "bp_diastolic", "diastolic")
	if sys != "" && dia != "" {
		return sys + "/" + dia
	}
	return ""
}

func unit(v, suffix string) string {
	if strings.TrimSpace(v) == "" {
		return ""
	}
	return v + " " + suffix
}

func deref(t *time.Time) time.Time {
	if t == nil {
		return time.Time{}
	}
	return *t
}
