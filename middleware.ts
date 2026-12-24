import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import { sanitizeRedirect } from '@/lib/safeRedirect';

const PROTECTED   = ['/dashboard', '/library', '/saved', '/branch', '/subject', '/community', '/ai'];
const ADMIN_PATHS = ['/admin'];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  const isProtected = PROTECTED.some((p) => pathname.startsWith(p));
  const isAdmin     = ADMIN_PATHS.some((p) => pathname.startsWith(p));
  const isAuthPage  = pathname === '/login' || pathname === '/signup';

  const token   = req.cookies.get(COOKIE_NAME)?.value;
  const session = token ? await verifyToken(token) : null;

  if (isAuthPage && session) {
    const next = sanitizeRedirect(req.nextUrl.searchParams.get('next'), '/dashboard');
    return NextResponse.redirect(new URL(next, req.url));
  }
  if (isProtected && !session) {
    const loginUrl = new URL('/login', req.url);
    const destination = `${pathname}${search}`;
    if (destination && destination !== '/') {
      loginUrl.searchParams.set('next', destination);
    }
    return NextResponse.redirect(loginUrl);
  }
  if (isAdmin) {
    if (!session) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('next', `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    if (!session.isAdmin) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    if (pathname.startsWith('/admin/passwords') && !session.isSuperAdmin) {
      return NextResponse.redirect(new URL('/admin', req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*', '/library/:path*', '/saved/:path*',
    '/branch/:path*', '/subject/:path*',
    '/community/:path*', '/ai/:path*', '/admin/:path*',
    '/login', '/signup',
  ],
};
