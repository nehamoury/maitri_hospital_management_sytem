package records

import (
	"fmt"
	"net/http"
	"strconv"

	"github.com/ahms/backend/internal/utils"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// Handler exposes vital records HTTP endpoints.
type Handler struct {
	service Service
}

// NewHandler creates a new records handler.
func NewHandler(service Service) *Handler {
	return &Handler{service: service}
}

func getUserID(c *gin.Context) uuid.UUID {
	if raw, exists := c.Get("user_id"); exists {
		if id, ok := raw.(uuid.UUID); ok {
			return id
		}
		if s, ok := raw.(string); ok {
			if id, err := uuid.Parse(s); err == nil {
				return id
			}
		}
		if id, err := uuid.Parse(fmt.Sprint(raw)); err == nil {
			return id
		}
	}
	return uuid.Nil
}

// ---------------------------------------------------------------------------
// Birth Records Endpoints
// ---------------------------------------------------------------------------

// ListBirths returns a paginated list of birth records.
func (h *Handler) ListBirths(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))

	filter := BirthFilter{
		Search:       c.Query("search"),
		Gender:       c.Query("gender"),
		DeliveryType: c.Query("delivery_type"),
		FromDate:     c.Query("from_date"),
		ToDate:       c.Query("to_date"),
		DoctorID:     c.Query("doctor_id"),
	}

	records, total, err := h.service.ListBirths(filter, page, limit)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch birth records: "+err.Error())
		return
	}

	utils.Success(c, http.StatusOK, "birth records fetched", gin.H{
		"records": records,
		"total":   total,
		"page":    page,
		"limit":   limit,
	})
}

// GetBirthByID returns a single birth record by ID.
func (h *Handler) GetBirthByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid record id")
		return
	}

	record, err := h.service.GetBirthByID(id)
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "birth record not found")
		return
	}

	utils.Success(c, http.StatusOK, "birth record details", record)
}

// CreateBirth registers a new birth.
func (h *Handler) CreateBirth(c *gin.Context) {
	var input CreateBirthInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.Fail(c, http.StatusBadRequest, "validation error: "+err.Error())
		return
	}

	userID := getUserID(c)
	record, err := h.service.CreateBirth(input, userID)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	utils.Success(c, http.StatusCreated, "birth record created successfully", record)
}

// UpdateBirth modifies an existing birth record.
func (h *Handler) UpdateBirth(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid record id")
		return
	}

	var input UpdateBirthInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.Fail(c, http.StatusBadRequest, "validation error: "+err.Error())
		return
	}

	record, err := h.service.UpdateBirth(id, input)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	utils.Success(c, http.StatusOK, "birth record updated", record)
}

// DeleteBirth soft-deletes a birth record.
func (h *Handler) DeleteBirth(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid record id")
		return
	}

	if err := h.service.DeleteBirth(id); err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to delete birth record")
		return
	}

	utils.Success(c, http.StatusOK, "birth record deleted", nil)
}

// ---------------------------------------------------------------------------
// Death Records Endpoints
// ---------------------------------------------------------------------------

// ListDeaths returns a paginated list of death records.
func (h *Handler) ListDeaths(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))

	filter := DeathFilter{
		Search:       c.Query("search"),
		Gender:       c.Query("gender"),
		PlaceOfDeath: c.Query("place_of_death"),
		FromDate:     c.Query("from_date"),
		ToDate:       c.Query("to_date"),
		DoctorID:     c.Query("doctor_id"),
	}

	records, total, err := h.service.ListDeaths(filter, page, limit)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to fetch death records: "+err.Error())
		return
	}

	utils.Success(c, http.StatusOK, "death records fetched", gin.H{
		"records": records,
		"total":   total,
		"page":    page,
		"limit":   limit,
	})
}

// GetDeathByID returns a single death record by ID.
func (h *Handler) GetDeathByID(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid record id")
		return
	}

	record, err := h.service.GetDeathByID(id)
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "death record not found")
		return
	}

	utils.Success(c, http.StatusOK, "death record details", record)
}

// CreateDeath registers a new death record.
func (h *Handler) CreateDeath(c *gin.Context) {
	var input CreateDeathInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.Fail(c, http.StatusBadRequest, "validation error: "+err.Error())
		return
	}

	userID := getUserID(c)
	record, err := h.service.CreateDeath(input, userID)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	utils.Success(c, http.StatusCreated, "death record recorded successfully", record)
}

// UpdateDeath modifies an existing death record.
func (h *Handler) UpdateDeath(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid record id")
		return
	}

	var input UpdateDeathInput
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.Fail(c, http.StatusBadRequest, "validation error: "+err.Error())
		return
	}

	record, err := h.service.UpdateDeath(id, input)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	utils.Success(c, http.StatusOK, "death record updated", record)
}

// DeleteDeath soft-deletes a death record.
func (h *Handler) DeleteDeath(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "invalid record id")
		return
	}

	if err := h.service.DeleteDeath(id); err != nil {
		utils.Fail(c, http.StatusInternalServerError, "failed to delete death record")
		return
	}

	utils.Success(c, http.StatusOK, "death record deleted", nil)
}

