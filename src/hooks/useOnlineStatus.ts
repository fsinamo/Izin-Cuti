import { useCallback, useEffect, useState } from 'react';

export function useOnlineStatus() {
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [networkReachable, setNetworkReachable] = useState(true);
  const [checking, setChecking] = useState(false);

  const checkServer = useCallback(async (): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setBrowserOnline(false);
      setNetworkReachable(false);
      return false;
    }
    setChecking(true);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      await fetch(`/api/health?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      // Any HTTP response (even 404/401/500) proves the device IS connected to the internet
      setBrowserOnline(true);
      setNetworkReachable(true);
      return true;
    } catch {
      // Secondary probe against static same-origin asset before declaring offline
      try {
        const controller2 = new AbortController();
        const timeout2 = setTimeout(() => controller2.abort(), 4000);
        await fetch(`/icon.svg?ping=${Date.now()}`, {
          method: 'HEAD',
          cache: 'no-store',
          signal: controller2.signal,
        });
        clearTimeout(timeout2);
        setBrowserOnline(true);
        setNetworkReachable(true);
        return true;
      } catch {
        const stillOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
        setBrowserOnline(stillOnline);
        setNetworkReachable(false);
        return false;
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
      setNetworkReachable(true);
      void checkServer();
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      setNetworkReachable(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    void checkServer();
    const timer = window.setInterval(() => {
      void checkServer();
    }, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(timer);
    };
  }, [checkServer]);

  const markOffline = useCallback(() => {
    setNetworkReachable(false);
  }, []);

  return {
    isOnline: browserOnline && networkReachable,
    browserOnline,
    serverReachable: networkReachable,
    checking,
    recheck: checkServer,
    markOffline,
  };
}
