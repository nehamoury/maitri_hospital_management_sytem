package pharmacy

import "time"

// GetStockAlerts derives all pharmacy alerts from current medicine and batch
// state: out-of-stock, low-stock, expired batches and near-expiry batches.
func (s *service) GetStockAlerts() (*StockAlertsResponse, error) {
	now := time.Now()

	meds, err := s.repo.FindLowStockMedicines()
	if err != nil {
		return nil, err
	}
	expired, near, err := s.repo.FindExpiringBatches(now)
	if err != nil {
		return nil, err
	}

	resp := &StockAlertsResponse{
		OutOfStock: []LowStockAlert{},
		LowStock:   []LowStockAlert{},
		Expired:    []ExpiryAlert{},
		NearExpiry: []ExpiryAlert{},
	}
	for i := range meds {
		alert := toLowStockAlert(&meds[i])
		if alert.OutOfStock {
			resp.OutOfStock = append(resp.OutOfStock, alert)
		} else {
			resp.LowStock = append(resp.LowStock, alert)
		}
	}
	for i := range expired {
		resp.Expired = append(resp.Expired, toExpiryAlert(&expired[i], now))
	}
	for i := range near {
		resp.NearExpiry = append(resp.NearExpiry, toExpiryAlert(&near[i], now))
	}
	return resp, nil
}
