/**
 * Optical CRM — Restricted 3-User Login
 *
 * Primary: Seamless Google OAuth Sign-In (Google Identity Services)
 * Secondary: Admin Username or Email + Password (linked to the same allowlisted account)
 */

import { useEffect, useRef, useState } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router";

import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";

import BlockOutlined from "@mui/icons-material/BlockOutlined";
import DarkModeOutlined from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlined from "@mui/icons-material/LightModeOutlined";
import VerifiedUserOutlined from "@mui/icons-material/VerifiedUserOutlined";
import brandLogo from "../assets/ho-crm-logo.png";
import VisibilityOffOutlined from "@mui/icons-material/VisibilityOffOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";

import { useColorMode } from "../theme/colorMode";
import { getAuthConfig, loginAdmin, loginWithGoogle } from "../services/authApi";
import { loginDestination } from "../utils/loginDestination";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              width?: number;
              text?: "signin_with" | "continue_with";
              shape?: "rectangular" | "pill";
            },
          ) => void;
          prompt: () => void;
        };
      };
    };
  }
}

function normalizeGoogleClientId(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (
    !trimmed ||
    trimmed.includes("YOUR_GOOGLE_CLIENT_ID") ||
    !trimmed.endsWith(".apps.googleusercontent.com")
  ) {
    return null;
  }
  return trimmed;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { mode, toggleColorMode } = useColorMode();

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string | null>(
    normalizeGoogleClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID),
  );
  const [googleLoading, setGoogleLoading] = useState(false);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [accessDeniedMessage, setAccessDeniedMessage] = useState("");

  useEffect(() => {
    let active = true;
    getAuthConfig()
      .then((cfg) => {
        if (!active) return;
        const resolved = normalizeGoogleClientId(cfg.googleClientId);
        if (resolved) {
          setGoogleClientId(resolved);
        }
      })
      .catch(() => {
        // Fallback to Vite env if config endpoint is unreachable.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current || accessDeniedMessage) return;

    const handleCredential = async (response: { credential?: string }) => {
      if (!response.credential) return;
      setGoogleLoading(true);
      setError("");
      setAccessDeniedMessage("");
      try {
        await loginWithGoogle(response.credential);
        navigate(loginDestination(location.state?.from), { replace: true });
      } catch (caught) {
        const msg = caught instanceof Error ? caught.message : "Google sign-in failed.";
        if (
          msg.toLowerCase().includes("access denied") ||
          msg.toLowerCase().includes("not authorized")
        ) {
          setAccessDeniedMessage(msg);
        } else {
          setError(msg);
        }
      } finally {
        setGoogleLoading(false);
      }
    };

    const renderGoogleButton = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi || !googleBtnRef.current) return;
      googleBtnRef.current.innerHTML = "";
      gsi.initialize({
        client_id: googleClientId,
        callback: (res) => {
          void handleCredential(res);
        },
      });
      gsi.renderButton(googleBtnRef.current, {
        theme: mode === "dark" ? "filled_black" : "outline",
        size: "large",
        width: 320,
        text: "continue_with",
        shape: "rectangular",
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
      return;
    }

    const scriptId = "google-gsi-client";
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", renderGoogleButton);
    return () => {
      script?.removeEventListener("load", renderGoogleButton);
    };
  }, [googleClientId, mode, navigate, location.state?.from, accessDeniedMessage]);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    if (!username.trim() || !password) {
      setError("Enter your authorized username/email and password.");
      return;
    }

    setLoading(true);
    setError("");
    setAccessDeniedMessage("");

    try {
      await loginAdmin(username.trim(), password);
      navigate(loginDestination(location.state?.from), { replace: true });
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : "Unable to log in. Please try again.";
      if (msg.toLowerCase().includes("access denied")) {
        setAccessDeniedMessage(msg);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: 2,
        py: 4,
        bgcolor: "background.default",
        position: "relative",
      }}
    >
      <Box sx={{ position: "absolute", top: 16, right: 16 }}>
        <Tooltip title={mode === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}>
          <IconButton
            onClick={toggleColorMode}
            color="inherit"
            aria-label="Toggle dark mode"
            sx={{
              border: 1,
              borderColor: "divider",
              borderRadius: 2,
              width: 44,
              height: 44,
              bgcolor: "background.paper",
            }}
          >
            {mode === "dark" ? (
              <LightModeOutlined fontSize="small" sx={{ color: "#FBBF24" }} />
            ) : (
              <DarkModeOutlined fontSize="small" />
            )}
          </IconButton>
        </Tooltip>
      </Box>

      <Card variant="outlined" sx={{ width: "100%", maxWidth: 420, borderRadius: 3 }}>
        <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
          {accessDeniedMessage ? (
            <Stack spacing={2.5} sx={{ alignItems: "center", textAlign: "center", py: 1 }}>
              <Box
                sx={{
                  width: 56,
                  height: 56,
                  borderRadius: 3,
                  bgcolor: "error.main",
                  color: "error.contrastText",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <BlockOutlined fontSize="large" />
              </Box>
              <Typography variant="h5" sx={{ fontWeight: 800, color: "error.main" }}>
                Access Denied: Unauthorized Account
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {accessDeniedMessage}
              </Typography>
              <Button
                variant="contained"
                onClick={() => {
                  setAccessDeniedMessage("");
                  setError("");
                }}
                sx={{ minHeight: 44, fontWeight: 700 }}
              >
                Try Another Account
              </Button>
            </Stack>
          ) : (
            <Stack spacing={2.5}>
              <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>
                <Box
                  component="img"
                  src={brandLogo}
                  alt="Harshu Opticals CRM"
                  sx={{
                    width: 64,
                    height: 64,
                    borderRadius: 3,
                    objectFit: "contain",
                    boxShadow: 2,
                  }}
                />
                <Typography variant="h5" sx={{ fontWeight: 800 }}>
                  Harshu Opticals CRM
                </Typography>
                <Chip
                  size="small"
                  icon={<VerifiedUserOutlined fontSize="small" />}
                  label="Authorized Staff Only"
                  color="primary"
                  variant="outlined"
                  sx={{ fontWeight: 650 }}
                />
              </Stack>

              {error && <Alert severity="error">{error}</Alert>}

              {/* Primary: Google OAuth */}
              <Stack spacing={1.25} sx={{ alignItems: "center" }}>
                {googleClientId ? (
                  <>
                    <Box
                      ref={googleBtnRef}
                      sx={{
                        minHeight: 44,
                        display: "flex",
                        justifyContent: "center",
                        width: "100%",
                      }}
                    />
                    {googleLoading && <CircularProgress size={22} />}
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ textAlign: "center" }}
                    >
                      Sign in with your authorized Google account.
                    </Typography>
                  </>
                ) : (
                  <Alert severity="info" sx={{ width: "100%" }}>
                    Google Sign-In activates automatically once <code>GOOGLE_CLIENT_ID</code> is
                    configured.
                  </Alert>
                )}
              </Stack>

              <Divider>or sign in with password</Divider>

              {/* Secondary: Admin Username / Email + Password */}
              <Box component="form" onSubmit={handleLogin} noValidate>
                <Stack spacing={2}>
                  <TextField
                    fullWidth
                    label="Username or Email"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={loading}
                    autoComplete="username"
                  />
                  <TextField
                    fullWidth
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    autoComplete="current-password"
                    slotProps={{
                      input: {
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              aria-label={showPassword ? "Hide password" : "Show password"}
                              onClick={() => setShowPassword((prev) => !prev)}
                              edge="end"
                            >
                              {showPassword ? <VisibilityOffOutlined /> : <VisibilityOutlined />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      },
                    }}
                  />
                  <Button
                    type="submit"
                    variant="outlined"
                    size="large"
                    disabled={loading}
                    sx={{ minHeight: 44, fontWeight: 700 }}
                  >
                    {loading ? <CircularProgress size={22} color="inherit" /> : "Sign In"}
                  </Button>
                  <Box sx={{ textAlign: "center" }}>
                    <Link component={RouterLink} to="/forgot-password" variant="body2">
                      Forgot password?
                    </Link>
                  </Box>
                </Stack>
              </Box>
            </Stack>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
