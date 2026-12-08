import { useEffect, useState } from "react";
import { Alert, Button, Collapse, IconButton, Stack } from "@mui/material";
import GetAppOutlined from "@mui/icons-material/GetAppOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "optical_crm_pwa_install_dismissed_at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isStandalone(): boolean {
  if (typeof window === "undefined") return true;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebkit = /WebKit/.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isWebkit && !isOtherIosBrowser;
}

function wasRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export default function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(
    () => !isStandalone() && isIosSafari() && !wasRecentlyDismissed(),
  );
  const [dismissed, setDismissed] = useState(wasRecentlyDismissed);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      if (!isStandalone() && !wasRecentlyDismissed()) {
        setDeferredPrompt(event as BeforeInstallPromptEvent);
      }
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const dismiss = () => {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosGuide(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors.
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    } else {
      dismiss();
    }
  };

  const showAndroidPrompt = !dismissed && deferredPrompt !== null;
  const showIosPrompt = !dismissed && !deferredPrompt && showIosGuide;

  return (
    <Collapse in={showAndroidPrompt || showIosPrompt}>
      <Alert
        severity="info"
        icon={<GetAppOutlined fontSize="small" />}
        sx={{ borderRadius: 0, py: 0.5, alignItems: "center" }}
        action={
          <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
            {showAndroidPrompt && (
              <Button size="small" variant="contained" onClick={() => void handleInstall()}>
                Install
              </Button>
            )}
            <IconButton size="small" aria-label="Dismiss install banner" onClick={dismiss}>
              <CloseOutlined fontSize="small" />
            </IconButton>
          </Stack>
        }
      >
        {showAndroidPrompt
          ? "Install Harshu Opticals CRM on your home screen for full-screen mobile access."
          : "Install on iPhone: tap the Safari Share icon, then choose “Add to Home Screen”."}
      </Alert>
    </Collapse>
  );
}
