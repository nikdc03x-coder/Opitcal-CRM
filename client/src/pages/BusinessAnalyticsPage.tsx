import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  IconButton,
  LinearProgress,
  MenuItem,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import InsightsOutlined from "@mui/icons-material/InsightsOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import PeopleOutline from "@mui/icons-material/PeopleOutlineOutlined";
import RefreshOutlined from "@mui/icons-material/RefreshOutlined";
import TrendingUpOutlined from "@mui/icons-material/TrendingUpOutlined";
import TrendingDownOutlined from "@mui/icons-material/TrendingDownOutlined";
import TableRowsOutlined from "@mui/icons-material/TableRowsOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import BarChartOutlined from "@mui/icons-material/BarChartOutlined";
import ShowChartOutlined from "@mui/icons-material/ShowChartOutlined";
import PieChartOutlineOutlined from "@mui/icons-material/PieChartOutlineOutlined";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";

import type {
  AnalyticsCustomers,
  AnalyticsFilters as Filters,
  AnalyticsOverview,
} from "../models/analytics";
import {
  analyticsColors,
  analyticsCount,
  analyticsMoney,
  categoryColor,
  defaultAnalyticsFilters,
  defaultSalesTable,
  formatPeriodLabel,
  formatShortDate,
  formatTrendLabel,
  reportParams,
} from "../utils/analytics";
import { analyticsUrl } from "../services/analyticsApi";
import { AnalyticsDataProvider } from "../components/analytics/AnalyticsData";
import { useAnalyticsQuery, useAnalyticsRefresh } from "../components/analytics/reportStore";
import { DailySalesReport, type SalesTableSettings } from "../components/analytics/SalesReports";

type PeriodMode = "monthly" | "quarterly" | "yearly" | "fy" | "custom";
type MonthlyScope = "all_in_year" | "all_time" | "single_month";
type YearlyScope = "all_years" | "single_year";
type TrendGrain = "daily" | "weekly" | "monthly" | "yearly";
type TrendChartType = "bar" | "area" | "pie";
type CardChartType = "bars" | "pie";
type MainTab = "overview" | "products" | "customers" | "transactions";

const STORAGE_KEY = "optical_crm_analytics_prefs_v2";

const QUARTER_OPTIONS = [
  { value: "2026-Q4", label: "Q4 2026 (Oct – Dec 2026)" },
  { value: "2026-Q3", label: "Q3 2026 (Jul – Sep 2026)" },
  { value: "2026-Q2", label: "Q2 2026 (Apr – Jun 2026)" },
  { value: "2026-Q1", label: "Q1 2026 (Jan – Mar 2026)" },
  { value: "2025-Q4", label: "Q4 2025 (Oct – Dec 2025)" },
  { value: "2025-Q3", label: "Q3 2025 (Jul – Sep 2025)" },
  { value: "2025-Q2", label: "Q2 2025 (Apr – Jun 2025)" },
  { value: "2025-Q1", label: "Q1 2025 (Jan – Mar 2025)" },
  { value: "2024-Q4", label: "Q4 2024 (Oct – Dec 2024)" },
];

const FY_OPTIONS = [
  { value: "FY2026-27", label: "FY 2026–27 (Apr 2026 – Mar 2027)" },
  { value: "FY2025-26", label: "FY 2025–26 (Apr 2025 – Mar 2026)" },
  { value: "FY2024-25", label: "FY 2024–25 (Apr 2024 – Mar 2025)" },
];

const YEAR_OPTIONS = ["2026", "2025", "2024"];

function sliceColor(index: number, name?: string): string {
  if (name) {
    const known = ["Frame Only", "Lens Only", "Frame + Lens", "Male", "Female", "Other", "Unknown"];
    if (known.includes(name)) return categoryColor(name);
  }
  return analyticsColors[index % analyticsColors.length];
}

function compactRupee(value: number): string {
  if (Math.abs(value) >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (Math.abs(value) >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

function loadInitialState(): {
  mode: PeriodMode;
  monthlyScope: MonthlyScope;
  yearlyScope: YearlyScope;
  trendGrain: TrendGrain;
  chartType: TrendChartType;
  filters: Filters;
} {
  const base = defaultAnalyticsFilters();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{
        mode: PeriodMode;
        monthlyScope: MonthlyScope;
        yearlyScope: YearlyScope;
        trendGrain: TrendGrain;
        chartType: TrendChartType;
        filters: Partial<Filters>;
      }>;
      return {
        mode: parsed.mode ?? "monthly",
        monthlyScope: parsed.monthlyScope ?? "all_in_year",
        yearlyScope: parsed.yearlyScope ?? "all_years",
        trendGrain: parsed.trendGrain ?? "monthly",
        chartType: parsed.chartType ?? "bar",
        filters: { ...base, ...parsed.filters },
      };
    }
  } catch {
    // Ignore storage read errors.
  }
  return {
    mode: "monthly",
    monthlyScope: "all_in_year",
    yearlyScope: "all_years",
    trendGrain: "monthly",
    chartType: "bar",
    filters: { ...base, period: "selectedYear", year: base.year },
  };
}

function DeltaChip({ percent, label }: { percent: number | null | undefined; label?: string }) {
  if (percent === null || percent === undefined) return null;
  const positive = percent >= 0;
  return (
    <Chip
      size="small"
      icon={
        positive ? (
          <TrendingUpOutlined sx={{ fontSize: 15 }} />
        ) : (
          <TrendingDownOutlined sx={{ fontSize: 15 }} />
        )
      }
      label={`${positive ? "+" : ""}${percent.toFixed(1)}%${label ? ` ${label}` : ""}`}
      color={positive ? "success" : "error"}
      variant="outlined"
      sx={{ fontWeight: 700, height: 24, "& .MuiChip-label": { px: 0.75, fontSize: "0.72rem" } }}
    />
  );
}

function KpiCard({
  label,
  value,
  subtext,
  deltaPercent,
  deltaLabel,
  loading,
}: {
  label: string;
  value: string;
  subtext?: string;
  deltaPercent?: number | null;
  deltaLabel?: string;
  loading?: boolean;
}) {
  return (
    <Card variant="outlined" sx={{ height: "100%", borderRadius: 2.5 }}>
      <CardContent
        sx={{ p: { xs: 1.5, sm: 2.25 }, "&:last-child": { pb: { xs: 1.5, sm: 2.25 } } }}
      >
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontWeight: 650, display: "block", fontSize: { xs: "0.7rem", sm: "0.75rem" } }}
        >
          {label}
        </Typography>
        {loading ? (
          <Skeleton variant="text" width="75%" height={34} sx={{ mt: 0.5 }} />
        ) : (
          <Typography
            sx={{
              fontSize: { xs: "1.1rem", sm: "1.45rem" },
              fontWeight: 800,
              letterSpacing: "-0.025em",
              mt: 0.5,
              lineHeight: 1.2,
              wordBreak: "break-word",
            }}
          >
            {value}
          </Typography>
        )}
        <Stack
          direction="row"
          spacing={0.5}
          sx={{ mt: 0.75, alignItems: "center", flexWrap: "wrap", gap: 0.5 }}
        >
          {!loading && <DeltaChip percent={deltaPercent} label={deltaLabel} />}
          {subtext && !loading && (
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.72rem" }}>
              {subtext}
            </Typography>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

function RankCardWithPieToggle({
  title,
  subtitle,
  items,
  emptyText,
  onSelect,
}: {
  title: string;
  subtitle: string;
  items: { name: string; purchases: number; share: number }[];
  emptyText: string;
  onSelect?: (name: string) => void;
}) {
  const [view, setView] = useState<CardChartType>("bars");
  const max = Math.max(...items.map((i) => i.purchases), 1);

  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: "space-between", alignItems: "flex-start", mb: 1.5 }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
              {title}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
              {subtitle}
            </Typography>
          </Box>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={view}
            onChange={(_, next: CardChartType | null) => {
              if (next) setView(next);
            }}
            aria-label={`${title} chart view`}
            sx={{ flexShrink: 0 }}
          >
            <ToggleButton value="bars" aria-label="Bar view" sx={{ px: 1, minHeight: 34 }}>
              <BarChartOutlined fontSize="small" />
            </ToggleButton>
            <ToggleButton value="pie" aria-label="Pie view" sx={{ px: 1, minHeight: 34 }}>
              <PieChartOutlineOutlined fontSize="small" />
            </ToggleButton>
          </ToggleButtonGroup>
        </Stack>

        {items.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {emptyText}
          </Typography>
        ) : view === "pie" ? (
          <Stack spacing={1.5}>
            <Box sx={{ width: "100%", height: 210 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={items.map((item) => ({
                      ...item,
                      displayName: item.name === "Unclassified" ? "Not Specified" : item.name,
                    }))}
                    dataKey="purchases"
                    nameKey="displayName"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {items.map((item, idx) => (
                      <Cell key={item.name} fill={sliceColor(idx, item.name)} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(val: unknown) => [analyticsCount(Number(val ?? 0)), "Orders"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </Box>
            <Stack spacing={0.75}>
              {items.map((item, idx) => {
                const displayName = item.name === "Unclassified" ? "Not Specified" : item.name;
                return (
                  <Stack
                    key={item.name}
                    direction="row"
                    onClick={onSelect ? () => onSelect(item.name) : undefined}
                    sx={{
                      justifyContent: "space-between",
                      alignItems: "center",
                      p: 0.75,
                      borderRadius: 1.5,
                      border: 1,
                      borderColor: "divider",
                      cursor: onSelect ? "pointer" : "default",
                      "&:hover": onSelect ? { bgcolor: "action.hover" } : undefined,
                    }}
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
                      <Box
                        sx={{
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          bgcolor: sliceColor(idx, item.name),
                          flexShrink: 0,
                        }}
                      />
                      <Typography variant="body2" sx={{ fontWeight: 650 }} noWrap>
                        {displayName}
                      </Typography>
                    </Stack>
                    <Typography variant="caption" sx={{ fontWeight: 700, flexShrink: 0 }}>
                      {analyticsCount(item.purchases)} ({item.share.toFixed(1)}%)
                    </Typography>
                  </Stack>
                );
              })}
            </Stack>
          </Stack>
        ) : (
          <Stack spacing={1.25}>
            {items.map((item, idx) => {
              const displayName = item.name === "Unclassified" ? "Not Specified" : item.name;
              return (
                <Box
                  key={item.name}
                  onClick={onSelect ? () => onSelect(item.name) : undefined}
                  sx={{
                    cursor: onSelect ? "pointer" : "default",
                    borderRadius: 1.5,
                    p: 0.75,
                    mx: -0.75,
                    "&:hover": onSelect ? { bgcolor: "action.hover" } : undefined,
                  }}
                >
                  <Stack
                    direction="row"
                    sx={{ justifyContent: "space-between", alignItems: "baseline", mb: 0.5 }}
                    spacing={1}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 650, minWidth: 0 }} noWrap>
                      {displayName}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ flexShrink: 0, fontWeight: 600 }}
                    >
                      {analyticsCount(item.purchases)} ({item.share.toFixed(1)}%)
                    </Typography>
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    value={(item.purchases / max) * 100}
                    sx={{
                      height: 8,
                      borderRadius: 4,
                      bgcolor: "action.hover",
                      "& .MuiLinearProgress-bar": {
                        borderRadius: 4,
                        bgcolor: sliceColor(idx, displayName),
                      },
                    }}
                  />
                </Box>
              );
            })}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function AnalyticsWorkspace() {
  const theme = useTheme();
  const refresh = useAnalyticsRefresh();

  const initial = useMemo(() => loadInitialState(), []);
  const [mode, setMode] = useState<PeriodMode>(initial.mode);
  const [monthlyScope, setMonthlyScope] = useState<MonthlyScope>(initial.monthlyScope);
  const [yearlyScope, setYearlyScope] = useState<YearlyScope>(initial.yearlyScope);
  const [filters, setFilters] = useState<Filters>(initial.filters);
  const [trendGrain, setTrendGrain] = useState<TrendGrain>(initial.trendGrain);
  const [chartType, setChartType] = useState<TrendChartType>(initial.chartType);
  const [freqChartType, setFreqChartType] = useState<CardChartType>("bars");
  const [tab, setTab] = useState<MainTab>("overview");
  const [table, setTable] = useState<SalesTableSettings>(defaultSalesTable);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          mode,
          monthlyScope,
          yearlyScope,
          trendGrain,
          chartType,
          filters: {
            period: filters.period,
            month: filters.month,
            quarter: filters.quarter,
            financialYear: filters.financialYear,
            year: filters.year,
            from: filters.from,
            to: filters.to,
          },
        }),
      );
    } catch {
      // Ignore storage write errors.
    }
  }, [mode, monthlyScope, yearlyScope, trendGrain, chartType, filters]);

  const switchMode = (nextMode: PeriodMode) => {
    setMode(nextMode);
    setTable((prev) => ({ ...prev, page: 0 }));

    if (nextMode === "monthly") {
      setMonthlyScope("all_in_year");
      setTrendGrain("monthly");
      setFilters((prev) => ({ ...prev, period: "selectedYear" }));
    } else if (nextMode === "quarterly") {
      setTrendGrain("monthly");
      setFilters((prev) => ({ ...prev, period: "selectedQuarter" }));
    } else if (nextMode === "yearly") {
      setYearlyScope("all_years");
      setTrendGrain("yearly");
      setFilters((prev) => ({ ...prev, period: "all" }));
    } else if (nextMode === "fy") {
      setTrendGrain("monthly");
      setFilters((prev) => ({ ...prev, period: "selectedFinancialYear" }));
    } else {
      setTrendGrain("daily");
      setFilters((prev) => ({ ...prev, period: "custom" }));
    }
  };

  const handleMonthlyScope = (nextScope: MonthlyScope) => {
    setMonthlyScope(nextScope);
    if (nextScope === "all_in_year") {
      setTrendGrain("monthly");
      setFilters((prev) => ({ ...prev, period: "selectedYear" }));
    } else if (nextScope === "all_time") {
      setTrendGrain("monthly");
      setFilters((prev) => ({ ...prev, period: "all" }));
    } else {
      setTrendGrain("weekly");
      setFilters((prev) => ({ ...prev, period: "selectedMonth" }));
    }
  };

  const handleYearlyScope = (nextScope: YearlyScope) => {
    setYearlyScope(nextScope);
    if (nextScope === "all_years") {
      setTrendGrain("yearly");
      setFilters((prev) => ({ ...prev, period: "all" }));
    } else {
      setTrendGrain("monthly");
      setFilters((prev) => ({ ...prev, period: "selectedYear" }));
    }
  };

  const overviewQuery = useAnalyticsQuery<AnalyticsOverview>(
    analyticsUrl("overview", reportParams({ ...filters, top: "10", trendGrain })),
    true,
  );
  const customersQuery = useAnalyticsQuery<AnalyticsCustomers>(
    analyticsUrl("customers", reportParams(filters)),
    tab === "customers",
  );

  const overview = overviewQuery.data;
  const customers = customersQuery.data;

  const repeatRate = useMemo(() => {
    if (!overview || !overview.summary.customers) return 0;
    return Math.round((overview.repeatCustomers / overview.summary.customers) * 1000) / 10;
  }, [overview]);

  const trendData = useMemo(() => {
    if (!overview) return [];
    const totalRev = overview.trend.reduce((sum, p) => sum + Number(p.value), 0);
    return overview.trend.map((p, idx) => {
      const revenueNum = Number(p.value);
      const share = totalRev > 0 ? Math.round((revenueNum / totalRev) * 1000) / 10 : 0;
      const dateRange =
        p.from && p.to && p.from !== p.to
          ? `${formatShortDate(p.from)} – ${formatShortDate(p.to)}`
          : p.from
            ? formatShortDate(p.from)
            : "";
      return {
        ...p,
        revenueNum,
        share,
        compactLabel: formatTrendLabel(p.label, true),
        fullLabel: formatTrendLabel(p.label, false),
        dateRange,
        color: sliceColor(idx),
      };
    });
  }, [overview]);

  const drillToTransactions = (patch: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setTable((prev) => ({ ...prev, page: 0, search: "" }));
    setTab("transactions");
  };

  const activeDrillChips = [
    filters.frame ? { key: "frame" as const, label: `Frame: ${filters.frame}` } : null,
    filters.lens ? { key: "lens" as const, label: `Lens: ${filters.lens}` } : null,
    filters.mix ? { key: "mix" as const, label: `Mix: ${filters.mix}` } : null,
  ].filter((x): x is { key: "frame" | "lens" | "mix"; label: string } => x !== null);

  const modePills: Array<{ key: PeriodMode; label: string }> = [
    { key: "monthly", label: "Monthly" },
    { key: "quarterly", label: "Quarterly" },
    { key: "yearly", label: "Yearly" },
    { key: "fy", label: "Financial Year" },
    { key: "custom", label: "Custom" },
  ];

  const grainHeading =
    trendGrain === "daily"
      ? "Daily Sales Breakdown"
      : trendGrain === "weekly"
        ? "Weekly Sales Breakdown (Month Week 1–4)"
        : trendGrain === "yearly"
          ? "Year-Wise Sales Breakdown"
          : "Month-Wise Sales Breakdown";

  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: 1360,
        mx: "auto",
        pb: 4,
        minWidth: 0,
        overflowX: "clip",
      }}
    >
      {/* Clean Header */}
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          pt: { xs: 1, md: 2.5 },
          pb: 1.5,
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            component="h1"
            sx={{
              fontSize: { xs: "1.3rem", md: "1.7rem" },
              fontWeight: 800,
              letterSpacing: "-0.03em",
            }}
          >
            Business Analytics
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            {overview ? formatPeriodLabel(overview.period.label) : "Loading reporting period..."}
          </Typography>
        </Box>
        <Tooltip title="Refresh analytics">
          <IconButton
            onClick={refresh}
            aria-label="Refresh analytics"
            sx={{ border: 1, borderColor: "divider", width: 44, height: 44 }}
          >
            <RefreshOutlined />
          </IconButton>
        </Tooltip>
      </Stack>

      {/* Sticky, Thumb-Friendly Period Selector */}
      <Card
        variant="outlined"
        sx={{
          position: "sticky",
          top: { xs: 56, md: 72 },
          zIndex: (t) => t.zIndex.appBar - 1,
          mb: 2,
          borderRadius: 2.5,
          backdropFilter: "blur(10px)",
          bgcolor:
            theme.palette.mode === "dark"
              ? "rgba(15, 23, 42, 0.94)"
              : "rgba(255, 255, 255, 0.96)",
        }}
      >
        <CardContent sx={{ p: { xs: 1.25, sm: 2 }, "&:last-child": { pb: { xs: 1.25, sm: 2 } } }}>
          <Stack spacing={1.25}>
            {/* Primary Period Mode Pills */}
            <Stack
              direction="row"
              spacing={0.75}
              sx={{
                overflowX: "auto",
                pb: 0.25,
                "&::-webkit-scrollbar": { display: "none" },
                scrollbarWidth: "none",
              }}
            >
              {modePills.map((pill) => (
                <Chip
                  key={pill.key}
                  label={pill.label}
                  clickable
                  color={mode === pill.key ? "primary" : "default"}
                  variant={mode === pill.key ? "filled" : "outlined"}
                  onClick={() => switchMode(pill.key)}
                  sx={{ height: 36, fontWeight: 700, flexShrink: 0, borderRadius: 2 }}
                />
              ))}
            </Stack>

            {/* Context-Aware Sub-Selectors */}
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}
            >
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                sx={{ flex: 1, alignItems: { sm: "center" } }}
              >
                {mode === "monthly" && (
                  <>
                    <ToggleButtonGroup
                      size="small"
                      exclusive
                      value={monthlyScope}
                      onChange={(_, next: MonthlyScope | null) => {
                        if (next) handleMonthlyScope(next);
                      }}
                      sx={{ width: { xs: "100%", sm: "auto" } }}
                    >
                      <ToggleButton
                        value="all_in_year"
                        sx={{ flex: 1, textTransform: "none", fontWeight: 650, py: 0.75 }}
                      >
                        All Months
                      </ToggleButton>
                      <ToggleButton
                        value="single_month"
                        sx={{ flex: 1, textTransform: "none", fontWeight: 650, py: 0.75 }}
                      >
                        Single Month (Wk 1–4)
                      </ToggleButton>
                      <ToggleButton
                        value="all_time"
                        sx={{ flex: 1, textTransform: "none", fontWeight: 650, py: 0.75 }}
                      >
                        All Years
                      </ToggleButton>
                    </ToggleButtonGroup>

                    {monthlyScope === "all_in_year" && (
                      <TextField
                        select
                        size="small"
                        label="Year"
                        value={filters.year}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            period: "selectedYear",
                            year: e.target.value,
                          }))
                        }
                        sx={{ minWidth: { sm: 140 } }}
                      >
                        {YEAR_OPTIONS.map((y) => (
                          <MenuItem key={y} value={y}>
                            {y} (Jan – Dec)
                          </MenuItem>
                        ))}
                      </TextField>
                    )}

                    {monthlyScope === "single_month" && (
                      <TextField
                        type="month"
                        size="small"
                        label="Choose Month"
                        value={filters.month}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            period: "selectedMonth",
                            month: e.target.value,
                          }))
                        }
                        slotProps={{ inputLabel: { shrink: true } }}
                        sx={{ minWidth: { sm: 190 } }}
                      />
                    )}
                  </>
                )}

                {mode === "quarterly" && (
                  <TextField
                    select
                    size="small"
                    label="Select Quarter"
                    value={filters.quarter}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        period: "selectedQuarter",
                        quarter: e.target.value,
                      }))
                    }
                    sx={{ minWidth: { sm: 260 } }}
                  >
                    {QUARTER_OPTIONS.map((q) => (
                      <MenuItem key={q.value} value={q.value}>
                        {q.label}
                      </MenuItem>
                    ))}
                  </TextField>
                )}

                {mode === "yearly" && (
                  <>
                    <ToggleButtonGroup
                      size="small"
                      exclusive
                      value={yearlyScope}
                      onChange={(_, next: YearlyScope | null) => {
                        if (next) handleYearlyScope(next);
                      }}
                      sx={{ width: { xs: "100%", sm: "auto" } }}
                    >
                      <ToggleButton
                        value="all_years"
                        sx={{ flex: 1, textTransform: "none", fontWeight: 650, py: 0.75 }}
                      >
                        All Years (Year-Wise)
                      </ToggleButton>
                      <ToggleButton
                        value="single_year"
                        sx={{ flex: 1, textTransform: "none", fontWeight: 650, py: 0.75 }}
                      >
                        Single Year
                      </ToggleButton>
                    </ToggleButtonGroup>

                    {yearlyScope === "single_year" && (
                      <TextField
                        select
                        size="small"
                        label="Calendar Year"
                        value={filters.year}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            period: "selectedYear",
                            year: e.target.value,
                          }))
                        }
                        sx={{ minWidth: { sm: 160 } }}
                      >
                        {YEAR_OPTIONS.map((y) => (
                          <MenuItem key={y} value={y}>
                            Year {y}
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  </>
                )}

                {mode === "fy" && (
                  <TextField
                    select
                    size="small"
                    label="Indian Financial Year"
                    value={filters.financialYear}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        period: "selectedFinancialYear",
                        financialYear: e.target.value,
                      }))
                    }
                    sx={{ minWidth: { sm: 270 } }}
                  >
                    {FY_OPTIONS.map((fy) => (
                      <MenuItem key={fy.value} value={fy.value}>
                        {fy.label}
                      </MenuItem>
                    ))}
                  </TextField>
                )}

                {mode === "custom" && (
                  <Stack direction="row" spacing={1} sx={{ width: { xs: "100%", sm: "auto" } }}>
                    <TextField
                      type="date"
                      size="small"
                      label="From"
                      value={filters.from}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, period: "custom", from: e.target.value }))
                      }
                      slotProps={{ inputLabel: { shrink: true } }}
                      sx={{ flex: 1 }}
                    />
                    <TextField
                      type="date"
                      size="small"
                      label="Through"
                      value={filters.to}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, period: "custom", to: e.target.value }))
                      }
                      slotProps={{ inputLabel: { shrink: true } }}
                      sx={{ flex: 1 }}
                    />
                  </Stack>
                )}
              </Stack>

              {overview?.previous && (
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  vs. {formatPeriodLabel(overview.previous.period.label)}
                </Typography>
              )}
            </Stack>

            {activeDrillChips.length > 0 && (
              <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.5 }}>
                {activeDrillChips.map((chip) => (
                  <Chip
                    key={chip.key}
                    size="small"
                    color="primary"
                    variant="outlined"
                    label={chip.label}
                    onDelete={() => setFilters((prev) => ({ ...prev, [chip.key]: undefined }))}
                    deleteIcon={<CloseOutlined />}
                  />
                ))}
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>

      {/* Progressive Disclosure Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 2 }}>
        <Tabs
          value={tab}
          onChange={(_, next: MainTab) => setTab(next)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Business analytics sections"
          sx={{ minHeight: 44 }}
        >
          <Tab
            value="overview"
            label="Overview"
            icon={<InsightsOutlined fontSize="small" />}
            iconPosition="start"
            sx={{ minHeight: 44, textTransform: "none", fontWeight: 700 }}
          />
          <Tab
            value="products"
            label="Frames & Lenses"
            icon={<VisibilityOutlined fontSize="small" />}
            iconPosition="start"
            sx={{ minHeight: 44, textTransform: "none", fontWeight: 700 }}
          />
          <Tab
            value="customers"
            label="Customers & Gender"
            icon={<PeopleOutline fontSize="small" />}
            iconPosition="start"
            sx={{ minHeight: 44, textTransform: "none", fontWeight: 700 }}
          />
          <Tab
            value="transactions"
            label="Transactions"
            icon={<TableRowsOutlined fontSize="small" />}
            iconPosition="start"
            sx={{ minHeight: 44, textTransform: "none", fontWeight: 700 }}
          />
        </Tabs>
      </Box>

      {overviewQuery.error && (
        <Alert
          severity="error"
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button color="inherit" size="small" onClick={refresh}>
              Retry
            </Button>
          }
        >
          {overviewQuery.error}
        </Alert>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <Stack spacing={2}>
          <Grid container spacing={1.25}>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiCard
                label="Total Revenue (MRP)"
                value={overview ? analyticsMoney(overview.summary.value) : "—"}
                deltaPercent={overview?.previous?.change.percent}
                deltaLabel="vs prev"
                loading={overviewQuery.loading}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiCard
                label="Total Orders / Visits"
                value={overview ? analyticsCount(overview.summary.purchases) : "—"}
                subtext={
                  overview?.previous
                    ? `${overview.previous.change.purchases >= 0 ? "+" : ""}${overview.previous.change.purchases} vs prev`
                    : undefined
                }
                loading={overviewQuery.loading}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiCard
                label="Average Order Value"
                value={overview ? analyticsMoney(overview.summary.average) : "—"}
                subtext={
                  overview ? `Highest: ${analyticsMoney(overview.summary.highest)}` : undefined
                }
                loading={overviewQuery.loading}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiCard
                label="Customers (New / Repeat)"
                value={
                  overview
                    ? `${analyticsCount(overview.newCustomers)} / ${analyticsCount(overview.repeatCustomers)}`
                    : "—"
                }
                subtext={overview ? `${repeatRate}% repeat rate` : undefined}
                loading={overviewQuery.loading}
              />
            </Grid>
          </Grid>

          {/* Sales Trend Card with Granularity + Universal Bar / Area / Pie Switcher */}
          <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
            <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={1.25}
                sx={{ justifyContent: "space-between", alignItems: { md: "center" }, mb: 2 }}
              >
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
                    {grainHeading}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Switch between Daily, Month Week 1–4, Monthly, Yearly, or Pie view
                  </Typography>
                </Box>

                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ flexWrap: "wrap", gap: 0.75, alignItems: "center" }}
                >
                  {/* Granularity Chips */}
                  <Stack direction="row" spacing={0.5}>
                    {(
                      [
                        ["daily", "Daily"],
                        ["weekly", "Weekly"],
                        ["monthly", "Monthly"],
                        ["yearly", "Yearly"],
                      ] as const
                    ).map(([g, label]) => (
                      <Chip
                        key={g}
                        size="small"
                        clickable
                        label={label}
                        color={trendGrain === g ? "primary" : "default"}
                        variant={trendGrain === g ? "filled" : "outlined"}
                        onClick={() => setTrendGrain(g)}
                        sx={{ fontWeight: 700, height: 32, borderRadius: 1.5 }}
                      />
                    ))}
                  </Stack>

                  {/* Universal Chart Type Switcher (Bar | Area | Pie) */}
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={chartType}
                    onChange={(_, next: TrendChartType | null) => {
                      if (next) setChartType(next);
                    }}
                    aria-label="Sales trend chart type"
                  >
                    <ToggleButton value="bar" aria-label="Bar chart" sx={{ px: 1, minHeight: 32 }}>
                      <BarChartOutlined fontSize="small" />
                    </ToggleButton>
                    <ToggleButton
                      value="area"
                      aria-label="Area chart"
                      sx={{ px: 1, minHeight: 32 }}
                    >
                      <ShowChartOutlined fontSize="small" />
                    </ToggleButton>
                    <ToggleButton value="pie" aria-label="Pie chart" sx={{ px: 1, minHeight: 32 }}>
                      <PieChartOutlineOutlined fontSize="small" />
                    </ToggleButton>
                  </ToggleButtonGroup>
                </Stack>
              </Stack>

              {overviewQuery.loading ? (
                <Skeleton variant="rounded" height={240} />
              ) : trendData.length > 0 ? (
                <Stack spacing={2}>
                  <Box sx={{ width: "100%", height: { xs: 240, sm: 300 } }}>
                    <ResponsiveContainer width="100%" height="100%">
                      {chartType === "pie" ? (
                        <PieChart>
                          <Pie
                            data={trendData}
                            dataKey="revenueNum"
                            nameKey="fullLabel"
                            innerRadius={52}
                            outerRadius={92}
                            paddingAngle={2}
                          >
                            {trendData.map((entry) => (
                              <Cell key={entry.label} fill={entry.color} />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            formatter={(val: unknown) => [
                              analyticsMoney(String(val ?? 0)),
                              "Revenue",
                            ]}
                          />
                        </PieChart>
                      ) : chartType === "bar" ? (
                        <BarChart
                          data={trendData}
                          margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                          <XAxis dataKey="compactLabel" tick={{ fontSize: 11 }} minTickGap={12} />
                          <YAxis tickFormatter={compactRupee} tick={{ fontSize: 11 }} width={58} />
                          <RechartsTooltip
                            formatter={(val: unknown, name: unknown) => [
                              name === "revenueNum"
                                ? analyticsMoney(String(val ?? 0))
                                : analyticsCount(Number(val ?? 0)),
                              name === "revenueNum" ? "Revenue" : "Orders",
                            ]}
                            labelFormatter={(_, payload) =>
                              (payload?.[0]?.payload as { fullLabel?: string } | undefined)
                                ?.fullLabel ?? ""
                            }
                          />
                          <Bar
                            dataKey="revenueNum"
                            fill={theme.palette.primary.main}
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      ) : (
                        <AreaChart
                          data={trendData}
                          margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop
                                offset="5%"
                                stopColor={theme.palette.primary.main}
                                stopOpacity={0.35}
                              />
                              <stop
                                offset="95%"
                                stopColor={theme.palette.primary.main}
                                stopOpacity={0.02}
                              />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                          <XAxis dataKey="compactLabel" tick={{ fontSize: 11 }} minTickGap={14} />
                          <YAxis tickFormatter={compactRupee} tick={{ fontSize: 11 }} width={58} />
                          <RechartsTooltip
                            formatter={(val: unknown, name: unknown) => [
                              name === "revenueNum"
                                ? analyticsMoney(String(val ?? 0))
                                : analyticsCount(Number(val ?? 0)),
                              name === "revenueNum" ? "Revenue" : "Orders",
                            ]}
                            labelFormatter={(_, payload) =>
                              (payload?.[0]?.payload as { fullLabel?: string } | undefined)
                                ?.fullLabel ?? ""
                            }
                          />
                          <Area
                            type="monotone"
                            dataKey="revenueNum"
                            stroke={theme.palette.primary.main}
                            strokeWidth={2.5}
                            fill="url(#revGrad)"
                          />
                        </AreaChart>
                      )}
                    </ResponsiveContainer>
                  </Box>

                  {/* Predefined Human-Readable Breakdown List (Months / Month Week 1..4 / Years) */}
                  <Divider />
                  <Box>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 700, display: "block", mb: 1 }}
                    >
                      Detailed Breakdown ({trendData.length}{" "}
                      {trendGrain === "daily"
                        ? "days"
                        : trendGrain === "weekly"
                          ? "weeks"
                          : trendGrain === "yearly"
                            ? "years"
                            : "months"}
                      )
                    </Typography>
                    <Stack spacing={0.75} sx={{ maxHeight: 340, overflowY: "auto", pr: 0.5 }}>
                      {trendData.map((row) => (
                        <Stack
                          key={row.label}
                          direction="row"
                          spacing={1}
                          sx={{
                            justifyContent: "space-between",
                            alignItems: "center",
                            p: 1,
                            borderRadius: 1.75,
                            border: 1,
                            borderColor: "divider",
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={1}
                            sx={{ alignItems: "center", minWidth: 0 }}
                          >
                            <Box
                              sx={{
                                width: 10,
                                height: 10,
                                borderRadius: "50%",
                                bgcolor: row.color,
                                flexShrink: 0,
                              }}
                            />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                                {row.fullLabel}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {row.dateRange ? `${row.dateRange} · ` : ""}
                                {analyticsCount(row.purchases)} orders
                              </Typography>
                            </Box>
                          </Stack>
                          <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 800 }}>
                              {analyticsMoney(row.value)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {row.share.toFixed(1)}%
                            </Typography>
                          </Box>
                        </Stack>
                      ))}
                    </Stack>
                  </Box>
                </Stack>
              ) : (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ py: 4, textAlign: "center" }}
                >
                  No dated sales recorded in this period.
                </Typography>
              )}
            </CardContent>
          </Card>

          {/* Side-by-side Period Comparison */}
          {overview?.previous && (
            <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
              <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  sx={{ justifyContent: "space-between", alignItems: { sm: "center" }, mb: 1.5 }}
                  spacing={1}
                >
                  <Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
                      Period-over-Period Comparison
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatPeriodLabel(overview.period.label)} vs.{" "}
                      {formatPeriodLabel(overview.previous.period.label)}
                    </Typography>
                  </Box>
                  <DeltaChip percent={overview.previous.change.percent} label="revenue" />
                </Stack>
                <Divider sx={{ mb: 1.5 }} />
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 650 }}>
                      Current Period
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800 }}>
                      {analyticsMoney(overview.summary.value)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {analyticsCount(overview.summary.purchases)} orders · AOV{" "}
                      {analyticsMoney(overview.summary.average)}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 650 }}>
                      Previous Period
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: "text.secondary" }}>
                      {analyticsMoney(overview.previous.summary.value)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {analyticsCount(overview.previous.summary.purchases)} orders · AOV{" "}
                      {analyticsMoney(overview.previous.summary.average)}
                    </Typography>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          )}
        </Stack>
      )}

      {/* TAB 2: FRAMES & LENSES */}
      {tab === "products" && (
        <Stack spacing={2}>
          <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
            <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
                Purchase Mix Breakdown
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 2 }}>
                Frame + Lens, Frame Only, Lens Only, and Not Specified
              </Typography>
              {overviewQuery.loading ? (
                <Skeleton variant="rounded" height={200} />
              ) : overview && overview.mix.length > 0 ? (
                <Grid container spacing={2} sx={{ alignItems: "center" }}>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <Box sx={{ width: "100%", height: 200 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={overview.mix.map((m) => ({
                              ...m,
                              displayName: m.name === "Unclassified" ? "Not Specified" : m.name,
                            }))}
                            dataKey="purchases"
                            nameKey="displayName"
                            innerRadius={52}
                            outerRadius={82}
                            paddingAngle={2}
                          >
                            {overview.mix.map((m) => (
                              <Cell key={m.name} fill={categoryColor(m.name)} />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            formatter={(val: unknown) => [analyticsCount(Number(val ?? 0)), "Orders"]}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </Box>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 7 }}>
                    <Stack spacing={1}>
                      {overview.mix.map((m) => {
                        const displayName = m.name === "Unclassified" ? "Not Specified" : m.name;
                        return (
                          <Stack
                            key={m.name}
                            direction="row"
                            onClick={() => drillToTransactions({ mix: m.name })}
                            sx={{
                              justifyContent: "space-between",
                              alignItems: "center",
                              cursor: "pointer",
                              p: 1,
                              borderRadius: 1.5,
                              border: 1,
                              borderColor: "divider",
                              "&:hover": { bgcolor: "action.hover" },
                            }}
                          >
                            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                              <Box
                                sx={{
                                  width: 12,
                                  height: 12,
                                  borderRadius: "50%",
                                  bgcolor: categoryColor(m.name),
                                }}
                              />
                              <Typography variant="body2" sx={{ fontWeight: 650 }}>
                                {displayName}
                              </Typography>
                            </Stack>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                              {analyticsCount(m.purchases)}{" "}
                              <Typography component="span" variant="caption" color="text.secondary">
                                ({m.share.toFixed(1)}%)
                              </Typography>
                            </Typography>
                          </Stack>
                        );
                      })}
                    </Stack>
                  </Grid>
                </Grid>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No purchase mix data in this period.
                </Typography>
              )}
            </CardContent>
          </Card>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <RankCardWithPieToggle
                title="Top Frame Types (specsType)"
                subtitle="Tap any frame to inspect its transactions"
                items={overview?.frames ?? []}
                emptyText="No frame records in this period."
                onSelect={(frame) => drillToTransactions({ frame })}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <RankCardWithPieToggle
                title="Top Lens Types (lensType)"
                subtitle="Tap any lens to inspect its transactions"
                items={overview?.lenses ?? []}
                emptyText="No lens records in this period."
                onSelect={(lens) => drillToTransactions({ lens })}
              />
            </Grid>
          </Grid>
        </Stack>
      )}

      {/* TAB 3: CUSTOMERS & DEMOGRAPHICS */}
      {tab === "customers" && (
        <Stack spacing={2}>
          <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
            <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
                Customer Gender Ratio & Revenue Contribution
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 2 }}>
                Male / Female / Other / Unknown breakdown for{" "}
                {overview ? formatPeriodLabel(overview.period.label) : "the selected period"}
              </Typography>
              {overviewQuery.loading ? (
                <Skeleton variant="rounded" height={220} />
              ) : overview && overview.genderRevenue.some((g) => g.customers > 0) ? (
                <Grid container spacing={2} sx={{ alignItems: "center" }}>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <Box sx={{ width: "100%", height: 210 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={overview.genderRevenue.filter((g) => g.customers > 0)}
                            dataKey="customers"
                            nameKey="name"
                            innerRadius={54}
                            outerRadius={84}
                            paddingAngle={2}
                          >
                            {overview.genderRevenue
                              .filter((g) => g.customers > 0)
                              .map((g) => (
                                <Cell key={g.name} fill={categoryColor(g.name)} />
                              ))}
                          </Pie>
                          <RechartsTooltip
                            formatter={(val: unknown) => [
                              analyticsCount(Number(val ?? 0)),
                              "Customers",
                            ]}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </Box>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 7 }}>
                    <Stack spacing={1}>
                      {overview.genderRevenue.map((g) => (
                        <Box
                          key={g.name}
                          sx={{ p: 1.25, borderRadius: 2, border: 1, borderColor: "divider" }}
                        >
                          <Stack
                            direction="row"
                            sx={{ justifyContent: "space-between", alignItems: "center", mb: 0.25 }}
                          >
                            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                              <Box
                                sx={{
                                  width: 12,
                                  height: 12,
                                  borderRadius: "50%",
                                  bgcolor: categoryColor(g.name),
                                }}
                              />
                              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                {g.name}
                              </Typography>
                            </Stack>
                            <Typography variant="body2" sx={{ fontWeight: 800 }}>
                              {analyticsMoney(g.revenue)}{" "}
                              <Typography component="span" variant="caption" color="text.secondary">
                                ({g.revenueShare.toFixed(1)}%)
                              </Typography>
                            </Typography>
                          </Stack>
                          <Typography variant="caption" color="text.secondary">
                            {analyticsCount(g.customers)} customers ({g.share.toFixed(1)}%) ·{" "}
                            {analyticsCount(g.purchases)} orders
                          </Typography>
                        </Box>
                      ))}
                    </Stack>
                  </Grid>
                </Grid>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No customer gender data in this period.
                </Typography>
              )}
            </CardContent>
          </Card>

          {/* Repeat Visit Distribution with Bar / Pie Toggle */}
          <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
            <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
              <Stack
                direction="row"
                sx={{ justifyContent: "space-between", alignItems: "center", mb: 2 }}
                spacing={1}
              >
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
                    Repeat-Visit Frequency
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {repeatRate}% repeat rate in this period
                  </Typography>
                </Box>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={freqChartType}
                  onChange={(_, next: CardChartType | null) => {
                    if (next) setFreqChartType(next);
                  }}
                  aria-label="Repeat visit chart type"
                >
                  <ToggleButton value="bars" aria-label="Bar chart" sx={{ px: 1, minHeight: 34 }}>
                    <BarChartOutlined fontSize="small" />
                  </ToggleButton>
                  <ToggleButton value="pie" aria-label="Pie chart" sx={{ px: 1, minHeight: 34 }}>
                    <PieChartOutlineOutlined fontSize="small" />
                  </ToggleButton>
                </ToggleButtonGroup>
              </Stack>

              {customersQuery.loading ? (
                <Skeleton variant="rounded" height={200} />
              ) : customers && customers.frequency.some((f) => f.count > 0) ? (
                <Box sx={{ width: "100%", height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {freqChartType === "pie" ? (
                      <PieChart>
                        <Pie
                          data={customers.frequency
                            .filter((f) => f.count > 0)
                            .map((f) => ({
                              ...f,
                              label: f.name === "1" ? "1 Visit" : `${f.name} Visits`,
                            }))}
                          dataKey="count"
                          nameKey="label"
                          innerRadius={50}
                          outerRadius={84}
                          paddingAngle={2}
                        >
                          {customers.frequency
                            .filter((f) => f.count > 0)
                            .map((f, idx) => (
                              <Cell key={f.name} fill={sliceColor(idx)} />
                            ))}
                        </Pie>
                        <RechartsTooltip
                          formatter={(val: unknown) => [
                            analyticsCount(Number(val ?? 0)),
                            "Customers",
                          ]}
                        />
                      </PieChart>
                    ) : (
                      <BarChart
                        data={customers.frequency.map((f) => ({
                          ...f,
                          label: f.name === "1" ? "1 Visit" : `${f.name} Visits`,
                        }))}
                        margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <RechartsTooltip
                          formatter={(val: unknown) => [
                            analyticsCount(Number(val ?? 0)),
                            "Customers",
                          ]}
                        />
                        <Bar
                          dataKey="count"
                          fill={theme.palette.primary.main}
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </Box>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No visit frequency data in this period.
                </Typography>
              )}
            </CardContent>
          </Card>
        </Stack>
      )}

      {/* TAB 4: TRANSACTIONS (DRILL-DOWN & CSV EXPORT) */}
      {tab === "transactions" && (
        <DailySalesReport filters={filters} settings={table} onChange={setTable} />
      )}
    </Box>
  );
}

export default function BusinessAnalyticsPage() {
  return (
    <AnalyticsDataProvider>
      <AnalyticsWorkspace />
    </AnalyticsDataProvider>
  );
}
