import { useEffect, useState } from "react";
import { Alert, Button, Snackbar } from "@mui/material";
import SystemUpdateAltOutlined from "@mui/icons-material/SystemUpdateAltOutlined";

const VISIBILITY_CHECK_DEBOUNCE_MS = 30 * 1000;

export default function PwaUpdatePrompt() {
  const [updateWaiting, setUpdateWaiting] = useState<ServiceWorker | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;

    let refreshing = false;
    let disposed = false;
    let activeRegistration: ServiceWorkerRegistration | null = null;
    let lastCheck = Date.now();

    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    const onVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        activeRegistration &&
        Date.now() - lastCheck >= VISIBILITY_CHECK_DEBOUNCE_MS
      ) {
        lastCheck = Date.now();
        void activeRegistration.update().catch(() => undefined);
      }
    };

    const notifyWaiting = (sw: ServiceWorker | null) => {
      if (!disposed && sw) {
        setUpdateWaiting(sw);
      }
    };

    const registerSw = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((registration) => {
          if (disposed) return;
          activeRegistration = registration;

          if (registration.waiting) {
            notifyWaiting(registration.waiting);
          }

          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) {
                notifyWaiting(registration.waiting ?? installing);
              }
            });
          });

          void registration.update().catch(() => undefined);
        })
        .catch(() => {
          // Non-fatal: app continues normally without SW.
        });
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (document.readyState === "complete") {
      registerSw();
    } else {
      window.addEventListener("load", registerSw, { once: true });
    }

    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("load", registerSw);
    };
  }, []);

  const applyUpdate = () => {
    if (!updateWaiting || updating) return;
    setUpdating(true);
    updateWaiting.postMessage({ type: "SKIP_WAITING" });
    window.setTimeout(() => {
      window.location.reload();
    }, 1500);
  };

  return (
    <Snackbar
      open={updateWaiting !== null}
      anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
    >
      <Alert
        severity="info"
        variant="filled"
        icon={<SystemUpdateAltOutlined fontSize="small" />}
        action={
          <Button
            color="inherit"
            size="small"
            onClick={applyUpdate}
            disabled={updating}
            sx={{ fontWeight: 700 }}
          >
            {updating ? "Updating..." : "Update Now"}
          </Button>
        }
      >
        A new version of Optical CRM is ready.
      </Alert>
    </Snackbar>
  );
}
