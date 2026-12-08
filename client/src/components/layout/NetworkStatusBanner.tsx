import { useEffect, useState } from "react";
import { Alert, Collapse } from "@mui/material";
import WifiOffOutlined from "@mui/icons-material/WifiOffOutlined";
import WifiOutlined from "@mui/icons-material/WifiOutlined";

export default function NetworkStatusBanner() {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    let timer: number | undefined;

    const handleOffline = () => {
      if (timer) window.clearTimeout(timer);
      setShowReconnected(false);
      setOnline(false);
    };

    const handleOnline = () => {
      setOnline(true);
      setShowReconnected(true);
      timer = window.setTimeout(() => setShowReconnected(false), 3000);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  return (
    <>
      <Collapse in={!online}>
        <Alert
          severity="warning"
          icon={<WifiOffOutlined fontSize="small" />}
          sx={{ borderRadius: 0, py: 0.5, justifyContent: "center" }}
        >
          You are offline. Your login session is safe — reconnecting automatically when network
          returns.
        </Alert>
      </Collapse>
      <Collapse in={online && showReconnected}>
        <Alert
          severity="success"
          icon={<WifiOutlined fontSize="small" />}
          sx={{ borderRadius: 0, py: 0.5, justifyContent: "center" }}
        >
          Back online.
        </Alert>
      </Collapse>
    </>
  );
}
