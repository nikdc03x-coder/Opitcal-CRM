import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { Alert, Box, Button, CircularProgress, Stack } from "@mui/material";
import type { Admin } from "../models/auth";
import { getCurrentAdmin } from "../services/authApi";
import { ApiError, SESSION_EXPIRED_EVENT } from "../services/http";

function formatSessionCheckError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0 || err.status === 502 || err.status === 504) {
      return "Backend API server is unreachable (port 5000). Start the server and click Retry.";
    }
    if (err.status === 503) {
      return "Database connection failed while verifying session. Check NeonDB connection and click Retry.";
    }
  }
  return "Unable to verify your Admin session. Check the backend connection.";
}

export type AdminOutletContext = {
  admin: Admin | null;
};

// Check the Admin session before showing private CRM pages.
export default function RequireAdmin({ guestOnly = false }: { guestOnly?: boolean }) {
  const location = useLocation();

  const [status, setStatus] = useState<"loading" | "allowed" | "denied" | "error">("loading");
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [errorMessage, setErrorMessage] = useState(
    "Unable to verify your Admin session. Check the backend connection.",
  );

  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let expired = false;
    const sessionExpired = () => {
      expired = true;
      setAdmin(null);
      setStatus("denied");
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, sessionExpired);

    getCurrentAdmin()
      .then((current) => {
        if (active && !expired) {
          setAdmin(current);
          setStatus(current ? "allowed" : "denied");
        }
      })
      .catch((err) => {
        if (!active || expired) return;
        setErrorMessage(formatSessionCheckError(err));
        setStatus("error");
      });

    return () => {
      active = false;
      window.removeEventListener(SESSION_EXPIRED_EVENT, sessionExpired);
    };
  }, [retry]);

  if (status === "loading") {
    return (
      <Box
        sx={{
          minHeight: "80vh",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (status === "denied" && !guestOnly) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}${location.hash}` }}
      />
    );
  }

  if (status === "allowed" && guestOnly) return <Navigate to="/dashboard" replace />;

  if (status === "error") {
    return (
      <Box sx={{ maxWidth: 450, mx: "auto", mt: 8, px: 2 }}>
        <Stack spacing={2}>
          <Alert severity="error">{errorMessage}</Alert>

          <Button
            variant="contained"
            onClick={() => {
              setErrorMessage("");
              setStatus("loading");
              setRetry((value) => value + 1);
            }}
          >
            Retry
          </Button>
        </Stack>
      </Box>
    );
  }

  return <Outlet context={{ admin } satisfies AdminOutletContext} />;
}
