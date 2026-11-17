package ipdmed

import (
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

func fmtTime(t time.Time) string {
	return t.Format(time.RFC3339)
}

func fmtDatePtr(t *time.Time) string {
	if t == nil {
		return ""
	}
	return t.Format("2006-01-02")
}

func orEmpty(names ...string) string {
	for _, n := range names {
		if n != "" {
			return n
		}
	}
	return ""
}

func toOrderResponse(o *models.IPDMedicationOrder) MedicationOrderResponse {
	resp := MedicationOrderResponse{
		ID:                o.ID.String(),
		AdmissionID:       o.AdmissionID.String(),
		PatientID:         o.PatientID.String(),
		DoctorID:          o.DoctorID.String(),
		MedicineName:      o.MedicineNameSnapshot,
		Formulation:       o.Formulation,
		Dosage:            o.Dosage,
		Route:             o.Route,
		Frequency:         o.Frequency,
		Duration:          o.Duration,
		StartDate:         fmtDatePtr(o.StartDate),
		EndDate:           fmtDatePtr(o.EndDate),
		ScheduledTimes:    []string(o.ScheduledTimes),
		Quantity:          o.Quantity,
		IssuedQty:         o.IssuedQty,
		DoseQuantity:      o.DoseQuantity,
		DoseUnit:          o.DoseUnit,
		AdministeredQty:   o.AdministeredQty,
		RemainingQty:      o.Quantity - o.IssuedQty,
		Instructions:      o.Instructions,
		Anupana:           o.Anupana,
		IsPRN:             o.IsPRN,
		PRNIndication:     o.PRNIndication,
		MaxDailyDose:      o.MaxDailyDose,
		Status:            o.Status,
		Version:           o.Version,
		DiscontinueReason: o.DiscontinueReason,
		CancelReason:      o.CancelReason,
		CreatedAt:         fmtTime(o.CreatedAt),
	}
	if resp.ScheduledTimes == nil {
		resp.ScheduledTimes = []string{}
	}
	if o.Patient.ID != uuid.Nil {
		resp.PatientName = o.Patient.FullName
		resp.UHID = o.Patient.UHID
	}
	if o.Doctor.User.ID != uuid.Nil {
		resp.DoctorName = o.Doctor.User.FullName
	}
	if o.MedicineID != nil {
		resp.MedicineID = o.MedicineID.String()
	}
	if o.VerifiedBy != nil {
		resp.VerifiedBy = o.VerifiedBy.FullName
		resp.VerifiedAt = fmtTime(*o.VerifiedAt)
	}
	if o.DiscontinuedBy != nil {
		resp.DiscontinuedBy = o.DiscontinuedBy.FullName
	}
	if o.DiscontinuedAt != nil {
		resp.DiscontinuedAt = fmtTime(*o.DiscontinuedAt)
	}
	if o.SourceDocumentID != nil {
		resp.SourceDocumentID = o.SourceDocumentID.String()
	}
	if o.CreatedBy.ID != uuid.Nil {
		resp.CreatedBy = o.CreatedBy.FullName
	}
	return resp
}

func toVersionResponse(v *models.IPDMedicationOrderVersion) OrderVersionResponse {
	resp := OrderVersionResponse{
		ID:           v.ID.String(),
		Version:      v.Version,
		ChangeReason: v.ChangeReason,
		CreatedAt:    fmtTime(v.CreatedAt),
	}
	if v.ChangedBy.ID != uuid.Nil {
		resp.ChangedBy = v.ChangedBy.FullName
	}
	return resp
}

func toMARResponse(a *models.IPDMedicationAdministration) MARAdministrationResponse {
	resp := MARAdministrationResponse{
		ID:               a.ID.String(),
		OrderID:          a.OrderID.String(),
		ScheduledDate:    a.ScheduledDate.Format("2006-01-02"),
		ScheduledSlot:    a.ScheduledSlot,
		Status:           a.Status,
		AdministeredDose: a.AdministeredDose,
		ConsumedQty:      a.ConsumedQty,
		Route:            a.Route,
		Reason:           a.Reason,
		Remarks:          a.Remarks,
		NotifiedDoctor:   a.NotifiedDoctor,
	}
	if a.AdministeredAt != nil {
		resp.AdministeredAt = fmtTime(*a.AdministeredAt)
	}
	if a.Nurse.ID != uuid.Nil {
		resp.NurseName = a.Nurse.FullName
	}
	return resp
}

func toDocumentResponse(d *models.IPDPrescriptionDocument) PrescriptionDocumentResponse {
	resp := PrescriptionDocumentResponse{
		ID:                    d.ID.String(),
		PatientID:             d.PatientID.String(),
		AdmissionID:           d.AdmissionID.String(),
		DocType:               d.DocType,
		Notes:                 d.Notes,
		FileName:              d.FileName,
		FileType:              d.FileType,
		FileSize:              d.FileSize,
		UploadedAt:            fmtTime(d.CreatedAt),
		VerificationStatus:    d.VerificationStatus,
		ClarificationRequired: d.ClarificationRequired,
		ClarificationNotes:    d.ClarificationNotes,
	}
	if d.UploadedBy.ID != uuid.Nil {
		resp.UploadedBy = d.UploadedBy.FullName
	}
	if d.TranscribedBy != nil {
		resp.TranscribedBy = d.TranscribedBy.FullName
	}
	if d.TranscribedAt != nil {
		resp.TranscribedAt = fmtTime(*d.TranscribedAt)
	}
	resp.TranscriptionNotes = d.TranscriptionNotes
	if d.VerifiedBy != nil {
		resp.VerifiedBy = d.VerifiedBy.FullName
	}
	if d.VerifiedAt != nil {
		resp.VerifiedAt = fmtTime(*d.VerifiedAt)
	}
	return resp
}

func orEmptyName(u *models.User) string {
	if u == nil {
		return ""
	}
	return u.FullName
}
