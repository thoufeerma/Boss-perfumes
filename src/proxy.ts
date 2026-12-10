import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Pages that need a signed-in customer.
const PROTECTED_PREFIXES = ['/account', '/orders', '/addresses', '/profile', '/settings'];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** True when the address contains broken percent-encoding, such as /product/%E0%A4%A. */
function hasMalformedEncoding(pathname: string): boolean {
  try {
    decodeURIComponent(pathname);
    return false;
  } catch {
    return true;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // A page given a broken address used to crash while reading it (a 500 error). Bots and
  // mistyped links send these; show the normal "not found" page instead.
  if (hasMalformedEncoding(pathname)) {
    return NextResponse.rewrite(new URL('/__not-found', request.url));
  }

  if (isProtected(pathname)) {
    // Try to get the cookie name from process.env, fallback strictly used in dev if missing
    const cookieName = process.env.JWT_COOKIE_NAME || "bossperfumes_auth";
    if (!request.cookies.get(cookieName)) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  // Every page, but not API routes, build files or files in /public (anything with a dot).
  matcher: ['/((?!api/|_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)'],
};
