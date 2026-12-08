import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Card,
  CardContent,
  Divider,
  Skeleton,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme,
} from "@mui/material";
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

import type { AnalyticsOverview } from "../../models/analytics";
import { analyticsUrl } from "../../services/analyticsApi";
import {
  analyticsCount,
  analyticsMoney,
  compactRupee,
  formatShortDate,
  formatTrendLabel,
  sliceColor,
} from "../../utils/analytics";
import { todayInIndia } from "../../utils/dates";
import { useAnalyticsQuery } from "./reportStore";
import { ChartModeToggle, type ChartMode } from "./AnalyticsSharedUi";

type WeekViewMode = "current_week" | "month_weeks";

export default function WeeklySalesSection() {
  const theme = useTheme();
  const [viewMode, setViewMode] = useState<WeekViewMode>("current_week");
  const [selectedMonth, setSelectedMonth] = useState(() => todayInIndia().slice(0, 7));
  const [chartMode, setChartMode] = useState<ChartMode>("bar");

  const params =
    viewMode === "current_week"
      ? { period: "week", trendGrain: "daily", top: "5" }
      : { period: "selectedMonth", month: selectedMonth, trendGrain: "weekly", top: "5" };

  const query = useAnalyticsQuery<AnalyticsOverview>(analyticsUrl("overview", params), true);
  const overview = query.data;

  const chartData = useMemo(() => {
    if (!overview) return [];
    const total = overview.trend.reduce((s, p) => s + Number(p.value), 0);
    return overview.trend.map((p, idx) => {
      const revenueNum = Number(p.value);
      return {
        ...p,
        revenueNum,
        share: total > 0 ? Math.round((revenueNum / total) * 1000) / 10 : 0,
        compactLabel: formatTrendLabel(p.label, true),
        fullLabel: formatTrendLabel(p.label, false),
        rangeText:
          p.from && p.to && p.from !== p.to
            ? `${formatShortDate(p.from)} – ${formatShortDate(p.to)}`
            : p.from
              ? formatShortDate(p.from)
              : "",
        color: sliceColor(idx),
      };
    });
  }, [overview]);

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={1.25}
          sx={{ justifyContent: "space-between", alignItems: { md: "center" }, mb: 2 }}
        >
          <Box>
            <Typography
              variant="h6"
              sx={{ fontWeight: 800, fontSize: { xs: "1.05rem", sm: "1.2rem" } }}
            >
              2. Weekly Sales & Full-Month Week 1–5 Analysis
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {viewMode === "current_week"
                ? "Current Week (Mon – Sun) day-by-day sales trend"
                : `Week 1 through Week 5 momentum for ${formatTrendLabel(selectedMonth, false)}`}
            </Typography>
          </Box>

          <Stack
            direction="row"
            spacing={1}
            sx={{ flexWrap: "wrap", gap: 0.75, alignItems: "center" }}
          >
            <ToggleButtonGroup
              size="small"
              exclusive
              value={viewMode}
              onChange={(_, next: WeekViewMode | null) => {
                if (next) setViewMode(next);
              }}
            >
              <ToggleButton value="current_week" sx={{ textTransform: "none", fontWeight: 650 }}>
                This Week (Mon–Sun)
              </ToggleButton>
              <ToggleButton value="month_weeks" sx={{ textTransform: "none", fontWeight: 650 }}>
                Month Week 1–5
              </ToggleButton>
            </ToggleButtonGroup>

            {viewMode === "month_weeks" && (
              <TextField
                type="month"
                size="small"
                label="Month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 165 }}
              />
            )}

            <ChartModeToggle value={chartMode} onChange={setChartMode} />
          </Stack>
        </Stack>

        {query.error ? (
          <Alert severity="error">{query.error}</Alert>
        ) : query.loading ? (
          <Skeleton variant="rounded" height={240} />
        ) : chartData.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
            No sales recorded for this weekly period.
          </Typography>
        ) : (
          <Stack spacing={2}>
            <Box sx={{ width: "100%", height: { xs: 230, sm: 270 } }}>
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === "pie" ? (
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="revenueNum"
                      nameKey="fullLabel"
                      innerRadius={50}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {chartData.map((entry) => (
                        <Cell key={entry.label} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      formatter={(val: unknown) => [analyticsMoney(String(val ?? 0)), "Revenue"]}
                    />
                  </PieChart>
                ) : chartMode === "line" ? (
                  <LineChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis dataKey="compactLabel" tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={compactRupee} tick={{ fontSize: 11 }} width={58} />
                    <RechartsTooltip
                      formatter={(val: unknown) => [analyticsMoney(String(val ?? 0)), "Revenue"]}
                      labelFormatter={(_, p) =>
                        (p?.[0]?.payload as { fullLabel?: string } | undefined)?.fullLabel ?? ""
                      }
                    />
                    <Line
                      type="monotone"
                      dataKey="revenueNum"
                      stroke={theme.palette.primary.main}
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                ) : (
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis dataKey="compactLabel" tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={compactRupee} tick={{ fontSize: 11 }} width={58} />
                    <RechartsTooltip
                      formatter={(val: unknown) => [analyticsMoney(String(val ?? 0)), "Revenue"]}
                      labelFormatter={(_, p) =>
                        (p?.[0]?.payload as { fullLabel?: string } | undefined)?.fullLabel ?? ""
                      }
                    />
                    <Bar
                      dataKey="revenueNum"
                      fill={theme.palette.primary.main}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </Box>

            <Divider />
            <Stack spacing={0.75}>
              {chartData.map((row) => (
                <Stack
                  key={row.label}
                  direction="row"
                  sx={{
                    justifyContent: "space-between",
                    alignItems: "center",
                    p: 1,
                    borderRadius: 1.5,
                    border: 1,
                    borderColor: "divider",
                  }}
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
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
                        {row.rangeText ? `${row.rangeText} · ` : ""}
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
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
