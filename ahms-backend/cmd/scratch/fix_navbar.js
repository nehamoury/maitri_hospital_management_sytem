const fs = require('fs');
const path = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/components/site/Navbar.tsx';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(
  `{isLoggedIn ? (
            <AuthDropdown onLogout={handleLogout} />
          ) : (
            <Link
              to="/portal/login"
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors shadow-sm",
                scrolled
                  ? "border-teal-600/30 text-teal-700 hover:bg-teal-50 bg-teal-50/50"
                  : "border-white/40 text-white hover:bg-white/20 bg-white/10"
              )}
            >
              <UserCircle2 className="h-3.5 w-3.5" /> Portal
            </Link>
          ) : null}`,
  `{isLoggedIn ? (
            <AuthDropdown onLogout={handleLogout} />
          ) : portalEnabled ? (
            <Link
              to="/portal/login"
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors shadow-sm",
                scrolled
                  ? "border-teal-600/30 text-teal-700 hover:bg-teal-50 bg-teal-50/50"
                  : "border-white/40 text-white hover:bg-white/20 bg-white/10"
              )}
            >
              <UserCircle2 className="h-3.5 w-3.5" /> Portal
            </Link>
          ) : null}`
);

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed line 385');

