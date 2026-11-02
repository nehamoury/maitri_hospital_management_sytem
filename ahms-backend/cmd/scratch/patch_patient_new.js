const fs = require('fs');
const filePath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/pages/admin/PatientNew.tsx';
let content = fs.readFileSync(filePath, 'utf8');

// Address fields
content = content.replace(
  `<Field label="City *">\n                <Input value={form.city} onChange={(e) => set('city', e.target.value)} required />\n              </Field>`,
  `<Field label="City">\n                <Input value={form.city} onChange={(e) => set('city', e.target.value)} />\n              </Field>`
);
content = content.replace(
  `<Field label="City *">\r\n                <Input value={form.city} onChange={(e) => set('city', e.target.value)} required />\r\n              </Field>`,
  `<Field label="City">\r\n                <Input value={form.city} onChange={(e) => set('city', e.target.value)} />\r\n              </Field>`
);

content = content.replace(
  `<Field label="State *">\n                <Input value={form.state} onChange={(e) => set('state', e.target.value)} required />\n              </Field>`,
  `<Field label="State">\n                <Input value={form.state} onChange={(e) => set('state', e.target.value)} />\n              </Field>`
);
content = content.replace(
  `<Field label="State *">\r\n                <Input value={form.state} onChange={(e) => set('state', e.target.value)} required />\r\n              </Field>`,
  `<Field label="State">\r\n                <Input value={form.state} onChange={(e) => set('state', e.target.value)} />\r\n              </Field>`
);

content = content.replace(
  `<Field label="Pincode *">\n                <Input value={form.pincode} onChange={(e) => set('pincode', e.target.value)} required />\n              </Field>`,
  `<Field label="Pincode">\n                <Input value={form.pincode} onChange={(e) => set('pincode', e.target.value)} />\n              </Field>`
);
content = content.replace(
  `<Field label="Pincode *">\r\n                <Input value={form.pincode} onChange={(e) => set('pincode', e.target.value)} required />\r\n              </Field>`,
  `<Field label="Pincode">\r\n                <Input value={form.pincode} onChange={(e) => set('pincode', e.target.value)} />\r\n              </Field>`
);

content = content.replace(
  `<Field label="Country *">\n                <Input value={form.country} onChange={(e) => set('country', e.target.value)} required />\n              </Field>`,
  `<Field label="Country">\n                <Input value={form.country} onChange={(e) => set('country', e.target.value)} />\n              </Field>`
);
content = content.replace(
  `<Field label="Country *">\r\n                <Input value={form.country} onChange={(e) => set('country', e.target.value)} required />\r\n              </Field>`,
  `<Field label="Country">\r\n                <Input value={form.country} onChange={(e) => set('country', e.target.value)} />\r\n              </Field>`
);

// Emergency contact fields
content = content.replace(
  `<Field label="Contact Person Name *">\n                <Input value={form.emergency_contact_name} onChange={(e) => set('emergency_contact_name', e.target.value)} required />\n              </Field>`,
  `<Field label="Contact Person Name">\n                <Input value={form.emergency_contact_name} onChange={(e) => set('emergency_contact_name', e.target.value)} />\n              </Field>`
);
content = content.replace(
  `<Field label="Contact Person Name *">\r\n                <Input value={form.emergency_contact_name} onChange={(e) => set('emergency_contact_name', e.target.value)} required />\r\n              </Field>`,
  `<Field label="Contact Person Name">\r\n                <Input value={form.emergency_contact_name} onChange={(e) => set('emergency_contact_name', e.target.value)} />\r\n              </Field>`
);

content = content.replace(
  `<Field label="Relation *">\n                <Input value={form.emergency_contact_relation} onChange={(e) => set('emergency_contact_relation', e.target.value)} required />\n              </Field>`,
  `<Field label="Relation">\n                <Input value={form.emergency_contact_relation} onChange={(e) => set('emergency_contact_relation', e.target.value)} />\n              </Field>`
);
content = content.replace(
  `<Field label="Relation *">\r\n                <Input value={form.emergency_contact_relation} onChange={(e) => set('emergency_contact_relation', e.target.value)} required />\r\n              </Field>`,
  `<Field label="Relation">\r\n                <Input value={form.emergency_contact_relation} onChange={(e) => set('emergency_contact_relation', e.target.value)} />\r\n              </Field>`
);

content = content.replace(
  `<Field label="Mobile Number *">\n                <Input value={form.emergency_contact} onChange={(e) => set('emergency_contact', e.target.value)} required />\n              </Field>`,
  `<Field label="Mobile Number">\n                <Input value={form.emergency_contact} onChange={(e) => set('emergency_contact', e.target.value)} />\n              </Field>`
);
content = content.replace(
  `<Field label="Mobile Number *">\r\n                <Input value={form.emergency_contact} onChange={(e) => set('emergency_contact', e.target.value)} required />\r\n              </Field>`,
  `<Field label="Mobile Number">\r\n                <Input value={form.emergency_contact} onChange={(e) => set('emergency_contact', e.target.value)} />\r\n              </Field>`
);

fs.writeFileSync(filePath, content, 'utf8');
console.log('PatientNew.tsx successfully updated with optional fields');

