package printdocs

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/ahms/backend/internal/diet"
	"github.com/ahms/backend/internal/models"
	"github.com/gin-gonic/gin"
)

// loadAdmission resolves an admission through the IPD service, which applies
// the doctor data scope.
func (h *Handler) loadAdmission(c *gin.Context) (*models.Admission, bool) {
	adm, err := h.admissions.GetAdmission(c.Param("id"), scopeFrom(c))
	if err != nil {
		notFound(c, "admission not found")
		return nil, false
	}
	return adm, true
}

// bedLabel returns "G6 — General Medicine Ward" for the current bed, falling
// back to the most recent bed-history row after a discharge.
func bedLabel(adm *models.Admission) string {
	if adm.Bed != nil {
		if adm.Bed.Ward.Name != "" {
			return fmt.Sprintf("%s — %s", adm.Bed.BedNo, adm.Bed.Ward.Name)
		}
		return adm.Bed.BedNo
	}
	for _, h := range adm.BedHistory {
		if h.ToDate == nil || adm.Status == models.AdmissionDischarged {
			return fmt.Sprintf("%s — %s", h.Bed.BedNo, h.Bed.Ward.Name)
		}
	}
	return ""
}

// ---------------------------------------------------------------------------
// Indoor Case File
// ---------------------------------------------------------------------------

// IndoorCaseFile prints the IPD admission sheet (the hospital's Indoor Case
// File). GET /admissions/{id}/case-file
func (h *Handler) IndoorCaseFile(c *gin.Context) {
	adm, ok := h.loadAdmission(c)
	if !ok {
		return
	}

	dod := ""
	if adm.DischargedAt != nil {
		dod = Date(*adm.DischargedAt)
	}
	doa := Date(adm.AdmissionDate)
	if adm.AdmissionTime != "" {
		doa += " " + adm.AdmissionTime
	}

	meta := []Field{
		{Label: "CRN / UHID", Value: adm.Patient.UHID},
		{Label: "IPD No.", Value: adm.AdmissionNo},
		{Label: "Patient Name", Value: adm.Patient.FullName},
		{Label: "Age / Sex", Value: AgeSex(adm.Patient.Age, adm.Patient.Gender)},
		{Label: "Department", Value: adm.Department.Name},
		{Label: "Ward / Bed", Value: bedLabel(adm)},
		{Label: "Date of Admission", Value: doa},
		{Label: "Date of Discharge", Value: dod},
		{Label: "Consultant / M.O.", Value: doctorLabel(adm.Doctor)},
		{Label: "Admission Type", Value: adm.AdmissionType},
		{Label: "Mobile", Value: adm.Patient.Mobile},
		{Label: "Status", Value: adm.Status},
		{Label: "Address", Value: address(adm.Patient)},
	}

	sections := []Section{
		{Title: "Diagnosis (at admission)", HTML: TextBlock("", adm.Diagnosis)},
		{Title: "Reason for Admission", HTML: TextBlock("", adm.Reason)},
		{Title: "Known Allergies", HTML: TextBlock("", adm.Patient.Allergies)},
		{Title: "Chronic Conditions", HTML: TextBlock("", adm.Patient.ChronicDiseases)},
		{Title: "Current Medication", HTML: TextBlock("", adm.Patient.CurrentMedication)},
	}

	if len(adm.BedHistory) > 0 {
		var rows [][]string
		for _, bh := range adm.BedHistory {
			to := "Current"
			if bh.ToDate != nil {
				to = DateTime(*bh.ToDate)
			}
			rows = append(rows, []string{
				fmt.Sprintf("%s — %s", bh.Bed.BedNo, bh.Bed.Ward.Name),
				DateTime(bh.FromDate),
				to,
				bh.Reason,
				bh.ChangedBy.FullName,
			})
		}
		sections = append(sections, Section{
			Title: "Bed History",
			HTML:  Table([]string{"Ward / Bed", "From", "To", "Reason", "Recorded By"}, rows, nil),
		})
	}

	doc := Document{
		Title:       "Indoor Case File",
		Subtitle:    "In-Patient Department Record",
		MetaFields:  meta,
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, FooterNote: "Clinical record — confidential patient information."}},
		Signatures:  []string{"Consultant / Medical Officer", "Nursing In-charge"},
		Paginate:    true,
		AutoPrint:   autoPrint(c),
		ToolbarNote: "Indoor case file · " + adm.AdmissionNo,
	}
	htmlOut(c, Render(doc))
	h.auditPrint(c, "admission.print", "admission", adm.ID.String())
}

// ---------------------------------------------------------------------------
// Vital Chart
// ---------------------------------------------------------------------------

// vitalNotes returns the observation notes of an admission in clinical order.
func vitalNotes(adm *models.Admission, from, to string) []models.ProgressNote {
	var out []models.ProgressNote
	for _, n := range adm.ProgressNotes {
		if n.NoteType != models.NoteTypeVital && len(n.Vitals) == 0 {
			continue
		}
		if !inRange(noteTime(n), from, to) {
			continue
		}
		out = append(out, n)
	}
	sort.SliceStable(out, func(i, j int) bool { return noteTime(out[i]).Before(noteTime(out[j])) })
	return out
}

// noteTime is the clinical time of an observation: the recorded time when the
// staff back-dated it, otherwise the insert time.
func noteTime(n models.ProgressNote) time.Time {
	if n.RecordedAt != nil {
		return *n.RecordedAt
	}
	return n.CreatedAt
}

// VitalChart prints the date-wise vital chart (Date | Time | Pulse | Temp |
// BP | Urine | Stool | Signature) in A4 pages of 20 rows.
// GET /admissions/{id}/vital-chart?from=YYYY-MM-DD&to=YYYY-MM-DD
func (h *Handler) VitalChart(c *gin.Context) {
	adm, ok := h.loadAdmission(c)
	if !ok {
		return
	}
	from, to := c.Query("from"), c.Query("to")
	notes := vitalNotes(adm, from, to)

	var rows [][]string
	for _, n := range notes {
		t := noteTime(n)
		rows = append(rows, []string{
			Date(t),
			t.Format("15:04"),
			unit(JSONString(n.Vitals, "pulse"), ""),
			unit(JSONString(n.Vitals, "temp", "temperature"), ""),
			bpString(n.Vitals),
			JSONString(n.Vitals, "urine"),
			JSONString(n.Vitals, "stool"),
			n.RecordedBy.FullName,
		})
	}

	chunks := Chunk(rows, 20)
	pages := make([]Page, 0, len(chunks))
	headers := []string{"Date", "Time", "Pulse", "Temp.", "B.P.", "Urine", "Stool", "Signature"}
	widths := []string{"13%", "8%", "10%", "10%", "13%", "13%", "13%", "20%"}
	for i, chunk := range chunks {
		pages = append(pages, Page{
			Sections: []Section{{
				Title: fmt.Sprintf("%s — %s", adm.Patient.FullName, adm.AdmissionNo),
				HTML:  Table(headers, chunk, widths),
			}},
			PageNo:     i + 1,
			TotalPages: len(chunks),
			FooterNote: rangeNote(from, to, len(rows)),
		})
	}

	doc := Document{
		Title:       "Vital Chart",
		Subtitle:    "Indoor Patient Daily Monitoring",
		MetaFields:  admissionHeader(adm),
		MetaPerRow:  2,
		Pages:       pages,
		Signatures:  []string{"Staff Nurse", "Consultant / Medical Officer"},
		AutoPrint:   autoPrint(c),
		ToolbarNote: "Vital chart · " + adm.AdmissionNo,
	}
	htmlOut(c, Render(doc))
	h.auditPrint(c, "vitalchart.print", "admission", adm.ID.String())
}

func rangeNote(from, to string, count int) string {
	label := fmt.Sprintf("%d observation(s)", count)
	if from != "" || to != "" {
		label += " · " + strings.TrimSpace(from)
		if to != "" {
			label += " to " + to
		}
	}
	return label + " · values recorded by nursing staff"
}

// admissionHeader is the compact patient block used on IPD documents.
func admissionHeader(adm *models.Admission) []Field {
	return []Field{
		{Label: "CRN / UHID", Value: adm.Patient.UHID},
		{Label: "IPD No.", Value: adm.AdmissionNo},
		{Label: "Patient", Value: adm.Patient.FullName},
		{Label: "Age / Sex", Value: AgeSex(adm.Patient.Age, adm.Patient.Gender)},
		{Label: "Ward / Bed", Value: bedLabel(adm)},
		{Label: "Consultant", Value: doctorLabel(adm.Doctor)},
		{Label: "Date of Admission", Value: Date(adm.AdmissionDate)},
		{Label: "Department", Value: adm.Department.Name},
	}
}

// ---------------------------------------------------------------------------
// Indoor Progress Slip
// ---------------------------------------------------------------------------

// IndoorProgress prints the daily progress slip (Date | Progress | Treatment
// | Advice | Signature). GET /admissions/{id}/progress-slip
func (h *Handler) IndoorProgress(c *gin.Context) {
	adm, ok := h.loadAdmission(c)
	if !ok {
		return
	}
	from, to := c.Query("from"), c.Query("to")

	var out []models.ProgressNote
	for _, n := range adm.ProgressNotes {
		if n.NoteType == models.NoteTypeVital {
			continue
		}
		if !inRange(noteTime(n), from, to) {
			continue
		}
		out = append(out, n)
	}
	sort.SliceStable(out, func(i, j int) bool { return noteTime(out[i]).Before(noteTime(out[j])) })

	var rows [][]string
	for _, n := range out {
		t := noteTime(n)
		progress := n.Notes
		if progress == "" {
			progress = titleCaseWords(strings.ReplaceAll(n.NoteType, "_", " "))
		}
		rows = append(rows, []string{
			Date(t),
			progress,
			n.Treatment,
			n.Advice,
			n.RecordedBy.FullName,
		})
	}

	chunks := Chunk(rows, 14)
	pages := make([]Page, 0, len(chunks))
	headers := []string{"Date", "Progress", "Treatment", "Advice", "Signature"}
	widths := []string{"11%", "35%", "24%", "22%", "8%"}
	for i, chunk := range chunks {
		pages = append(pages, Page{
			Sections: []Section{{
				Title: fmt.Sprintf("%s — %s", adm.Patient.FullName, adm.AdmissionNo),
				HTML:  Table(headers, chunk, widths),
			}},
			PageNo:     i + 1,
			TotalPages: len(chunks),
			FooterNote: fmt.Sprintf("%d entry(s) · daily progress, treatment and advice", len(rows)),
		})
	}

	doc := Document{
		Title:       "Indoor Progress Slip",
		Subtitle:    "Daily Progress, Treatment & Advice",
		MetaFields:  admissionHeader(adm),
		MetaPerRow:  2,
		Pages:       pages,
		Signatures:  []string{"Consultant / Medical Officer"},
		AutoPrint:   autoPrint(c),
		ToolbarNote: "Indoor progress · " + adm.AdmissionNo,
	}
	htmlOut(c, Render(doc))
	h.auditPrint(c, "progress.print", "admission", adm.ID.String())
}

// ---------------------------------------------------------------------------
// Case History from an admission
// ---------------------------------------------------------------------------

// AdmissionCaseHistory prints the case history recorded for the admission's
// IPD encounter. When no consultation exists yet the form is printed blank
// for bedside use, clearly labelled as not filled.
// GET /admissions/{id}/case-history
func (h *Handler) AdmissionCaseHistory(c *gin.Context) {
	adm, ok := h.loadAdmission(c)
	if !ok {
		return
	}

	encounters, err := h.encounters.GetByAdmissionID(adm.ID, scopeFrom(c))
	if err != nil {
		serverError(c)
		return
	}
	var enc *models.Encounter
	var con *models.Consultation
	for i := range encounters {
		e := &encounters[i]
		if len(e.Consultations) == 0 {
			continue
		}
		for j := range e.Consultations {
			con = &e.Consultations[j]
		}
		enc = e
	}

	if con == nil || enc == nil {
		doc := Document{
			Title:      "Case History",
			Subtitle:   "IPD · Ayurvedic Case Record",
			MetaFields: admissionHeader(adm),
			MetaPerRow: 2,
			Pages: []Page{{
				Sections: []Section{
					{Title: "Note", HTML: TextBlock("", "No consultation has been recorded for this admission yet. This form is intentionally blank for bedside documentation.")},
					{Title: "General Physical Examination", HTML: gpeTable(nil)},
					{Title: "Ashtavidha Pariksha", HTML: parikshaTableBlank(ashtavidhaKeys)},
				},
				FooterNote: "Blank form — no clinical record saved.",
			}},
			Signatures:  []string{"Consultant / Medical Officer"},
			Paginate:    true,
			AutoPrint:   autoPrint(c),
			ToolbarNote: "Case history (blank) · " + adm.AdmissionNo,
		}
		htmlOut(c, Render(doc))
		h.auditPrint(c, "casehistory.print", "admission", adm.ID.String())
		return
	}

	doc := buildConsultationDoc(con, enc, consultationDocCaseHistory)
	doc.Subtitle = "IPD · " + adm.AdmissionNo + " · " + fmt.Sprintf("%s Consultation", enc.EncounterType)
	htmlOut(c, Render(doc))
	h.auditPrint(c, "casehistory.print", "admission", adm.ID.String())
}

// parikshaTableBlank renders an empty examination table for manual use.
func parikshaTableBlank(keys []parikshaKey) string {
	var b strings.Builder
	b.WriteString("<table class=\"grid\"><thead><tr><th>Examination</th><th>Record</th><th>Examination</th><th>Record</th></tr></thead><tbody>")
	half := (len(keys) + 1) / 2
	for i := 0; i < half; i++ {
		fmt.Fprintf(&b, "<tr><td>%s</td><td></td>", esc(keys[i].Label))
		if j := i + half; j < len(keys) {
			fmt.Fprintf(&b, "<td>%s</td><td></td>", esc(keys[j].Label))
		} else {
			b.WriteString("<td></td><td></td>")
		}
		b.WriteString("</tr>")
	}
	b.WriteString("</tbody></table>")
	return b.String()
}

// ---------------------------------------------------------------------------
// Diet Chart
// ---------------------------------------------------------------------------

// DietChart prints the active (or most recent) prescribed diet plan with its
// saved day-wise menu. GET /admissions/{id}/diet-chart
func (h *Handler) DietChart(c *gin.Context) {
	adm, ok := h.loadAdmission(c)
	if !ok {
		return
	}
	if h.diet == nil {
		notFound(c, "diet chart printing is not available")
		return
	}

	plans, err := h.diet.ListDietPlans(adm.ID, scopeFrom(c))
	if err != nil {
		notFound(c, "diet plans could not be loaded")
		return
	}

	var plan *diet.DietPlanResponse
	for i := range plans {
		if plans[i].IsActive {
			plan = &plans[i]
			break
		}
	}
	if plan == nil && len(plans) > 0 {
		plan = &plans[0]
	}

	sections := []Section{}
	if plan == nil {
		sections = append(sections, Section{
			Title: "Prescribed Diet",
			HTML:  TextBlock("", "No diet plan has been prescribed for this admission."),
		})
	} else {
		status := "Past"
		if plan.IsActive {
			status = "Active"
		}
		sections = append(sections, Section{
			Title: "Prescribed Diet",
			HTML: TextBlock("", fmt.Sprintf(
				"%s · %s to %s · %s%s",
				plan.DietType,
				Date(plan.StartDate),
				Date(plan.EndDate),
				status,
				cancellationSuffix(plan.CancellationReason),
			)),
		})
		if plan.Pathya != "" {
			sections = append(sections, Section{Title: "Pathya (Recommended)", HTML: TextBlock("", plan.Pathya)})
		}
		if plan.Apathya != "" {
			sections = append(sections, Section{Title: "Apathya (Avoid)", HTML: TextBlock("", plan.Apathya)})
		}
		if plan.SpecialInstructions != "" {
			sections = append(sections, Section{Title: "Special Instructions", HTML: TextBlock("", plan.SpecialInstructions)})
		}

		menu, err := h.diet.GetDietPlanMenu(plan.ID, scopeFrom(c))
		if err != nil {
			notFound(c, "the day-wise menu could not be loaded")
			return
		}
		if menu != nil && len(menu.Days) > 0 {
			rows := make([][]string, 0, len(menu.Days))
			for _, day := range menu.Days {
				row := []string{fmt.Sprintf("Day %d\n%s", day.DayNo, printMenuDate(day.Date))}
				for _, mealType := range []string{models.MealTypeBreakfast, models.MealTypeLunch, models.MealTypeDinner, models.MealTypeSnacks} {
					row = append(row, mealCell(day, mealType))
				}
				rows = append(rows, row)
			}
			sections = append(sections, Section{
				Title: "Day-wise Menu",
				HTML:  Table([]string{"Day", "Breakfast", "Lunch", "Dinner", "Snacks"}, rows, []string{"18%", "22%", "24%", "22%", "14%"}),
			})
		} else {
			sections = append(sections, Section{
				Title: "Day-wise Menu",
				HTML:  TextBlock("", "No day-wise menu has been configured for this plan."),
			})
		}
	}

	doc := Document{
		Title:       "Diet Chart",
		Subtitle:    "In-Patient Day-wise Diet Plan",
		MetaFields:  admissionHeader(adm),
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, FooterNote: "Diet chart — confidential patient information."}},
		Signatures:  []string{"Consultant / Medical Officer", "Dietician / Kitchen In-charge"},
		Paginate:    true,
		AutoPrint:   autoPrint(c),
		ToolbarNote: "Diet chart · " + adm.AdmissionNo,
	}
	htmlOut(c, Render(doc))
	if plan != nil {
		h.auditPrint(c, "diet.print", "diet_plan", plan.ID.String())
	}
}

func cancellationSuffix(reason string) string {
	if strings.TrimSpace(reason) == "" {
		return ""
	}
	return " · Cancelled: " + reason
}

func printMenuDate(iso string) string {
	t, err := time.Parse("2006-01-02", iso)
	if err != nil {
		return iso
	}
	return t.Format("02 Jan 2006")
}

func mealCell(day diet.DietPlanMenuDayResponse, mealType string) string {
	for _, meal := range day.Meals {
		if meal.MealType != mealType {
			continue
		}
		parts := make([]string, 0, len(meal.Groups))
		for _, group := range meal.Groups {
			items := make([]string, 0, len(group.Items))
			for _, item := range group.Items {
				if strings.TrimSpace(item.Text) != "" {
					items = append(items, item.Text)
				}
			}
			if len(items) == 0 {
				continue
			}
			label := strings.TrimSpace(group.GroupCode)
			if label == "" {
				parts = append(parts, strings.Join(items, ", "))
			} else {
				parts = append(parts, label+": "+strings.Join(items, ", "))
			}
		}
		if len(parts) == 0 {
			return "—"
		}
		return strings.Join(parts, " · ")
	}
	return "—"
}

// ---------------------------------------------------------------------------
// Discharge Slip
// ---------------------------------------------------------------------------

// DischargeSlip prints the final discharge summary in the hospital's discharge
// slip layout. GET /admissions/{id}/discharge-slip
func (h *Handler) DischargeSlip(c *gin.Context) {
	adm, ok := h.loadAdmission(c)
	if !ok {
		return
	}
	d := adm.Discharge
	if d == nil {
		notFound(c, "this admission has no discharge summary")
		return
	}

	dischargeDate := ""
	if adm.DischargedAt != nil {
		dischargeDate = Date(*adm.DischargedAt)
	}
	if d.DischargeTime != "" {
		dischargeDate += " " + d.DischargeTime
	}

	meta := []Field{
		{Label: "CRN / UHID", Value: adm.Patient.UHID},
		{Label: "Indoor No.", Value: adm.AdmissionNo},
		{Label: "Patient Name", Value: adm.Patient.FullName},
		{Label: "Age / Sex", Value: AgeSex(adm.Patient.Age, adm.Patient.Gender)},
		{Label: "Ward / Bed", Value: bedLabel(adm)},
		{Label: "Date of Admission", Value: Date(adm.AdmissionDate)},
		{Label: "Physician / Surgeon", Value: doctorLabel(adm.Doctor)},
		{Label: "Department", Value: adm.Department.Name},
		{Label: "Date of Discharge", Value: dischargeDate},
		{Label: "Result", Value: dischargeResultLabel(d.DischargeType)},
		{Label: "Follow-up Date", Value: Date(deref(d.FollowUpDate))},
		{Label: "Discharged By", Value: adm.DischargedBy.FullName},
	}

	sections := []Section{
		{Title: "Final Diagnosis", HTML: TextBlock("", d.FinalDiagnosis)},
		{Title: "Discharge Summary", HTML: TextBlock("", d.Summary)},
		{Title: "Treatment Given", HTML: TextBlock("", d.TreatmentGiven)},
		{Title: "Procedures / Panchakarma Done", HTML: TextBlock("", d.ProceduresDone)},
		{Title: "Discharge Medicines", HTML: TextBlock("", d.MedicinesAtDischarge)},
		{Title: "Advice", HTML: TextBlock("", d.FollowUpInstructions)},
		{Title: "Discharge Notes", HTML: TextBlock("", d.DischargeNotes)},
	}

	doc := Document{
		Title:       "Discharge Slip",
		Subtitle:    "Final Discharge Summary",
		MetaFields:  meta,
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, FooterNote: "Please bring this slip and your prescriptions to the follow-up visit."}},
		Signatures:  []string{"Patient / Attendant", "Consultant / Medical Officer"},
		Paginate:    true,
		AutoPrint:   autoPrint(c),
		ToolbarNote: "Discharge slip · " + adm.AdmissionNo,
	}
	htmlOut(c, Render(doc))
	h.auditPrint(c, "discharge.print", "admission", adm.ID.String())
}

// ---------------------------------------------------------------------------
// Admission Confirmation Slip
// ---------------------------------------------------------------------------
// AdmissionSlip prints a short admission confirmation for the patient/attendant.
// GET /admissions/{id}/admission-slip
func (h *Handler) AdmissionSlip(c *gin.Context) {
	adm, ok := h.loadAdmission(c)
	if !ok {
		return
	}
	doa := Date(adm.AdmissionDate)
	if adm.AdmissionTime != "" {
		doa += " " + adm.AdmissionTime
	}
	meta := []Field{
		{Label: "CRN / UHID", Value: adm.Patient.UHID},
		{Label: "Indoor No.", Value: adm.AdmissionNo},
		{Label: "Patient Name", Value: adm.Patient.FullName},
		{Label: "Age / Sex", Value: AgeSex(adm.Patient.Age, adm.Patient.Gender)},
		{Label: "Department", Value: adm.Department.Name},
		{Label: "Ward / Bed", Value: bedLabel(adm)},
		{Label: "Date of Admission", Value: doa},
		{Label: "Consultant / M.O.", Value: doctorLabel(adm.Doctor)},
		{Label: "Admission Type", Value: adm.AdmissionType},
		{Label: "Mobile", Value: adm.Patient.Mobile},
		{Label: "Status", Value: adm.Status},
		{Label: "Address", Value: address(adm.Patient)},
	}
	sections := []Section{
		{Title: "Diagnosis (at admission)", HTML: TextBlock("", adm.Diagnosis)},
		{Title: "Reason for Admission", HTML: TextBlock("", adm.Reason)},
		{Title: "Known Allergies", HTML: TextBlock("", adm.Patient.Allergies)},
	}
	doc := Document{
		Title:       "Admission Confirmation Slip",
		Subtitle:    "In-Patient Department",
		MetaFields:  meta,
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, FooterNote: "Please keep this slip for all IPD visits and follow-ups."}},
		Signatures:  []string{"Patient / Attendant", "Admission Desk / Medical Officer"},
		Paginate:    true,
		AutoPrint:   autoPrint(c),
		ToolbarNote: "Admission slip · " + adm.AdmissionNo,
	}
	htmlOut(c, Render(doc))
	h.auditPrint(c, "admission.print", "admission", adm.ID.String())
}

// dischargeResultLabel maps the stored outcome to the paper form's wording.
func dischargeResultLabel(t string) string {
	switch t {
	case models.DischargeTypeCured:
		return "Cured"
	case models.DischargeTypeImproved:
		return "Improved"
	case models.DischargeTypeReferred:
		return "Referred"
	case models.DischargeTypeDischarged:
		return "Discharged"
	case models.DischargeTypeLAMA:
		return "LAMA (Left Against Medical Advice)"
	case models.DischargeTypeAbscond:
		return "Absconded"
	case models.DischargeTypeExpired:
		return "Expired"
	}
	return t
}

// titleCaseWords upper-cases the first letter of each word.
func titleCaseWords(s string) string {
	words := strings.Fields(strings.ToLower(s))
	for i, w := range words {
		words[i] = strings.ToUpper(w[:1]) + w[1:]
	}
	return strings.Join(words, " ")
}
