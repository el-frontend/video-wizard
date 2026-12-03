import { auth } from '@/auth';
import { unauthorizedResponse } from '@/server/lib/auth';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  if (request.headers.get('accept')?.includes('text/html')) {
    return NextResponse.redirect(new URL('/remotion/studio', request.url));
  }
  if (!(await auth(request))) return unauthorizedResponse();
  return NextResponse.json(
    {
      error: 'Remotion bundle not configured',
      message:
        'For server-side rendering, please use @remotion/player for preview only, or deploy a pre-built bundle',
      documentation: 'https://www.remotion.dev/docs/ssr-node',
    },
    { status: 501 }
  );
}
