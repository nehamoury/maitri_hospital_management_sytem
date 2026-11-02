package printdocs

import (
	"fmt"
	"strings"
	"time"

	"github.com/ahms/backend/internal/models"
)

// RenderReferralLetter renders a referral as a printable letter.
func RenderReferralLetter(r *models.Referral) string {
	patient := r.Patient
	fromDept := ""
	if r.FromDepartment.ID != (models.Department{}).ID || r.FromDepartment.Name != "" {
		fromDept = r.FromDepartment.Name
	}
	toDept := r.ToDepartment.Name
	prefDoc := ""
	if r.PreferredDoctor != nil {
		prefDoc = doctorLabel(*r.PreferredDoctor)
	}
	referredBy := ""
	if r.ReferredBy.ID != (models.User{}).ID {
		referredBy = r.ReferredBy.FullName
	}

	meta := []Field{
		{Label: "Referral No.", Value: r.ReferralNo},
		{Label: "Date", Value: Date(r.CreatedAt)},
		{Label: "Patient Name", Value: patient.FullName},
		{Label: "CRN / UHID", Value: patient.UHID},
		{Label: "Age / Sex", Value: AgeSex(patient.Age, patient.Gender)},
		{Label: "Mobile", Value: patient.Mobile},
		{Label: "From Department", Value: fromDept},
		{Label: "To Department", Value: toDept},
		{Label: "Preferred Doctor", Value: prefDoc},
		{Label: "Priority", Value: r.Priority},
		{Label: "Status", Value: r.Status},
		{Label: "Referred By", Value: referredBy},
		{Label: "Diagnosis", Value: r.Diagnosis},
	}

	sections := []Section{
		{Title: "Reason for Referral", HTML: TextBlock("", r.Reason)},
		{Title: "Clinical Notes", HTML: TextBlock("", r.ClinicalNotes)},
		{Title: "Recommended Treatment", HTML: TextBlock("", r.RecommendedTreatment)},
	}
	if r.SourceEncounter.ID != (models.Encounter{}).ID {
		enc := r.SourceEncounter
		encDoctor := ""
		if enc.Doctor.ID != (models.Doctor{}).ID {
			encDoctor = doctorLabel(enc.Doctor)
		}
		sections = append(sections, Section{
			Title: "Source Encounter",
			HTML: Table(
				[]string{"Visit Date", "Department", "Doctor", "Status"},
				[][]string{{Date(enc.VisitDate), enc.Department.Name, encDoctor, enc.Status}},
				nil,
			),
		})
	}

	doc := Document{
		Title:       "Referral Letter",
		Subtitle:    "Inter-Department / Inter-Hospital Referral",
		MetaFields:  meta,
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, FooterNote: "Please carry this letter and relevant reports to the receiving department."}},
		Signatures:  []string{"Referred By (Doctor)", "Receiving Department"},
		Paginate:    true,
		AutoPrint:   false,
		ToolbarNote: "Referral letter · " + r.ReferralNo,
	}
	return Render(doc)
}

// RenderTreatmentPlan renders a treatment plan with its session schedule.
func RenderTreatmentPlan(p *models.TreatmentPlan) string {
	patient := p.Patient
	doctor := doctorLabel(p.Doctor)
	therapist := ""
	if p.AssignedTherapistUser != nil {
		therapist = p.AssignedTherapistUser.FullName
	}
	endDate := ""
	if p.EndDate != nil {
		endDate = Date(*p.EndDate)
	}
	meta := []Field{
		{Label: "Plan No.", Value: p.PlanNo},
		{Label: "Patient Name", Value: patient.FullName},
		{Label: "CRN / UHID", Value: patient.UHID},
		{Label: "Age / Sex", Value: AgeSex(patient.Age, patient.Gender)},
		{Label: "Procedure", Value: p.ProcedureType.Name},
		{Label: "Planned Sessions", Value: fmt.Sprintf("%d", p.PlannedSessions)},
		{Label: "Frequency", Value: p.Frequency},
		{Label: "Start Date", Value: Date(p.StartDate)},
		{Label: "End Date", Value: endDate},
		{Label: "Prescribing Doctor", Value: doctor},
		{Label: "Assigned Therapist", Value: therapist},
		{Label: "Status", Value: p.Status},
		{Label: "Indication", Value: p.Indication},
	}

	var rows [][]string
	for _, s := range p.Sessions {
		sessTherapist := ""
		if s.TherapistUser != nil {
			sessTherapist = s.TherapistUser.FullName
		}
		rows = append(rows, []string{
			fmt.Sprintf("%d", s.SessionNumber),
			Date(s.SessionDate),
			sessTherapist,
			s.Status,
			fmt.Sprintf("%d min", s.Duration),
			s.Observations,
			s.Notes,
		})
	}
	sections := []Section{}
	if strings.TrimSpace(p.Notes) != "" {
		sections = append(sections, Section{Title: "Notes", HTML: TextBlock("", p.Notes)})
	}
	sections = append(sections, Section{
		Title: "Session Schedule",
		HTML:  Table([]string{"#", "Date", "Therapist", "Status", "Duration", "Observations", "Notes"}, rows, nil),
	})

	doc := Document{
		Title:       "Treatment Plan",
		Subtitle:    "Panchakarma / Therapy Schedule",
		MetaFields:  meta,
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, FooterNote: "Follow the prescribed schedule and report any discomfort to the therapist."}},
		Signatures:  []string{"Prescribing Doctor", "Therapist", "Patient / Attendant"},
		Paginate:    true,
		AutoPrint:   false,
		ToolbarNote: "Treatment plan · " + p.PlanNo,
	}
	return Render(doc)
}

// RenderBillReceipt renders a bill as a printable payment receipt.
func RenderBillReceipt(b *models.Bill) string {
	patient := b.Patient
	billedBy := ""
	if b.BilledBy.ID != (models.User{}).ID {
		billedBy = b.BilledBy.FullName
	}
	var rows [][]string
	for _, it := range b.Items {
		rows = append(rows, []string{
			it.Description,
			fmt.Sprintf("%d", it.Quantity),
			fmt.Sprintf("%.2f", it.Rate),
			fmt.Sprintf("%.2f", it.Amount),
		})
	}
	var payRows [][]string
	for _, pm := range b.Payments {
		payRows = append(payRows, []string{
			pm.Method,
			fmt.Sprintf("%.2f", pm.Amount),
			Date(pm.CreatedAt),
			pm.ReferenceNumber,
		})
	}
	sections := []Section{
		{Title: "Bill Items", HTML: Table([]string{"Description", "Qty", "Rate", "Amount"}, rows, []string{"", "8%", "12%", "12%"})},
	}
	if len(payRows) > 0 {
		sections = append(sections, Section{
			Title: "Payments Received",
			HTML:  Table([]string{"Method", "Amount", "Date", "Reference"}, payRows, nil),
		})
	}
	totalsHTML := fmt.Sprintf(`<table class="kv">
<tr><td class="lbl">Total</td><td class="val">%.2f</td><td class="lbl">Discount</td><td class="val">%.2f</td></tr>
<tr><td class="lbl">Net Amount</td><td class="val">%.2f</td><td class="lbl">Paid</td><td class="val">%.2f</td></tr>
<tr><td class="lbl">Balance Due</td><td class="val">%.2f</td><td class="lbl">Status</td><td class="val">%s</td></tr>
</table>`, b.TotalAmount, b.Discount, b.NetAmount, b.PaidAmount, b.DueAmount, b.PaymentStatus)
	sections = append(sections, Section{Title: "Totals", HTML: totalsHTML})

	meta := []Field{
		{Label: "Bill No.", Value: b.BillNo},
		{Label: "Date", Value: Date(b.CreatedAt)},
		{Label: "Patient Name", Value: patient.FullName},
		{Label: "CRN / UHID", Value: patient.UHID},
		{Label: "Status", Value: b.PaymentStatus},
		{Label: "Billed By", Value: billedBy},
	}
	doc := Document{
		Title:       "Payment Receipt",
		Subtitle:    "Bill / Invoice",
		MetaFields:  meta,
		MetaPerRow:  2,
		Pages:       []Page{{Sections: sections, FooterNote: "Thank you for choosing Maitri Ayurveda."}},
		Signatures:  []string{"Cashier / Billing Desk", "Patient / Attendant"},
		Paginate:    true,
		AutoPrint:   false,
		ToolbarNote: "Payment receipt · " + b.BillNo,
	}
	return Render(doc)
}

var _ = time.Now
var _ = strings.TrimSpace
