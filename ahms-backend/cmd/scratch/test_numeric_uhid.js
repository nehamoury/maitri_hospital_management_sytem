const http = require('http');

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch(e) {
          resolve({ status: res.statusCode, body });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(typeof data === 'string' ? data : JSON.stringify(data));
    req.end();
  });
}

async function testNumericUHID() {
  const login = await request({
    hostname: 'localhost', port: 8081, path: '/api/v1/auth/login', method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, { email: 'admin@ahms.local', password: 'ChangeMe123!' });
  const token = login.data.data.access_token;
  const headers = { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };

  const phone = '97' + Math.floor(10000000 + Math.random() * 90000000);
  const pat = await request({
    hostname: 'localhost', port: 8081, path: '/api/v1/patients', method: 'POST', headers
  }, {
    full_name: 'Numeric UHID Test Patient',
    gender: 'FEMALE',
    mobile: phone,
    force: true
  });

  console.log('Registered Patient:');
  console.log('UHID generated:', pat.data.data?.uhid);
  console.log('Is Purely Numeric?:', /^\d+$/.test(pat.data.data?.uhid));

  const list = await request({ hostname: 'localhost', port: 8081, path: '/api/v1/patients', method: 'GET', headers });
  console.log('All Patient UHIDs in DB:');
  list.data.data.forEach(p => {
    console.log(`- ${p.full_name}: UHID = ${p.uhid} (numeric: ${/^\d+$/.test(p.uhid)})`);
  });
}

testNumericUHID().catch(console.error);

