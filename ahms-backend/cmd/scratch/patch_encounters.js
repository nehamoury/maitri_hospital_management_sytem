const fs = require('fs');

// 1. Update repository.go
{
  const repoPath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/encounters/repository.go';
  let repo = fs.readFileSync(repoPath, 'utf8');
  if (!repo.includes('encounterType string, scope *models.DataScope')) {
    repo = repo.replace(
      'scope *models.DataScope) ([]models.Encounter, error)',
      'encounterType string, scope *models.DataScope) ([]models.Encounter, error)'
    );
  }
  if (!repo.includes('query.Where("encounter_type = ?", encounterType)')) {
    repo = repo.replace(
      'if status != "" {\n\t\tquery = query.Where("status = ?", status)\n\t}',
      'if status != "" {\n\t\tquery = query.Where("status = ?", status)\n\t}\n\tif encounterType != "" {\n\t\tquery = query.Where("encounter_type = ?", encounterType)\n\t}'
    );
    // Also try CRLF if not replaced
    repo = repo.replace(
      'if status != "" {\r\n\t\tquery = query.Where("status = ?", status)\r\n\t}',
      'if status != "" {\r\n\t\tquery = query.Where("status = ?", status)\r\n\t}\r\n\tif encounterType != "" {\r\n\t\tquery = query.Where("encounter_type = ?", encounterType)\r\n\t}'
    );
  }
  fs.writeFileSync(repoPath, repo, 'utf8');
  console.log('repository.go patched');
}

// 2. Update service.go
{
  const srvPath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/encounters/service.go';
  let srv = fs.readFileSync(srvPath, 'utf8');
  srv = srv.replace(
    'List(patientID, departmentID, doctorID, status string, date string, scope *models.DataScope) ([]models.Encounter, error)',
    'List(patientID, departmentID, doctorID, status, date, encounterType string, scope *models.DataScope) ([]models.Encounter, error)'
  );
  srv = srv.replace(
    'func (s *service) List(patientID, departmentID, doctorID, status, date string, scope *models.DataScope) ([]models.Encounter, error) {',
    'func (s *service) List(patientID, departmentID, doctorID, status, date, encounterType string, scope *models.DataScope) ([]models.Encounter, error) {'
  );
  srv = srv.replace(
    'return s.repo.FindAll(pID, dID, docID, status, day, scope)',
    'return s.repo.FindAll(pID, dID, docID, status, day, encounterType, scope)'
  );
  fs.writeFileSync(srvPath, srv, 'utf8');
  console.log('service.go patched');
}

// 3. Update handler.go
{
  const handlerPath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/encounters/handler.go';
  let handler = fs.readFileSync(handlerPath, 'utf8');
  handler = handler.replace(
    'c.Query("date"),\n\t\tscope,',
    'c.Query("date"),\n\t\tc.Query("type"),\n\t\tscope,'
  );
  handler = handler.replace(
    'c.Query("date"),\r\n\t\tscope,',
    'c.Query("date"),\r\n\t\tc.Query("type"),\r\n\t\tscope,'
  );
  fs.writeFileSync(handlerPath, handler, 'utf8');
  console.log('handler.go patched');
}

// 4. Update service_test.go
{
  const testPath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/encounters/service_test.go';
  let testFile = fs.readFileSync(testPath, 'utf8');
  testFile = testFile.replace(
    'FindAll(patientID, departmentID, doctorID *uuid.UUID, status string, date *time.Time, scope *models.DataScope)',
    'FindAll(patientID, departmentID, doctorID *uuid.UUID, status string, date *time.Time, encounterType string, scope *models.DataScope)'
  );
  fs.writeFileSync(testPath, testFile, 'utf8');
  console.log('service_test.go patched');
}

