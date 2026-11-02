const fs = require('fs');
const path = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/components/site/Navbar.tsx';
let lines = fs.readFileSync(path, 'utf8').split(/\r?\n/);

console.log('Line 385:', lines[384]);
console.log('Line 397:', lines[396]);

// Line 385 is index 384: `          ) : (` -> `          ) : portalEnabled ? (`
if (lines[384].includes(') : (')) {
  lines[384] = lines[384].replace(') : (', ') : portalEnabled ? (');
}

fs.writeFileSync(path, lines.join('\r\n'), 'utf8');
console.log('Updated. New line 385:', lines[384]);

