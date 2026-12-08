import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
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
  formatTrendLabel,
  sliceColor,
} from "../../utils/analytics";
import { todayInIndia } from "../../utils/dates";
import { useAnalyticsQuery } from "./reportStore";
import { ChartModeToggle, type ChartMode, DeltaChip, KpiTile } from "./AnalyticsSharedUi";

const YEARS = ["2026", "2025", "2024"];

export default function MonthlySalesSection() {
  const theme = useTheme();
  const [year, setYear] = useState(() => todayInIndia().slice(0, 4));
  const [chartMode, setChartMode] = useState<ChartMode>("bar");

  const query = useAnalyticsQuery<AnalyticsOverview>(
    analyticsUrl("overview", { period: "selectedYear", year, trendGrain: "monthly", top: "5" }),
    true,
  );
  const overview = query.data;

  const { rows, best, slowest } = useMemo(() => {
    if (!overview || overview.trend.length === 0) {
      return { rows: [], best: null, slowest: null };
    }
    const total = overview.trend.reduce((s, p) => s + Number(p.value), 0);
    const enriched = overview.trend.map((p, idx) => {
      const revenueNum = Number(p.value);
      const prevRev = idx > 0 ? Number(overview.trend[idx - 1].value) : null;
      const momPercent =
        prevRev && prevRev > 0 ? Math.round(((revenueNum - prevRev) / prevRev) * 1000) / 10 : null;
      return {
        ...p,
        revenueNum,
        share: total > 0 ? Math.round((revenueNum / total) * 1000) / 10 : 0,
        momPercent,
        compactLabel: formatTrendLabel(p.label, true),
        fullLabel: formatTrendLabel(p.label, false),
        color: sliceColor(idx),
      };
    });
    const sorted = [...enriched].sort((a, b) => b.revenueNum - a.revenueNum);
    return {
      rows: enriched,
      best: sorted[0] ?? null,
      slowest: sorted[sorted.length - 1] ?? null,
    };
  }, [overview]);

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.25}
          sx={{ justifyContent: "space-between", alignItems: { sm: "center" }, mb: 2 }}
        >
          <Box>
            <Typography
              variant="h6"
              sx={{ fontWeight: 800, fontSize: { xs: "1.05rem", sm: "1.2rem" } }}
            >
              3. Monthly Sales Breakdown ({year})
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Month-by-month revenue, order volume, and MoM growth
            </Typography>
          </Box>

          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <TextField
              select
              size="small"
              label="Year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              sx={{ width: 115 }}
            >
              {YEARS.map((y) => (
                <MenuItem key={y} value={y}>
                  {y}
                </MenuItem>
              ))}
            </TextField>
            <ChartModeToggle value={chartMode} onChange={setChartMode} />
          </Stack>
        </Stack>

        {query.error ? (
          <Alert severity="error">{query.error}</Alert>
        ) : (
          <Stack spacing={2}>
            <Grid container spacing={1.25}>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiTile
                  label={`Year ${year} Revenue`}
                  value={overview ? analyticsMoney(overview.summary.value) : "—"}
                  loading={query.loading}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiTile
                  label="Orders & Items"
                  value={overview ? analyticsCount(overview.summary.purchases) : "—"}
                  subtext={
                    overview
                      ? `${analyticsCount(overview.summary.itemsSold)} items sold`
                      : undefined
                  }
                  loading={query.loading}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiTile
                  label="Best Month"
                  value={best ? best.fullLabel : "—"}
                  subtext={best ? analyticsMoney(best.value) : undefined}
                  loading={query.loading}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiTile
                  label="Slowest Month"
                  value={slowest ? slowest.fullLabel : "—"}
                  subtext={slowest ? analyticsMoney(slowest.value) : undefined}
                  loading={query.loading}
                />
              </Grid>
            </Grid>

            {query.loading ? (
              <Skeleton variant="rounded" height={240} />
            ) : rows.length === 0 ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ py: 4, textAlign: "center" }}
              >
                No monthly sales recorded for {year}.
              </Typography>
            ) : (
              <>
                <Box sx={{ width: "100%", height: { xs: 230, sm: 270 } }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {chartMode === "pie" ? (
                      <PieChart>
                        <Pie
                          data={rows}
                          dataKey="revenueNum"
                          nameKey="fullLabel"
                          innerRadius={50}
                          outerRadius={88}
                          paddingAngle={2}
                        >
                          {rows.map((entry) => (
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
                    ) : chartMode === "line" ? (
                      <LineChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                        <XAxis dataKey="compactLabel" tick={{ fontSize: 11 }} />
                        <YAxis tickFormatter={compactRupee} tick={{ fontSize: 11 }} width={58} />
                        <RechartsTooltip
                          formatter={(val: unknown) => [
                            analyticsMoney(String(val ?? 0)),
                            "Revenue",
                          ]}
                          labelFormatter={(_, p) =>
                            (p?.[0]?.payload as { fullLabel?: string } | undefined)?.fullLabel ?? ""
                          }
                        />
                        <Line
                          type="monotone"
                          dataKey="revenueNum"
                          stroke={theme.palette.primary.main}
                          strokeWidth={2.5}
                        />
                      </LineChart>
                    ) : (
                      <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                        <XAxis dataKey="compactLabel" tick={{ fontSize: 11 }} />
                        <YAxis tickFormatter={compactRupee} tick={{ fontSize: 11 }} width={58} />
                        <RechartsTooltip
                          formatter={(val: unknown) => [
                            analyticsMoney(String(val ?? 0)),
                            "Revenue",
                          ]}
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
                <Stack spacing={0.75} sx={{ maxHeight: 320, overflowY: "auto", pr: 0.5 }}>
                  {rows.map((row) => (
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
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                              {row.fullLabel}
                            </Typography>
                            {best?.label === row.label && (
                              <Chip
                                size="small"
                                label="Best"
                                color="success"
                                sx={{ height: 18, fontSize: "0.65rem" }}
                              />
                            )}
                          </Stack>
                          <Typography variant="caption" color="text.secondary">
                            {analyticsCount(row.purchases)} orders · {row.share.toFixed(1)}% of year
                          </Typography>
                        </Box>
                      </Stack>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center", flexShrink: 0 }}
                      >
                        <DeltaChip percent={row.momPercent} label="MoM" />
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>
                          {analyticsMoney(row.value)}
                        </Typography>
                      </Stack>
                    </Stack>
                  ))}
                </Stack>
              </>
            )}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
