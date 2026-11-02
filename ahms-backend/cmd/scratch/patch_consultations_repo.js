const fs = require('fs');
const repoPath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/consultations/repository.go';
let repo = fs.readFileSync(repoPath, 'utf8');

// 1. Add imports
const oldImport = `import (
	"errors"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)`;

const newImport = `import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)`;

repo = repo.replace(oldImport, newImport);
repo = repo.replace(oldImport.replace(/\n/g, '\r\n'), newImport.replace(/\n/g, '\r\n'));

// 2. Add syncPatientMedicalVitals function
const syncFunc = `
// syncPatientMedicalVitals automatically updates the patient's master record with
// blood group, height, weight, calculated BMI, blood pressure, pulse, and sugar
// recorded during consultation by the consulting doctor.
func syncPatientMedicalVitals(tx *gorm.DB, encounterID uuid.UUID, vitals models.JSONB) error {
	if len(vitals) == 0 {
		return nil
	}
	var enc models.Encounter
	if err := tx.Select("id", "patient_id").First(&enc, "id = ?", encounterID).Error; err != nil {
		return nil // skip silently if encounter not found
	}
	if enc.PatientID == uuid.Nil {
		return nil
	}

	updates := map[string]interface{}{}

	// Height in cm
	if val, ok := vitals["height"]; ok {
		if s, ok := val.(string); ok && s != "" {
			if f, err := strconv.ParseFloat(s, 64); err == nil && f > 0 {
				updates["height_cm"] = f
			}
		} else if f, ok := val.(float64); ok && f > 0 {
			updates["height_cm"] = f
		}
	}

	// Weight in kg
	if val, ok := vitals["weight"]; ok {
		if s, ok := val.(string); ok && s != "" {
			if f, err := strconv.ParseFloat(s, 64); err == nil && f > 0 {
				updates["weight_kg"] = f
			}
		} else if f, ok := val.(float64); ok && f > 0 {
			updates["weight_kg"] = f
		}
	}

	// BMI (calculated or provided)
	if val, ok := vitals["bmi"]; ok {
		if s, ok := val.(string); ok && s != "" {
			if f, err := strconv.ParseFloat(s, 64); err == nil && f > 0 {
				updates["bmi"] = f
			}
		} else if f, ok := val.(float64); ok && f > 0 {
			updates["bmi"] = f
		}
	}
	if _, hasBMI := updates["bmi"]; !hasBMI {
		h, hOk := updates["height_cm"].(float64)
		w, wOk := updates["weight_kg"].(float64)
		if hOk && wOk && h > 0 {
			updates["bmi"] = math.Round((w/((h/100)*(h/100)))*10) / 10
		}
	}

	// Blood Group
	if val, ok := vitals["blood_group"]; ok {
		if s, ok := val.(string); ok {
			bg := strings.TrimSpace(s)
			if bg != "" {
				updates["blood_group"] = bg
			}
		}
	}

	// Blood Pressure (systolic/diastolic or combined string)
	var bpSys, bpDia string
	if sVal, ok := vitals["bp_systolic"]; ok {
		if s, ok := sVal.(string); ok {
			bpSys = strings.TrimSpace(s)
		}
	}
	if dVal, ok := vitals["bp_diastolic"]; ok {
		if s, ok := dVal.(string); ok {
			bpDia = strings.TrimSpace(s)
		}
	}
	if bpSys != "" && bpDia != "" {
		updates["blood_pressure"] = fmt.Sprintf("%s/%s", bpSys, bpDia)
	} else if bpVal, ok := vitals["blood_pressure"]; ok {
		if s, ok := bpVal.(string); ok && strings.TrimSpace(s) != "" {
			updates["blood_pressure"] = strings.TrimSpace(s)
		}
	}

	// Pulse
	if val, ok := vitals["pulse"]; ok {
		if s, ok := val.(string); ok && strings.TrimSpace(s) != "" {
			updates["pulse"] = strings.TrimSpace(s)
		}
	}

	// Sugar
	if val, ok := vitals["blood_sugar"]; ok {
		if s, ok := val.(string); ok && strings.TrimSpace(s) != "" {
			updates["sugar"] = strings.TrimSpace(s)
		}
	}

	if len(updates) > 0 {
		return tx.Model(&models.Patient{}).Where("id = ?", enc.PatientID).Updates(updates).Error
	}
	return nil
}
`;

// 3. Insert sync calls in CreateWithDiagnoses and UpdateWithDiagnoses
const oldCreate = `		for i := range diagnoses {
			diagnoses[i].ConsultationID = &c.ID
			if err := tx.Create(&diagnoses[i]).Error; err != nil {
				return err
			}
		}
		return nil`;

const newCreate = `		for i := range diagnoses {
			diagnoses[i].ConsultationID = &c.ID
			if err := tx.Create(&diagnoses[i]).Error; err != nil {
				return err
			}
		}
		if err := syncPatientMedicalVitals(tx, c.EncounterID, c.Vitals); err != nil {
			return err
		}
		return nil`;

repo = repo.replace(oldCreate, newCreate);
repo = repo.replace(oldCreate.replace(/\n/g, '\r\n'), newCreate.replace(/\n/g, '\r\n'));

const oldUpdate = `		for i := range diagnoses {
			diagnoses[i].ID = uuid.Nil
			diagnoses[i].ConsultationID = &c.ID
			if err := tx.Create(&diagnoses[i]).Error; err != nil {
				return err
			}
		}
		return nil`;

const newUpdate = `		for i := range diagnoses {
			diagnoses[i].ID = uuid.Nil
			diagnoses[i].ConsultationID = &c.ID
			if err := tx.Create(&diagnoses[i]).Error; err != nil {
				return err
			}
		}
		if err := syncPatientMedicalVitals(tx, c.EncounterID, c.Vitals); err != nil {
			return err
		}
		return nil`;

repo = repo.replace(oldUpdate, newUpdate);
repo = repo.replace(oldUpdate.replace(/\n/g, '\r\n'), newUpdate.replace(/\n/g, '\r\n'));

// Append syncFunc before end or at end of file
repo = repo + syncFunc;

fs.writeFileSync(repoPath, repo, 'utf8');
console.log('Patched consultations repository.go successfully');

