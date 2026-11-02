const fs = require('fs');
const path = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/components/site/Navbar.tsx';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(
  `{isLoggedIn ? (
            <AuthDropdown onLogout={handleLogout} />
          ) : (
            <Link
              to="/portal/login"`,
  `{isLoggedIn ? (
            <AuthDropdown onLogout={handleLogout} />
          ) : portalEnabled ? (
            <Link
              to="/portal/login"`
);

content = content.replace(
  `{isLoggedIn ? (\r\n            <AuthDropdown onLogout={handleLogout} />\r\n          ) : (\r\n            <Link\r\n              to="/portal/login"`,
  `{isLoggedIn ? (\r\n            <AuthDropdown onLogout={handleLogout} />\r\n          ) : portalEnabled ? (\r\n            <Link\r\n              to="/portal/login"`
);

content = content.replace(
  `</Link>
          )}
          <Button asChild size="sm" className="rounded-full text-xs">`,
  `</Link>
          ) : null}
          <Button asChild size="sm" className="rounded-full text-xs">`
);

content = content.replace(
  `</Link>\r\n          )}\r\n          <Button asChild size="sm" className="rounded-full text-xs">`,
  `</Link>\r\n          ) : null}\r\n          <Button asChild size="sm" className="rounded-full text-xs">`
);

content = content.replace(
  `<UserCircle2 className="h-3.5 w-3.5" /> Portal
            </Link>
          )}
          <Button asChild size="sm" className="rounded-full text-xs px-3">`,
  `<UserCircle2 className="h-3.5 w-3.5" /> Portal
            </Link>
          ) : null}
          <Button asChild size="sm" className="rounded-full text-xs px-3">`
);

content = content.replace(
  `<UserCircle2 className="h-3.5 w-3.5" /> Portal\r\n            </Link>\r\n          )}\r\n          <Button asChild size="sm" className="rounded-full text-xs px-3">`,
  `<UserCircle2 className="h-3.5 w-3.5" /> Portal\r\n            </Link>\r\n          ) : null}\r\n          <Button asChild size="sm" className="rounded-full text-xs px-3">`
);

fs.writeFileSync(path, content, 'utf8');
console.log('Navbar successfully patched');

