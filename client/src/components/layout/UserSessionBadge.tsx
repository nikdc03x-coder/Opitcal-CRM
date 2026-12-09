import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { Box, Chip, Divider, Popover, Stack, Typography, alpha } from "@mui/material";
import KeyboardArrowDownOutlined from "@mui/icons-material/KeyboardArrowDownOutlined";
import LogoutOutlined from "@mui/icons-material/LogoutOutlined";
import VerifiedUserOutlined from "@mui/icons-material/VerifiedUserOutlined";
import type { Admin } from "../../models/auth";

interface UserSessionBadgeProps {
  admin: Admin | null;
  signingOut: boolean;
  onSignOut: () => void;
}

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "A";
  const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export default function UserSessionBadge({ admin, signingOut, onSignOut }: UserSessionBadgeProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLDivElement | null>(null);
  const open = Boolean(anchorEl);

  const displayName = admin?.name?.trim() || admin?.username?.trim() || "Admin";
  const email = admin?.email?.trim() || "";
  const roleLabel = admin?.role?.trim() || admin?.accessLevel?.trim() || "Authorized Admin";
  const initials = getInitials(displayName);

  const handleToggle = (event: MouseEvent<HTMLDivElement>) => {
    setAnchorEl((prev) => (prev ? null : event.currentTarget));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setAnchorEl((prev) => (prev ? null : event.currentTarget));
    }
  };

  const handleClose = () => setAnchorEl(null);

  return (
    <>
      <Box
        component="div"
        role="button"
        tabIndex={0}
        aria-label="Active user session"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        sx={(theme) => ({
          display: "inline-flex",
          alignItems: "center",
          gap: 1,
          pl: 0.75,
          pr: 1.25,
          py: 0.5,
          borderRadius: 999,
          border: "1px solid",
          borderColor: open ? "primary.main" : "divider",
          bgcolor: open
            ? alpha(theme.palette.primary.main, 0.08)
            : theme.palette.mode === "dark"
              ? alpha("#ffffff", 0.04)
              : alpha("#0f172a", 0.025),
          cursor: "pointer",
          userSelect: "none",
          minWidth: 0,
          maxWidth: { xs: 175, sm: 260, md: 300 },
          transition:
            "border-color 180ms ease, background-color 180ms ease, transform 150ms ease, box-shadow 180ms ease",
          "&:hover": {
            borderColor: "primary.main",
            bgcolor: alpha(theme.palette.primary.main, 0.06),
            boxShadow: `0 2px 10px ${alpha(theme.palette.primary.main, 0.14)}`,
          },
          "&:active": {
            transform: "scale(0.985)",
          },
          "&:focus-visible": {
            outline: `2px solid ${theme.palette.primary.main}`,
            outlineOffset: 2,
          },
        })}
      >
        {/* Initials avatar with live green active dot */}
        <Box sx={{ position: "relative", flexShrink: 0 }}>
          <Box
            sx={(theme) => ({
              width: 30,
              height: 30,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "0.72rem",
              fontWeight: 800,
              letterSpacing: "0.02em",
              color: "#fff",
              background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, #0284c7 100%)`,
            })}
          >
            {initials}
          </Box>
          <Box
            sx={(theme) => ({
              position: "absolute",
              right: -1,
              bottom: -1,
              width: 9,
              height: 9,
              borderRadius: "50%",
              bgcolor: "#10B981",
              border: `2px solid ${theme.palette.background.paper}`,
            })}
          />
        </Box>

        {/* Name & Email */}
        <Box sx={{ minWidth: 0, textAlign: "left", lineHeight: 1.15 }}>
          <Typography
            variant="body2"
            noWrap
            sx={{
              fontWeight: 700,
              fontSize: "0.78rem",
              lineHeight: 1.2,
              color: "text.primary",
            }}
          >
            {displayName}
          </Typography>
          {email && (
            <Typography
              variant="caption"
              noWrap
              sx={{
                display: { xs: "none", sm: "block" },
                fontSize: "0.68rem",
                lineHeight: 1.2,
                color: "text.secondary",
              }}
            >
              {email}
            </Typography>
          )}
        </Box>

        <KeyboardArrowDownOutlined
          sx={{
            fontSize: 16,
            color: "text.secondary",
            flexShrink: 0,
            transition: "transform 180ms ease",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
          }}
        />
      </Box>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            elevation: 0,
            sx: (theme) => ({
              mt: 1,
              width: 280,
              maxWidth: "calc(100vw - 24px)",
              borderRadius: 2.5,
              border: "1px solid",
              borderColor: "divider",
              boxShadow:
                theme.palette.mode === "dark"
                  ? "0 12px 32px rgba(0, 0, 0, 0.45)"
                  : "0 12px 32px rgba(15, 23, 42, 0.12)",
              overflow: "hidden",
            }),
          },
        }}
      >
        <Box sx={{ p: 2 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
            <Box sx={{ position: "relative", flexShrink: 0 }}>
              <Box
                sx={(theme) => ({
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.88rem",
                  fontWeight: 800,
                  color: "#fff",
                  background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, #0284c7 100%)`,
                })}
              >
                {initials}
              </Box>
              <Box
                sx={(theme) => ({
                  position: "absolute",
                  right: 0,
                  bottom: 0,
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  bgcolor: "#10B981",
                  border: `2px solid ${theme.palette.background.paper}`,
                })}
              />
            </Box>

            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                {displayName}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", wordBreak: "break-all", lineHeight: 1.3, mt: 0.25 }}
              >
                {email || "Signed in via session"}
              </Typography>
            </Box>
          </Stack>

          <Stack
            direction="row"
            spacing={1}
            sx={{ mt: 1.5, alignItems: "center", flexWrap: "wrap" }}
          >
            <Chip
              size="small"
              icon={<VerifiedUserOutlined sx={{ fontSize: 14 }} />}
              label={roleLabel}
              sx={(theme) => ({
                height: 24,
                fontSize: "0.7rem",
                fontWeight: 700,
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                color: "primary.main",
                "& .MuiChip-icon": { color: "primary.main" },
              })}
            />
            <Chip
              size="small"
              label="Active"
              sx={{
                height: 24,
                fontSize: "0.7rem",
                fontWeight: 700,
                bgcolor: "rgba(16, 185, 129, 0.12)",
                color: "#059669",
              }}
            />
          </Stack>
        </Box>

        <Divider />

        <Box sx={{ p: 1 }}>
          <Box
            component="div"
            role="button"
            tabIndex={signingOut ? -1 : 0}
            aria-disabled={signingOut}
            onClick={() => {
              if (signingOut) return;
              handleClose();
              onSignOut();
            }}
            onKeyDown={(e) => {
              if (signingOut) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleClose();
                onSignOut();
              }
            }}
            sx={(theme) => ({
              display: "flex",
              alignItems: "center",
              gap: 1.25,
              px: 1.5,
              py: 1,
              borderRadius: 1.75,
              cursor: signingOut ? "default" : "pointer",
              opacity: signingOut ? 0.6 : 1,
              color: "error.main",
              fontWeight: 600,
              fontSize: "0.84rem",
              transition: "background-color 150ms ease",
              "&:hover": {
                bgcolor: alpha(theme.palette.error.main, 0.08),
              },
            })}
          >
            <LogoutOutlined sx={{ fontSize: 18 }} />
            <span>{signingOut ? "Signing out..." : "Sign out"}</span>
          </Box>
        </Box>
      </Popover>
    </>
  );
}
