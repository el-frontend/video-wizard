'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function useJobRefresh(active: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [active, router]);
}
