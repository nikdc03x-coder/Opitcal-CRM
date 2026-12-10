/**
 * Optical CRM — Dashboard
 *
 * Ultra-clean, modern, mobile-first starting page for Harshu Chasma Ghar.
 * Wired strictly to existing analytics & reminders APIs with zero backend changes.
 */

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useOutletContext } from "react-router";

import {
  Box,
  Button,
  Grid,
  IconButton,
  InputAdornment,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from "@mui/material";

import SearchOutlined from "@mui/icons-material/SearchOutlined";
import PersonAddAltOutlined from "@mui/icons-material/PersonAddAltOutlined";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import AssessmentOutlined from "@mui/icons-material/AssessmentOutlined";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import Inventory2Outlined from "@mui/icons-material/Inventory2Outlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import ArrowOutwardOutlined from "@mui/icons-material/ArrowOutwardOutlined";
import TodayOutlined from "@mui/icons-material/TodayOutlined";
import CalendarMonthOutlined from "@mui/icons-material/CalendarMonthOutlined";
import NotificationsActiveOutlined from "@mui/icons-material/NotificationsActiveOutlined";
import PieChartOutlineOutlined from "@mui/icons-material/PieChartOutlineOutlined";
import BarChartOutlined from "@mui/icons-material/BarChartOutlined";
import ShowChartOutlined from "@mui/icons-material/ShowChartOutlined";
import RefreshOutlined from "@mui/icons-material/RefreshOutlined";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";

import brandLogo from "../assets/ho-crm-logo.png";
import type { AdminOutletContext } from "../app/RequireAdmin";
import type { AnalyticsOverview } from "../models/analytics";
import { analyticsUrl, getAnalytics } from "../services/analyticsApi";
import { fetchReminderDashboard, type ReminderDashboardData } from "../services/reminderApi";
import { fetchSwr, getSwrData } from "../services/swrCache";
import {
  analyticsCount,
  analyticsMoney,
  compactRupee,
  formatTrendLabel,
  sliceColor,
} from "../utils/analytics";
import { todayInIndia } from "../utils/dates";

type PeriodKey = "week" | "month" | "year";
type ChartType = "pie" | "bar" | "line";

// ------------------------------------------------------------------
// COMPACT KPI CARD
// ------------------------------------------------------------------

interface KpiCardProps {
  label: string;
  value: string;
  sublabel: string;
  icon: ReactNode;
  accent: string;
  loading?: boolean;
  to?: string;
}

function KpiCard({ label, value, sublabel, icon, accent, loading, to }: KpiCardProps) {
  const interactive = Boolean(to);

  return (
    <Box
      component={to ? Link : "div"}
      to={to}
      sx={(theme) => ({
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        p: { xs: 1.75, sm: 2.25 },
        height: "100%",
        borderRadius: 3,
        textDecoration: "none",
        color: "inherit",
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        transition: "border-color 180ms ease, transform 160ms ease, box-shadow 180ms ease",
        ...(interactive && {
          cursor: "pointer",
          "&:hover": {
            borderColor: accent,
            transform: "translateY(-2px)",
            boxShadow:
              theme.palette.mode === "dark"
                ? `0 8px 22px -6px rgba(0, 0, 0, 0.45)`
                : `0 8px 22px -6px ${alpha(accent, 0.18)}`,
          },
        }),
      })}
    >
      <Stack
        direction="row"
        sx={{ alignItems: "center", justifyContent: "space-between", mb: 1.5 }}
      >
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontWeight: 600, fontSize: "0.75rem", letterSpacing: "0.01em" }}
        >
          {label}
        </Typography>
        <Box
          sx={{
            width: 32,
            height: 32,
            borderRadius: 2,
            bgcolor: alpha(accent, 0.12),
            color: accent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {icon}
        </Box>
      </Stack>

      {loading ? (
        <Stack spacing={0.75}>
          <Skeleton variant="rounded" width="65%" height={28} />
          <Skeleton variant="text" width="45%" height={18} />
        </Stack>
      ) : (
        <Box>
          <Typography
            variant="h5"
            noWrap
            sx={{
              fontWeight: 800,
              fontSize: { xs: "1.25rem", sm: "1.45rem" },
              letterSpacing: "-0.02em",
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.2,
            }}
          >
            {value}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            noWrap
            sx={{ display: "block", mt: 0.4, fontSize: "0.73rem", fontWeight: 500 }}
          >
            {sublabel}
          </Typography>
        </Box>
      )}
    </Box>
  );
}

// ------------------------------------------------------------------
// SLEEK QUICK-ACCESS ICON TILE
// ------------------------------------------------------------------

interface QuickTileProps {
  label: string;
  to: string;
  icon: ReactNode;
  accent: string;
}

function QuickTile({ label, to, icon, accent }: QuickTileProps) {
  return (
    <Box
      component={Link}
      to={to}
      sx={(theme) => ({
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 1.25,
        p: { xs: 1.5, sm: 1.75 },
        borderRadius: 2.75,
        textDecoration: "none",
        color: "text.primary",
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        transition:
          "border-color 180ms ease, background-color 180ms ease, transform 150ms ease, box-shadow 180ms ease",
        "&:hover": {
          borderColor: accent,
          bgcolor: theme.palette.mode === "dark" ? alpha(accent, 0.08) : alpha(accent, 0.035),
          transform: "translateY(-2px)",
          boxShadow: `0 6px 18px -6px ${alpha(accent, 0.22)}`,
          "& .tile-arrow": {
            opacity: 1,
            transform: "translate(1px, -1px)",
          },
        },
        "&:active": {
          transform: "scale(0.985)",
        },
      })}
    >
      <Stack
        direction="row"
        sx={{ width: "100%", justifyContent: "space-between", alignItems: "center" }}
      >
        <Box
          sx={{
            width: 38,
            height: 38,
            borderRadius: 2,
            bgcolor: alpha(accent, 0.12),
            color: accent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {icon}
        </Box>
        <ArrowOutwardOutlined
          className="tile-arrow"
          sx={{
            fontSize: 15,
            color: accent,
            opacity: 0.35,
            transition: "opacity 160ms ease, transform 160ms ease",
          }}
        />
      </Stack>

      <Typography
        variant="body2"
        noWrap
        sx={{ fontWeight: 700, fontSize: "0.84rem", width: "100%" }}
      >
        {label}
      </Typography>
    </Box>
  );
}

// ------------------------------------------------------------------
// MAIN DASHBOARD PAGE
// ------------------------------------------------------------------

const QUICK_TILES: QuickTileProps[] = [
  {
    label: "Customers",
    to: "/customers",
    icon: <PeopleOutlined fontSize="small" />,
    accent: "#2563EB",
  },
  {
    label: "Add Rx / Client",
    to: "/customers/new",
    icon: <PersonAddAltOutlined fontSize="small" />,
    accent: "#0284C7",
  },
  {
    label: "Orders",
    to: "/orders",
    icon: <LocalShippingOutlined fontSize="small" />,
    accent: "#7C3AED",
  },
  {
    label: "Checkup Reminders",
    to: "/reminders",
    icon: <WhatsAppIcon fontSize="small" />,
    accent: "#059669",
  },
  {
    label: "Catalog",
    to: "/admin/catalog",
    icon: <Inventory2Outlined fontSize="small" />,
    accent: "#D97706",
  },
  {
    label: "Analytics",
    to: "/analytics",
    icon: <AssessmentOutlined fontSize="small" />,
    accent: "#0D9488",
  },
];

export default function DashboardPage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const outletContext = useOutletContext<AdminOutletContext | undefined>();
  const admin = outletContext?.admin ?? null;

  const today = useMemo(() => todayInIndia(), []);
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [chartType, setChartType] = useState<ChartType>("pie");
  const [refreshTick, setRefreshTick] = useState(0);

  const todayUrl = useMemo(
    () => analyticsUrl("overview", { period: "date", date: today, top: "5" }),
    [today],
  );
  const monthUrl = useMemo(
    () =>
      analyticsUrl("overview", {
        period: "selectedMonth",
        month: currentMonth,
        trendGrain: "weekly",
        top: "5",
      }),
    [currentMonth],
  );
  const selectedPeriodUrl = useMemo(() => {
    const params =
      period === "week"
        ? { period: "week", trendGrain: "daily", top: "5" }
        : period === "year"
          ? { period: "selectedYear", year: currentYear, trendGrain: "monthly", top: "5" }
          : { period: "selectedMonth", month: currentMonth, trendGrain: "weekly", top: "5" };
    return analyticsUrl("overview", params);
  }, [period, currentMonth, currentYear]);

  // KPI state (Today + Month + Due Reminders), seeded from in-memory SWR cache for instant tab switches
  const [todayData, setTodayData] = useState<AnalyticsOverview | null>(
    () => getSwrData<AnalyticsOverview>(`analytics:${todayUrl}`)?.data ?? null,
  );
  const [monthData, setMonthData] = useState<AnalyticsOverview | null>(
    () => getSwrData<AnalyticsOverview>(`analytics:${monthUrl}`)?.data ?? null,
  );
  const [dueReminders, setDueReminders] = useState<number | null>(
    () => getSwrData<ReminderDashboardData>("reminders:dashboard")?.data?.stats?.due ?? null,
  );
  const [kpiLoading, setKpiLoading] = useState(
    () =>
      !getSwrData<AnalyticsOverview>(`analytics:${todayUrl}`) ||
      !getSwrData<AnalyticsOverview>(`analytics:${monthUrl}`),
  );

  // Selected period analytics state
  const [fetchedChartOverview, setFetchedChartOverview] = useState<AnalyticsOverview | null>(
    () => getSwrData<AnalyticsOverview>(`analytics:${selectedPeriodUrl}`)?.data ?? null,
  );
  const [fetchedChartLoading, setFetchedChartLoading] = useState(
    () => !getSwrData<AnalyticsOverview>(`analytics:${selectedPeriodUrl}`),
  );

  const usingMonthCache = period === "month" && monthData !== null && refreshTick === 0;
  const chartOverview = usingMonthCache
    ? monthData
    : (fetchedChartOverview ??
      getSwrData<AnalyticsOverview>(`analytics:${selectedPeriodUrl}`)?.data ??
      null);
  const chartLoading = usingMonthCache ? false : !chartOverview && fetchedChartLoading;

  function handleRefresh() {
    setKpiLoading(true);
    setFetchedChartLoading(true);
    setRefreshTick((v) => v + 1);
  }

  function selectPeriod(next: PeriodKey) {
    if (next !== period) {
      const nextParams =
        next === "week"
          ? { period: "week", trendGrain: "daily", top: "5" }
          : next === "year"
            ? { period: "selectedYear", year: currentYear, trendGrain: "monthly", top: "5" }
            : { period: "selectedMonth", month: currentMonth, trendGrain: "weekly", top: "5" };
      const nextUrl = analyticsUrl("overview", nextParams);
      const cached = getSwrData<AnalyticsOverview>(`analytics:${nextUrl}`);
      if (cached) {
        setFetchedChartOverview(cached.data);
        setFetchedChartLoading(false);
      } else {
        setFetchedChartLoading(true);
      }
      setPeriod(next);
    }
  }

  // Fetch core KPI metrics in parallel with shared SWR deduplication (StrictMode-safe)
  useEffect(() => {
    let active = true;
    const force = refreshTick > 0;

    Promise.allSettled([
      fetchSwr(`analytics:${todayUrl}`, () => getAnalytics<AnalyticsOverview>(todayUrl), {
        ttlMs: 25_000,
        force,
      }),
      fetchSwr(`analytics:${monthUrl}`, () => getAnalytics<AnalyticsOverview>(monthUrl), {
        ttlMs: 25_000,
        force,
      }),
      fetchSwr("reminders:dashboard", () => fetchReminderDashboard(), {
        ttlMs: 20_000,
        force,
      }),
    ]).then(([todayRes, monthRes, reminderRes]) => {
      if (!active) return;
      if (todayRes.status === "fulfilled") setTodayData(todayRes.value);
      if (monthRes.status === "fulfilled") setMonthData(monthRes.value);
      if (reminderRes.status === "fulfilled") {
        setDueReminders(reminderRes.value.stats?.due ?? 0);
      }
      setKpiLoading(false);
    });

    return () => {
      active = false;
    };
  }, [todayUrl, monthUrl, refreshTick]);

  // Fetch analytics chart data for selected period (reusing monthUrl SWR entry when period=month)
  useEffect(() => {
    if (period === "month" && monthData && refreshTick === 0) {
      return;
    }

    let active = true;
    const force = refreshTick > 0;
    const cached = !force ? getSwrData<AnalyticsOverview>(`analytics:${selectedPeriodUrl}`) : null;
    if (cached?.fresh) {
      return;
    }

    fetchSwr(
      `analytics:${selectedPeriodUrl}`,
      () => getAnalytics<AnalyticsOverview>(selectedPeriodUrl),
      { ttlMs: 25_000, force },
    )
      .then((data) => {
        if (active) {
          setFetchedChartOverview(data);
        }
      })
      .catch(() => {
        // Keep previous data or empty state cleanly without noisy banners
      })
      .finally(() => {
        if (active) setFetchedChartLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period, selectedPeriodUrl, monthData, refreshTick]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = search.trim();
    if (!value) {
      navigate("/customers");
      return;
    }
    navigate(`/customers?search=${encodeURIComponent(value)}`);
  }

  const mixItems = useMemo(() => {
    if (!chartOverview?.mix) return [];
    return chartOverview.mix
      .filter((item) => item.purchases > 0)
      .map((item, idx) => ({
        name: item.name,
        count: item.purchases,
        share: item.share,
        color: sliceColor(idx),
      }));
  }, [chartOverview]);

  const trendItems = useMemo(() => {
    if (!chartOverview?.trend) return [];
    return chartOverview.trend.map((pt, idx) => ({
      label: formatTrendLabel(pt.label, true),
      fullLabel: formatTrendLabel(pt.label, false),
      revenue: Number(pt.value) || 0,
      orders: pt.purchases,
      color: sliceColor(idx),
    }));
  }, [chartOverview]);

  const activeUserName = admin?.username?.trim() || "Admin";
  const activeUserEmail = admin?.email?.trim() || "";

  const isDark = theme.palette.mode === "dark";
  const tooltipTextColor = isDark ? "#FFFFFF" : "#000000";
  const tooltipBgColor = isDark ? "#0F172A" : "#FFFFFF";
  const chartTooltipStyles = {
    contentStyle: {
      borderRadius: 10,
      border: `1px solid ${theme.palette.divider}`,
      backgroundColor: tooltipBgColor,
      color: tooltipTextColor,
      fontSize: 12,
      boxShadow: isDark ? "0 8px 24px rgba(0, 0, 0, 0.55)" : "0 8px 24px rgba(15, 23, 42, 0.12)",
    },
    itemStyle: {
      color: tooltipTextColor,
      fontWeight: 600,
    },
    labelStyle: {
      color: tooltipTextColor,
      fontWeight: 700,
      marginBottom: 4,
    },
  };

  return (
    <Box sx={{ maxWidth: 1240, mx: "auto", pb: 5, minWidth: 0, overflowX: "clip" }}>
      <Stack spacing={3}>
        {/* ------------------------------------------
            COMPACT TOP HERO STRIP & INLINE SEARCH
        ------------------------------------------ */}
        <Stack spacing={2}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1.5}
            sx={{
              alignItems: { xs: "flex-start", sm: "center" },
              justifyContent: "space-between",
            }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", minWidth: 0 }}>
              <Box
                component="img"
                src={brandLogo}
                alt="Harshu Chasma Ghar"
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: 2,
                  objectFit: "contain",
                  flexShrink: 0,
                }}
              />
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h5"
                  noWrap
                  sx={{
                    fontWeight: 800,
                    fontSize: { xs: "1.2rem", sm: "1.4rem" },
                    letterSpacing: "-0.025em",
                    lineHeight: 1.2,
                  }}
                >
                  Harshu Chasma Ghar
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ display: "block", fontSize: "0.76rem", mt: 0.25 }}
                >
                  Signed in as <strong>{activeUserName}</strong>
                  {activeUserEmail ? ` · ${activeUserEmail}` : ""}
                </Typography>
              </Box>
            </Stack>

            <Stack
              direction="row"
              spacing={1}
              sx={{ width: { xs: "100%", sm: "auto" }, alignItems: "center" }}
            >
              <Button
                component={Link}
                to="/customers/new"
                variant="contained"
                startIcon={<PersonAddAltOutlined />}
                sx={{
                  flex: { xs: 1, sm: "none" },
                  borderRadius: 2.25,
                  fontWeight: 700,
                  textTransform: "none",
                  px: 2.25,
                  py: 0.9,
                  boxShadow: "none",
                  transition: "transform 150ms ease, box-shadow 180ms ease",
                  "&:hover": {
                    boxShadow: "0 6px 16px -4px rgba(37, 99, 235, 0.35)",
                  },
                }}
              >
                Add Customer / Rx
              </Button>
              <Tooltip title="Refresh metrics">
                <IconButton
                  onClick={handleRefresh}
                  aria-label="Refresh dashboard metrics"
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: 2.25,
                    border: "1px solid",
                    borderColor: "divider",
                    bgcolor: "background.paper",
                    transition: "border-color 150ms ease",
                    "&:hover": { borderColor: "primary.main" },
                  }}
                >
                  <RefreshOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
          </Stack>

          {/* Compact single-line quick search */}
          <Box component="form" onSubmit={handleSearch}>
            <Stack direction="row" spacing={1}>
              <TextField
                fullWidth
                size="small"
                autoComplete="off"
                placeholder="Search customer by name or 10-digit mobile..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchOutlined fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    borderRadius: 2.5,
                    bgcolor: "background.paper",
                    transition: "box-shadow 180ms ease",
                    "&.Mui-focused": {
                      boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.12)}`,
                    },
                  },
                }}
              />
              <Button
                type="submit"
                variant="outlined"
                sx={{
                  borderRadius: 2.5,
                  textTransform: "none",
                  fontWeight: 700,
                  px: { xs: 2, sm: 3 },
                  flexShrink: 0,
                  borderColor: "divider",
                  color: "text.primary",
                  bgcolor: "background.paper",
                  "&:hover": {
                    borderColor: "primary.main",
                    color: "primary.main",
                  },
                }}
              >
                Search
              </Button>
            </Stack>
          </Box>
        </Stack>

        {/* ------------------------------------------
            CLEAN KPI SUMMARY ROW
        ------------------------------------------ */}
        <Grid container spacing={2}>
          <Grid size={{ xs: 6, lg: 3 }}>
            <KpiCard
              label="Today's Sales"
              value={todayData ? analyticsMoney(todayData.summary.value) : "₹0"}
              sublabel={
                todayData
                  ? `${analyticsCount(todayData.summary.purchases)} orders · ${analyticsCount(todayData.summary.customers)} clients`
                  : "No orders yet"
              }
              icon={<TodayOutlined fontSize="small" />}
              accent="#2563EB"
              loading={kpiLoading && !todayData}
              to="/analytics"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <KpiCard
              label="Monthly Sales"
              value={monthData ? analyticsMoney(monthData.summary.value) : "₹0"}
              sublabel={
                monthData
                  ? `${analyticsCount(monthData.summary.purchases)} orders this month`
                  : "Current month"
              }
              icon={<CalendarMonthOutlined fontSize="small" />}
              accent="#0D9488"
              loading={kpiLoading && !monthData}
              to="/analytics"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <KpiCard
              label="Monthly Customers"
              value={monthData ? analyticsCount(monthData.summary.customers) : "0"}
              sublabel={
                monthData
                  ? `${analyticsCount(monthData.newCustomers)} new · ${analyticsCount(monthData.repeatCustomers)} repeat`
                  : "Active clients"
              }
              icon={<PeopleOutlined fontSize="small" />}
              accent="#7C3AED"
              loading={kpiLoading && !monthData}
              to="/customers"
            />
          </Grid>

          <Grid size={{ xs: 6, lg: 3 }}>
            <KpiCard
              label="Due Eye Checkups"
              value={dueReminders !== null ? analyticsCount(dueReminders) : "—"}
              sublabel={
                dueReminders && dueReminders > 0 ? "Tap to send reminders" : "All caught up"
              }
              icon={<NotificationsActiveOutlined fontSize="small" />}
              accent="#059669"
              loading={kpiLoading && dueReminders === null}
              to="/reminders?tab=due"
            />
          </Grid>
        </Grid>

        {/* ------------------------------------------
            SLEEK QUICK-ACCESS ICON TILES
        ------------------------------------------ */}
        <Box>
          <Typography
            variant="overline"
            color="text.secondary"
            sx={{ fontWeight: 700, letterSpacing: "0.08em", display: "block", mb: 1.25 }}
          >
            Quick Access
          </Typography>
          <Grid container spacing={1.5}>
            {QUICK_TILES.map((tile) => (
              <Grid key={tile.to} size={{ xs: 6, sm: 4, md: 2 }}>
                <QuickTile {...tile} />
              </Grid>
            ))}
          </Grid>
        </Box>

        {/* ------------------------------------------
            CLEAN ANALYTICS SECTION (EXISTING DATA ONLY)
        ------------------------------------------ */}
        <Box
          sx={{
            p: { xs: 2, sm: 2.75 },
            borderRadius: 3,
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
          }}
        >
          {/* Compact header with Period selector & Chart-type toggle */}
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1.5}
            sx={{
              alignItems: { xs: "flex-start", sm: "center" },
              justifyContent: "space-between",
              mb: 2.25,
            }}
          >
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.25 }}>
                Sales Overview
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {chartOverview?.period?.label || "Revenue & order mix"}
                {chartOverview
                  ? ` · ${analyticsMoney(chartOverview.summary.value)} (${analyticsCount(chartOverview.summary.purchases)} orders)`
                  : ""}
              </Typography>
            </Box>

            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}
            >
              {/* Period selector pills */}
              <Box
                sx={(t) => ({
                  display: "inline-flex",
                  p: 0.4,
                  borderRadius: 2,
                  bgcolor:
                    t.palette.mode === "dark" ? alpha("#ffffff", 0.05) : alpha("#0f172a", 0.045),
                })}
              >
                {(
                  [
                    { key: "week", label: "Week" },
                    { key: "month", label: "Month" },
                    { key: "year", label: "Year" },
                  ] as const
                ).map((item) => {
                  const active = period === item.key;
                  return (
                    <Box
                      key={item.key}
                      component="div"
                      role="button"
                      tabIndex={0}
                      onClick={() => selectPeriod(item.key)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          selectPeriod(item.key);
                        }
                      }}
                      sx={{
                        px: 1.35,
                        py: 0.5,
                        borderRadius: 1.5,
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        userSelect: "none",
                        bgcolor: active ? "background.paper" : "transparent",
                        color: active ? "text.primary" : "text.secondary",
                        boxShadow: active ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
                        transition: "background-color 160ms ease, color 160ms ease",
                      }}
                    >
                      {item.label}
                    </Box>
                  );
                })}
              </Box>

              {/* Chart type toggle (Pie default + Bar + Line) */}
              <Box
                sx={(t) => ({
                  display: "inline-flex",
                  p: 0.4,
                  borderRadius: 2,
                  bgcolor:
                    t.palette.mode === "dark" ? alpha("#ffffff", 0.05) : alpha("#0f172a", 0.045),
                })}
              >
                {(
                  [
                    {
                      key: "pie",
                      label: "Pie",
                      icon: <PieChartOutlineOutlined sx={{ fontSize: 16 }} />,
                    },
                    { key: "bar", label: "Bar", icon: <BarChartOutlined sx={{ fontSize: 16 }} /> },
                    {
                      key: "line",
                      label: "Line",
                      icon: <ShowChartOutlined sx={{ fontSize: 16 }} />,
                    },
                  ] as const
                ).map((item) => {
                  const active = chartType === item.key;
                  return (
                    <Tooltip key={item.key} title={`${item.label} view`}>
                      <Box
                        component="div"
                        role="button"
                        tabIndex={0}
                        aria-label={`${item.label} chart`}
                        onClick={() => setChartType(item.key)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setChartType(item.key);
                          }
                        }}
                        sx={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 0.5,
                          px: 1.1,
                          py: 0.5,
                          borderRadius: 1.5,
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          userSelect: "none",
                          bgcolor: active ? "background.paper" : "transparent",
                          color: active ? "primary.main" : "text.secondary",
                          boxShadow: active ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
                          transition: "background-color 160ms ease, color 160ms ease",
                        }}
                      >
                        {item.icon}
                        <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                          {item.label}
                        </Box>
                      </Box>
                    </Tooltip>
                  );
                })}
              </Box>
            </Stack>
          </Stack>

          {/* Chart Canvas */}
          {chartLoading ? (
            <Skeleton variant="rounded" height={240} sx={{ borderRadius: 2 }} />
          ) : chartType === "pie" ? (
            mixItems.length === 0 ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ py: 6, textAlign: "center" }}
              >
                No order mix data recorded for this period yet.
              </Typography>
            ) : (
              <Grid container spacing={2} sx={{ alignItems: "center" }}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Box sx={{ width: "100%", height: 225 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={mixItems}
                          dataKey="count"
                          nameKey="name"
                          innerRadius={56}
                          outerRadius={88}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {mixItems.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <RechartsTooltip
                          formatter={(val: unknown, name: unknown) => [
                            `${analyticsCount(Number(val ?? 0))} orders`,
                            String(name ?? ""),
                          ]}
                          {...chartTooltipStyles}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <Stack spacing={1.25}>
                    {mixItems.map((item) => (
                      <Stack
                        key={item.name}
                        direction="row"
                        sx={{
                          alignItems: "center",
                          justifyContent: "space-between",
                          px: 1.5,
                          py: 1,
                          borderRadius: 2,
                          bgcolor:
                            theme.palette.mode === "dark"
                              ? alpha("#ffffff", 0.03)
                              : alpha("#0f172a", 0.025),
                        }}
                      >
                        <Stack
                          direction="row"
                          spacing={1.25}
                          sx={{ alignItems: "center", minWidth: 0 }}
                        >
                          <Box
                            sx={{
                              width: 10,
                              height: 10,
                              borderRadius: "50%",
                              bgcolor: item.color,
                              flexShrink: 0,
                            }}
                          />
                          <Typography
                            variant="body2"
                            noWrap
                            sx={{ fontWeight: 600, fontSize: "0.84rem" }}
                          >
                            {item.name}
                          </Typography>
                        </Stack>
                        <Stack
                          direction="row"
                          spacing={1.25}
                          sx={{ alignItems: "center", flexShrink: 0 }}
                        >
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
                          >
                            {analyticsCount(item.count)}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{
                              minWidth: 38,
                              textAlign: "right",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {item.share}%
                          </Typography>
                        </Stack>
                      </Stack>
                    ))}
                  </Stack>
                </Grid>
              </Grid>
            )
          ) : trendItems.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 6, textAlign: "center" }}>
              No sales trend data recorded for this period yet.
            </Typography>
          ) : chartType === "bar" ? (
            <Box sx={{ width: "100%", height: 245 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendItems} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={theme.palette.divider}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: theme.palette.text.secondary }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => compactRupee(v)}
                    tick={{ fontSize: 11, fill: theme.palette.text.secondary }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RechartsTooltip
                    cursor={{ fill: alpha(theme.palette.primary.main, isDark ? 0.14 : 0.08) }}
                    formatter={(val: unknown) => [analyticsMoney(Number(val ?? 0)), "Revenue"]}
                    labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullLabel ?? "")}
                    {...chartTooltipStyles}
                  />
                  <Bar
                    dataKey="revenue"
                    fill={theme.palette.primary.main}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          ) : (
            <Box sx={{ width: "100%", height: 245 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendItems} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={theme.palette.divider}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: theme.palette.text.secondary }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => compactRupee(v)}
                    tick={{ fontSize: 11, fill: theme.palette.text.secondary }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RechartsTooltip
                    formatter={(val: unknown) => [analyticsMoney(Number(val ?? 0)), "Revenue"]}
                    labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullLabel ?? "")}
                    {...chartTooltipStyles}
                  />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    stroke={theme.palette.primary.main}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: theme.palette.primary.main }}
                    activeDot={{ r: 5.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </Box>
          )}

          {/* Subtle footer link */}
          <Stack direction="row" sx={{ justifyContent: "flex-end", mt: 1.75 }}>
            <Button
              component={Link}
              to="/analytics"
              size="small"
              endIcon={<ArrowOutwardOutlined sx={{ fontSize: 14 }} />}
              sx={{ textTransform: "none", fontWeight: 700, fontSize: "0.78rem" }}
            >
              Open full analytics
            </Button>
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
}
