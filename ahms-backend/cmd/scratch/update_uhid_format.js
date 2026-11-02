const fs = require('fs');

// 1. internal/patients/repository.go
{
  const filePath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/patients/repository.go';
  let content = fs.readFileSync(filePath, 'utf8');
  content = content.replace(
    'patient.UHID = fmt.Sprintf("MCAH-%d-%06d", year, nextNumber)',
    'patient.UHID = fmt.Sprintf("%d%06d", year, nextNumber)'
  );
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('patients/repository.go updated');
}

// 2. internal/records/repository.go
{
  const filePath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/records/repository.go';
  let content = fs.readFileSync(filePath, 'utf8');
  content = content.replace(
    'newbornUHID := fmt.Sprintf("MCAH-%d-%06d", year, uhidCounter.LastNumber)',
    'newbornUHID := fmt.Sprintf("%d%06d", year, uhidCounter.LastNumber)'
  );
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('records/repository.go updated');
}

// 3. internal/records/service_test.go
{
  const filePath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/records/service_test.go';
  let content = fs.readFileSync(filePath, 'utf8');
  content = content.replaceAll('MCAH-2026-000001', '2026000001');
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('records/service_test.go updated');
}

// 4. internal/diet/service_test.go
{
  const filePath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-backend/internal/diet/service_test.go';
  let content = fs.readFileSync(filePath, 'utf8');
  content = content.replaceAll('MCAH-2026-000001', '2026000001');
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('diet/service_test.go updated');
}

// 5. PatientNew.tsx
{
  const filePath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/pages/admin/PatientNew.tsx';
  let content = fs.readFileSync(filePath, 'utf8');
  content = content.replace(
    '<Field label="UHID" hint="Auto-generated on saving record">\n                <Input value="AHMS-YYYY-NNNNNN" disabled className="bg-muted/50 font-mono text-xs" />\n              </Field>',
    '<Field label="UHID" hint="Auto-generated numeric number on saving record">\n                <Input value="YYYYNNNNNN (e.g. 2026000001)" disabled className="bg-muted/50 font-mono text-xs" />\n              </Field>'
  );
  content = content.replace(
    '<Field label="UHID" hint="Auto-generated on saving record">\r\n                <Input value="AHMS-YYYY-NNNNNN" disabled className="bg-muted/50 font-mono text-xs" />\r\n              </Field>',
    '<Field label="UHID" hint="Auto-generated numeric number on saving record">\r\n                <Input value="YYYYNNNNNN (e.g. 2026000001)" disabled className="bg-muted/50 font-mono text-xs" />\r\n              </Field>'
  );
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('PatientNew.tsx updated');
}

// 6. Other frontend placeholders
{
  const files = [
    ['c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/pages/portal/PatientLogin.tsx', 'AHMS-2026-XXXXXX', '2026000001'],
    ['c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/pages/admin/records/BirthRecordNew.tsx', 'MCAH-2026-000045', '2026000045'],
    ['c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/pages/admin/records/DeathRecordNew.tsx', 'MCAH-2026-000045', '2026000045'],
    ['c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/pages/admin/lab/components/CreateOrderModal.tsx', 'MCAH-2026...', '2026000001...'],
    ['c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/pages/admin/Dashboard.tsx', 'MCAH-2026', '2026000001'],
  ];
  for (const [f, target, rep] of files) {
    if (fs.existsSync(f)) {
      let c = fs.readFileSync(f, 'utf8');
      if (c.includes(target)) {
        c = c.replaceAll(target, rep);
        fs.writeFileSync(f, c, 'utf8');
        console.log(`Updated ${f}`);
      }
    }
  }
}

