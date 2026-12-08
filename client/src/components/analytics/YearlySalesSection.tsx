import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Card,
  CardContent,
  Divider,
  Grid,
  Skeleton,
  Stack,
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
import { analyticsCount, analyticsMoney, compactRupee, sliceColor } from "../../utils/analytics";
import { useAnalyticsQuery } from "./reportStore";
import { ChartModeToggle, type ChartMode, DeltaChip, KpiTile } from "./AnalyticsSharedUi";

export default function YearlySalesSection() {
  const theme = useTheme();
  const [chartMode, setChartMode] = useState<ChartMode>("bar");

  const query = useAnalyticsQuery<AnalyticsOverview>(
    analyticsUrl("overview", { period: "all", trendGrain: "yearly", top: "5" }),
    true,
  );
  const overview = query.data;

  const { years, latestYear, prevYear, yoyPercent } = useMemo(() => {
    if (!overview || overview.trend.length === 0) {
      return { years: [], latestYear: null, prevYear: null, yoyPercent: null };
    }
    const total = overview.trend.reduce((s, p) => s + Number(p.value), 0);
    const enriched = overview.trend.map((p, idx) => {
      const revenueNum = Number(p.value);
      const prevRev = idx > 0 ? Number(overview.trend[idx - 1].value) : null;
      const yoy =
        prevRev && prevRev > 0 ? Math.round(((revenueNum - prevRev) / prevRev) * 1000) / 10 : null;
      return {
        ...p,
        revenueNum,
        share: total > 0 ? Math.round((revenueNum / total) * 1000) / 10 : 0,
        yoy,
        color: sliceColor(idx),
      };
    });
    const latest = enriched[enriched.length - 1] ?? null;
    const prev = enriched.length > 1 ? enriched[enriched.length - 2] : null;
    return {
      years: enriched,
      latestYear: latest,
      prevYear: prev,
      yoyPercent: latest?.yoy ?? null,
    };
  }, [overview]);

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: "space-between", alignItems: "center", mb: 2 }}
        >
          <Box>
            <Typography
              variant="h6"
              sx={{ fontWeight: 800, fontSize: { xs: "1.05rem", sm: "1.2rem" } }}
            >
              5. Yearly Sales & Year-over-Year (YoY)
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Annual performance across all recorded years
            </Typography>
          </Box>
          <ChartModeToggle value={chartMode} onChange={setChartMode} />
        </Stack>

        {query.error ? (
          <Alert severity="error">{query.error}</Alert>
        ) : (
          <Stack spacing={2}>
            <Grid container spacing={1.25}>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiTile
                  label="All-Time Revenue"
                  value={overview ? analyticsMoney(overview.summary.value) : "—"}
                  loading={query.loading}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiTile
                  label="Total Orders"
                  value={overview ? analyticsCount(overview.summary.purchases) : "—"}
                  loading={query.loading}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiTile
                  label="Total Items Sold"
                  value={overview ? analyticsCount(overview.summary.itemsSold) : "—"}
                  loading={query.loading}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <KpiTile
                  label={
                    latestYear
                      ? `${latestYear.label} vs ${prevYear?.label ?? "Prev"}`
                      : "YoY Growth"
                  }
                  value={latestYear ? analyticsMoney(latestYear.value) : "—"}
                  deltaPercent={yoyPercent}
                  deltaLabel="YoY"
                  loading={query.loading}
                />
              </Grid>
            </Grid>

            {query.loading ? (
              <Skeleton variant="rounded" height={220} />
            ) : years.length === 0 ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ py: 3, textAlign: "center" }}
              >
                No yearly sales recorded yet.
              </Typography>
            ) : (
              <>
                <Box sx={{ width: "100%", height: { xs: 210, sm: 240 } }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {chartMode === "pie" ? (
                      <PieChart>
                        <Pie
                          data={years}
                          dataKey="revenueNum"
                          nameKey="label"
                          innerRadius={48}
                          outerRadius={82}
                          paddingAngle={2}
                        >
                          {years.map((entry) => (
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
                      <LineChart data={years} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                        <YAxis tickFormatter={compactRupee} tick={{ fontSize: 11 }} width={58} />
                        <RechartsTooltip
                          formatter={(val: unknown) => [
                            analyticsMoney(String(val ?? 0)),
                            "Revenue",
                          ]}
                        />
                        <Line
                          type="monotone"
                          dataKey="revenueNum"
                          stroke={theme.palette.primary.main}
                          strokeWidth={2.5}
                        />
                      </LineChart>
                    ) : (
                      <BarChart data={years} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                        <YAxis tickFormatter={compactRupee} tick={{ fontSize: 11 }} width={58} />
                        <RechartsTooltip
                          formatter={(val: unknown) => [
                            analyticsMoney(String(val ?? 0)),
                            "Revenue",
                          ]}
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
                  {years.map((y) => (
                    <Stack
                      key={y.label}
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
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Box
                          sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: y.color }}
                        />
                        <div>
                          <Typography variant="body2" sx={{ fontWeight: 750 }}>
                            Year {y.label}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {analyticsCount(y.purchases)} orders · {y.share.toFixed(1)}% of total
                          </Typography>
                        </div>
                      </Stack>
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <DeltaChip percent={y.yoy} label="YoY" />
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>
                          {analyticsMoney(y.value)}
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
