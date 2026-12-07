/**
 * Optical CRM — Restricted 3-User Login
 *
 * Primary: Seamless Google Sign-In (One-Tap / Google Identity Services)
 * Fallback: Whitelisted Email/Username + Password + 6-Digit Email 2FA OTP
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

import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlined from "@mui/icons-material/VisibilityOffOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import VerifiedUserOutlined from "@mui/icons-material/VerifiedUserOutlined";
import DarkModeOutlined from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlined from "@mui/icons-material/LightModeOutlined";

import { useColorMode } from "../theme/colorMode";
import {
  getAuthConfig,
  loginAdmin,
  loginWithGoogle,
  verifyTwoFactorLogin,
} from "../services/authApi";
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

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { mode, toggleColorMode } = useColorMode();

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string | null>(
    import.meta.env.VITE_GOOGLE_CLIENT_ID || null,
  );
  const [googleLoading, setGoogleLoading] = useState(false);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Fallback 2FA state
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    let active = true;
    getAuthConfig()
      .then((cfg) => {
        if (!active) return;
        if (cfg.googleClientId) {
          setGoogleClientId(cfg.googleClientId);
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
    if (!googleClientId || !googleBtnRef.current) return;

    const handleCredential = async (response: { credential?: string }) => {
      if (!response.credential) return;
      setGoogleLoading(true);
      setError("");
      setInfo("");
      try {
        await loginWithGoogle(response.credential);
        navigate(loginDestination(location.state?.from), { replace: true });
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Google sign-in failed.");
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
  }, [googleClientId, mode, navigate, location.state?.from]);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    if (!username.trim() || !password) {
      setError("Enter your whitelisted email/username and password.");
      return;
    }

    setLoading(true);
    setError("");
    setInfo("");

    try {
      const res = await loginAdmin(username.trim(), password);
      if (res.requiresTwoFactor && res.challengeId) {
        setChallengeId(res.challengeId);
        setMaskedEmail(res.maskedEmail || "your email");
        setInfo(res.message || "Enter the 6-digit verification code sent to your Gmail.");
        return;
      }
      navigate(loginDestination(location.state?.from), { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to log in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !challengeId) return;

    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError("Enter the 6-digit verification code.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      await verifyTwoFactorLogin(challengeId, otpCode.trim());
      navigate(loginDestination(location.state?.from), { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Verification failed. Please try again.");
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
          <Stack spacing={2.5}>
            <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center" }}>
              <Box
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: 2.5,
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <LockOutlined />
              </Box>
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
            {info && <Alert severity="info">{info}</Alert>}

            {/* Primary: Seamless Google OAuth */}
            {!challengeId && (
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
                    <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>
                      Recommended: Instant access with your authorized Google account (no 2FA needed).
                    </Typography>
                  </>
                ) : (
                  <Alert severity="info" sx={{ width: "100%" }}>
                    Google Sign-In activates automatically once <code>GOOGLE_CLIENT_ID</code> is set in server environment.
                  </Alert>
                )}
              </Stack>
            )}

            {!challengeId && <Divider>or fallback with password + 2FA</Divider>}

            {/* Fallback: Email/Username + Password OR 2FA Verification */}
            {challengeId ? (
              <Box component="form" onSubmit={handleVerifyOtp} noValidate>
                <Stack spacing={2}>
                  <Typography variant="body2" color="text.secondary">
                    Enter the 6-digit verification code sent to <strong>{maskedEmail}</strong>.
                  </Typography>
                  <TextField
                    fullWidth
                    label="6-Digit Verification Code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    disabled={loading}
                    autoFocus
                    slotProps={{
                      htmlInput: {
                        inputMode: "numeric",
                        pattern: "[0-9]*",
                        maxLength: 6,
                        style: { textAlign: "center", letterSpacing: "0.35em", fontWeight: 700 },
                      },
                    }}
                  />
                  <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    disabled={loading}
                    sx={{ minHeight: 44, fontWeight: 700 }}
                  >
                    {loading ? <CircularProgress size={22} color="inherit" /> : "Verify & Sign In"}
                  </Button>
                  <Button
                    type="button"
                    variant="text"
                    size="small"
                    disabled={loading}
                    onClick={() => {
                      setChallengeId(null);
                      setOtpCode("");
                      setInfo("");
                      setError("");
                    }}
                  >
                    Back to Sign In
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box component="form" onSubmit={handleLogin} noValidate>
                <Stack spacing={2}>
                  <TextField
                    fullWidth
                    label="Email or Username"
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
                    {loading ? (
                      <CircularProgress size={22} color="inherit" />
                    ) : (
                      "Continue with Password + 2FA"
                    )}
                  </Button>
                  <Box sx={{ textAlign: "center" }}>
                    <Link component={RouterLink} to="/forgot-password" variant="body2">
                      Forgot password?
                    </Link>
                  </Box>
                </Stack>
              </Box>
            )}
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
