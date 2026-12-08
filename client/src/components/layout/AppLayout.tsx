import { useState } from "react";

import {
  AppBar,
  Alert,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Toolbar,
  Typography,
  Tooltip,
  useMediaQuery,
  useTheme,
} from "@mui/material";

import DashboardOutlined from "@mui/icons-material/DashboardOutlined";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import PersonAddAltOutlined from "@mui/icons-material/PersonAddAltOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import ChevronLeftOutlined from "@mui/icons-material/ChevronLeftOutlined";
import ChevronRightOutlined from "@mui/icons-material/ChevronRightOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import brandLogo from "../../assets/ho-crm-logo.png";
import DeleteOutline from "@mui/icons-material/DeleteOutlined";

// Icons for order tracking and business analytics.
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import AnalyticsOutlined from "@mui/icons-material/AnalyticsOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import DarkModeOutlined from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlined from "@mui/icons-material/LightModeOutlined";
import { useColorMode } from "../../theme/colorMode";
import { logoutAdmin } from "../../services/authApi";
import type { AdminOutletContext } from "../../app/RequireAdmin";
import NetworkStatusBanner from "./NetworkStatusBanner";
import PwaInstallBanner from "./PwaInstallBanner";
import UserSessionBadge from "./UserSessionBadge";

import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from "react-router";

const drawerWidth = 250;

// Keep all workspace navigation in one place, ordered by daily shop workflow.
const navigation = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: <DashboardOutlined />,
  },
  {
    label: "Customers",
    path: "/customers",
    icon: <PeopleOutlined />,
  },
  {
    label: "Add Customer",
    path: "/customers/new",
    icon: <PersonAddAltOutlined />,
  },
  {
    label: "Order Tracking",
    path: "/orders",
    icon: <LocalShippingOutlined />,
  },
  {
    label: "Business Analytics",
    path: "/analytics",
    icon: <AnalyticsOutlined />,
  },
  {
    label: "Eye Checkup Reminders",
    path: "/reminders",
    icon: <WhatsAppIcon />,
  },
  { label: "Product Catalog", path: "/admin/catalog", icon: <Inventory2Outlined /> },
  { label: "Trash", path: "/trash", icon: <DeleteOutline /> },
  { label: "Settings", path: "/settings", icon: <SettingsOutlined /> },
];

// Display the current page name in the top bar.
function getPageTitle(path: string): string {
  if (path === "/settings") return "Settings";
  if (path === "/trash") return "Trash";
  if (path === "/dashboard") {
    return "Dashboard";
  }

  if (path === "/customers") {
    return "Customers";
  }

  if (path === "/customers/new") {
    return "Add Customer";
  }

  if (path === "/orders") {
    return "Order Tracking";
  }

  if (path === "/reminders") {
    return "Eye Checkup Reminders";
  }

  if (path === "/analytics") {
    return "Business Analytics";
  }

  if (path === "/admin/catalog") {
    return "Product Catalog";
  }

  if (path.startsWith("/customers/") && path.endsWith("/edit")) {
    return "Edit Customer";
  }

  if (path.startsWith("/customers/")) {
    return "Customer Details";
  }

  return "Optical CRM";
}

export default function AppLayout() {
  const outletContext = useOutletContext<AdminOutletContext | undefined>();
  const admin = outletContext?.admin ?? null;
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [authError, setAuthError] = useState("");
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setAuthError("");
    try {
      await logoutAdmin();
      navigate("/login", { replace: true });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Unable to sign out. Try again.");
    } finally {
      setSigningOut(false);
    }
  }
  const theme = useTheme();
  const { mode, toggleColorMode } = useColorMode();

  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const isSmallLaptop = useMediaQuery(theme.breakpoints.between("md", "lg"));
  const [collapsed, setCollapsed] = useState<boolean | null>(null);
  const compact = !isMobile && (collapsed ?? isSmallLaptop);
  const navigationWidth = compact ? 72 : drawerWidth;

  const [mobileOpen, setMobileOpen] = useState(false);

  const location = useLocation();

  const pageTitle = getPageTitle(location.pathname);

  // Desktop and mobile share the same navigation.
  const sidebar = (
    <Box
      sx={{
        height: "100%",
        bgcolor: "background.paper",
      }}
    >
      {/* CRM logo and name */}
      <Toolbar sx={{ gap: 1.5, px: { xs: 2 }, justifyContent: compact ? "center" : "flex-start" }}>
        <Box
          component="img"
          src={brandLogo}
          alt="Harshu Opticals CRM"
          sx={{
            width: 32,
            height: 32,
            borderRadius: 1.5,
            objectFit: "contain",
            flexShrink: 0,
          }}
        />

        {!compact && (
          <Typography variant="h6" sx={{ fontWeight: 700, flex: 1 }}>
            Optical CRM
          </Typography>
        )}
        {isMobile && (
          <IconButton aria-label="Close navigation" onClick={() => setMobileOpen(false)}>
            <CloseOutlined />
          </IconButton>
        )}
      </Toolbar>

      <Divider />

      {/* Workspace heading */}
      <Typography
        variant="overline"
        color="text.secondary"
        sx={{
          px: 3,
          pt: 3,
          display: "block",
          ...(compact
            ? { px: 0, pt: 2, height: 16, overflow: "hidden", visibility: "hidden" }
            : {}),
        }}
      >
        Workspace
      </Typography>

      {/* Workspace navigation */}
      <List sx={{ px: 1.5 }}>
        {navigation.map((item) => (
          <Tooltip key={item.path} title={compact ? item.label : ""} placement="right" arrow>
            <ListItemButton
              component={NavLink}
              to={item.path}
              aria-label={item.label}
              selected={
                location.pathname === item.path ||
                (item.path === "/customers" &&
                  location.pathname.startsWith("/customers/") &&
                  location.pathname !== "/customers/new")
              }
              end
              onClick={() => {
                setMobileOpen(false);
              }}
              sx={{
                borderRadius: 2,
                mb: 0.5,
                minHeight: 44,
                px: compact ? 1 : 2,
                justifyContent: compact ? "center" : "flex-start",

                // Highlight the currently selected page.
                "&.active, &.Mui-selected": {
                  bgcolor: "primary.main",
                  color: (theme) =>
                    theme.palette.mode === "dark" ? "primary.contrastText" : "white",

                  "& .MuiListItemIcon-root": {
                    color: (theme) =>
                      theme.palette.mode === "dark" ? "primary.contrastText" : "white",
                  },
                },

                "&:hover": {
                  bgcolor: "action.hover",
                  "&.active, &.Mui-selected": {
                    bgcolor: "primary.dark",
                    color: (theme) => (theme.palette.mode === "dark" ? "text.primary" : undefined),
                    "& .MuiListItemIcon-root": {
                      color: (theme) =>
                        theme.palette.mode === "dark" ? "text.primary" : undefined,
                    },
                  },
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: compact ? 0 : 40 }}>{item.icon}</ListItemIcon>

              {!compact && <ListItemText primary={item.label} />}
            </ListItemButton>
          </Tooltip>
        ))}
      </List>
    </Box>
  );

  return (
    <Box
      sx={{
        display: "flex",
        minHeight: "100dvh",
        width: "100%",
      }}
    >
      {/* Responsive navigation drawers */}
      {/* Mobile drawer (temporary modal) */}
      <Drawer
        variant="temporary"
        open={isMobile && mobileOpen}
        onClose={() => {
          setMobileOpen(false);
        }}
        ModalProps={{
          // Release the background before MUI restores focus during the exit animation.
          closeAfterTransition: false,
        }}
        sx={{
          display: { xs: "block", md: "none" },
          "& .MuiDrawer-paper": {
            width: drawerWidth,
            maxWidth: "calc(100vw - 32px)",
            overflowX: "hidden",
            boxSizing: "border-box",
          },
        }}
      >
        {sidebar}
      </Drawer>

      {/* Desktop permanent sidebar (non-modal) */}
      <Drawer
        variant="permanent"
        open
        sx={{
          display: { xs: "none", md: "block" },
          width: navigationWidth,
          flexShrink: 0,
          "& .MuiDrawer-paper": {
            width: navigationWidth,
            boxSizing: "border-box",
            overflowX: "hidden",
          },
        }}
      >
        {sidebar}
      </Drawer>

      {/* Main application content */}
      <Box
        sx={{
          flexGrow: 1,
          minWidth: 0,
        }}
      >
        {/* Top navigation bar */}
        <AppBar
          position="sticky"
          color="inherit"
          elevation={0}
          sx={{
            bgcolor: "background.paper",
            borderBottom: 1,
            borderColor: "divider",
            pt: "env(safe-area-inset-top)",
          }}
        >
          <Toolbar sx={{ gap: { xs: 0.75, sm: 2 }, px: { xs: 1, sm: 2 }, minWidth: 0 }}>
            <IconButton
              aria-label={
                isMobile ? "Open navigation" : compact ? "Expand navigation" : "Collapse navigation"
              }
              aria-expanded={isMobile ? mobileOpen : !compact}
              sx={{ width: 44, height: 44 }}
              onClick={() => {
                if (isMobile) {
                  setMobileOpen(true);
                } else {
                  setCollapsed(!compact);
                }
              }}
            >
              {isMobile ? (
                <MenuIcon />
              ) : compact ? (
                <ChevronRightOutlined />
              ) : (
                <ChevronLeftOutlined />
              )}
            </IconButton>

            {/* Current page title */}
            <Typography
              variant="h6"
              sx={{
                flexGrow: 1,
                minWidth: 0,
                fontSize: { xs: "0.95rem", sm: "1.15rem" },
                overflowWrap: "anywhere",
              }}
            >
              {pageTitle}
            </Typography>

            {/* Dark Mode Toggle */}
            <Tooltip
              title={
                mode === "dark"
                  ? "Switch to Light Mode (Ctrl+Shift+D)"
                  : "Switch to Dark Mode (Ctrl+Shift+D)"
              }
            >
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
                  bgcolor: "action.hover",
                }}
              >
                {mode === "dark" ? (
                  <LightModeOutlined fontSize="small" sx={{ color: "#FBBF24" }} />
                ) : (
                  <DarkModeOutlined fontSize="small" />
                )}
              </IconButton>
            </Tooltip>

            <UserSessionBadge
              admin={admin}
              signingOut={signingOut}
              onSignOut={() => void signOut()}
            />
          </Toolbar>
        </AppBar>

        <NetworkStatusBanner />
        <PwaInstallBanner />

        {/* React Router displays the selected page here. */}
        <Box
          component="main"
          id="main-content"
          sx={{
            width: "100%",
            minWidth: 0,
            maxWidth: 1600,
            mx: "auto",
            p: {
              xs: 1.5,
              sm: 2.5,
              lg: 4,
            },
            pb: {
              xs: "calc(84px + env(safe-area-inset-bottom))",
              md: 4,
            },
          }}
        >
          {authError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {authError}
            </Alert>
          )}
          <Outlet context={{ admin } satisfies AdminOutletContext} />
        </Box>

        {/* Thumb-friendly Mobile Bottom Navigation Bar */}
        {isMobile && (
          <Paper
            elevation={6}
            sx={{
              position: "fixed",
              bottom: 0,
              left: 0,
              right: 0,
              zIndex: (t) => t.zIndex.appBar,
              borderTop: 1,
              borderColor: "divider",
              pb: "env(safe-area-inset-bottom)",
            }}
          >
            <BottomNavigation
              showLabels
              value={
                location.pathname === "/dashboard"
                  ? "/dashboard"
                  : location.pathname === "/customers/new"
                    ? "/customers/new"
                    : location.pathname.startsWith("/customers")
                      ? "/customers"
                      : location.pathname === "/analytics"
                        ? "/analytics"
                        : "more"
              }
              onChange={(_, next: string) => {
                if (next === "more") {
                  setMobileOpen(true);
                } else {
                  navigate(next);
                }
              }}
              sx={{
                height: 60,
                bgcolor: "background.paper",
                "& .MuiBottomNavigationAction-root": {
                  minWidth: 56,
                  px: 0.5,
                },
              }}
            >
              <BottomNavigationAction
                label="Home"
                value="/dashboard"
                icon={<DashboardOutlined />}
              />
              <BottomNavigationAction
                label="Customers"
                value="/customers"
                icon={<PeopleOutlined />}
              />
              <BottomNavigationAction
                label="Add"
                value="/customers/new"
                icon={<PersonAddAltOutlined />}
              />
              <BottomNavigationAction
                label="Analytics"
                value="/analytics"
                icon={<AnalyticsOutlined />}
              />
              <BottomNavigationAction label="More" value="more" icon={<MenuIcon />} />
            </BottomNavigation>
          </Paper>
        )}
      </Box>
    </Box>
  );
}
