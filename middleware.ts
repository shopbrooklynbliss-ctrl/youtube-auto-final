import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifyJwtEdge } from './lib/edgeSecurity';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Only protect specific routes; others pass through.
  const protect = pathname.startsWith('/api/') || pathname.startsWith('/dashboard');
  if (!protect) return NextResponse.next();

  const token = req.cookies.get('app_session')?.value;
  if (!token) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  try {
    await verifyJwtEdge(token);
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL('/login', req.url));
  }
}

// Prefer matcher to ensure middleware only runs where needed.
export const config = {
  matcher: ['/dashboard', '/api/:path*'],
};