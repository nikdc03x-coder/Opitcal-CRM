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
  formatTrendLabel,
  sliceColor,
} from "../../utils/analytics";
import { todayInIndia } from "../../utils/dates";
import { useAnalyticsQuery } from "./reportStore";
import { ChartModeToggle, type ChartMode, KpiTile } from "./AnalyticsSharedUi";

type QuarterSystem = "calendar" | "fy";
type QuarterKey = "Q1" | "Q2" | "Q3" | "Q4";

const YEARS = ["2026", "2025", "2024"];

function resolveQuarterApiParam(system: QuarterSystem, year: string, q: QuarterKey): string {
  if (system === "calendar") return `${year}-${q}`;
  // Indian Financial Year Quarters:
  // FY Q1 = Apr-Jun (calendar Q2 of startYear)
  // FY Q2 = Jul-Sep (calendar Q3 of startYear)
  // FY Q3 = Oct-Dec (calendar Q4 of startYear)
  // FY Q4 = Jan-Mar (calendar Q1 of startYear + 1)
  const yNum = Number(year);
  if (q === "Q1") return `${yNum}-Q2`;
  if (q === "Q2") return `${yNum}-Q3`;
  if (q === "Q3") return `${yNum}-Q4`;
  return `${yNum + 1}-Q1`;
}

const QUARTER_LABELS: Record<QuarterSystem, Record<QuarterKey, string>> = {
  calendar: {
    Q1: "Q1 (Jan – Mar)",
    Q2: "Q2 (Apr – Jun)",
    Q3: "Q3 (Jul – Sep)",
    Q4: "Q4 (Oct – Dec)",
  },
  fy: {
    Q1: "FY Q1 (Apr – Jun)",
    Q2: "FY Q2 (Jul – Sep)",
    Q3: "FY Q3 (Oct – Dec)",
    Q4: "FY Q4 (Jan – Mar)",
  },
};

export default function QuarterlySalesSection() {
  const theme = useTheme();
  const [system, setSystem] = useState<QuarterSystem>("calendar");
  const [year, setYear] = useState(() => todayInIndia().slice(0, 4));
  const [quarter, setQuarter] = useState<QuarterKey>(() => {
    const m = Number(todayInIndia().slice(5, 7));
    return `Q${Math.floor((m - 1) / 3) + 1}` as QuarterKey;
  });
  const [chartMode, setChartMode] = useState<ChartMode>("pie");

  const apiQuarter = resolveQuarterApiParam(system, year, quarter);
  const query = useAnalyticsQuery<AnalyticsOverview>(
    analyticsUrl("overview", {
      period: "selectedQuarter",
      quarter: apiQuarter,
      trendGrain: "monthly",
      top: "5",
    }),
    true,
  );
  const overview = query.data;

  const months = useMemo(() => {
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
              4. Quarterly Sales
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {QUARTER_LABELS[system][quarter]} ·{" "}
              {system === "fy"
                ? `FY ${year}-${String((Number(year) + 1) % 100).padStart(2, "0")}`
                : `Calendar ${year}`}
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
              value={system}
              onChange={(_, next: QuarterSystem | null) => {
                if (next) setSystem(next);
              }}
            >
              <ToggleButton value="calendar" sx={{ textTransform: "none", fontWeight: 650 }}>
                Calendar
              </ToggleButton>
              <ToggleButton value="fy" sx={{ textTransform: "none", fontWeight: 650 }}>
                Financial Year
              </ToggleButton>
            </ToggleButtonGroup>

            <TextField
              select
              size="small"
              label="Year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              sx={{ width: 110 }}
            >
              {YEARS.map((y) => (
                <MenuItem key={y} value={y}>
                  {system === "fy"
                    ? `FY ${y}-${String((Number(y) + 1) % 100).padStart(2, "0")}`
                    : y}
                </MenuItem>
              ))}
            </TextField>

            <ChartModeToggle value={chartMode} onChange={setChartMode} />
          </Stack>
        </Stack>

        {/* Quarter Selector Chips */}
        <Stack direction="row" spacing={0.75} sx={{ mb: 2, overflowX: "auto", pb: 0.5 }}>
          {(["Q1", "Q2", "Q3", "Q4"] as const).map((q) => (
            <Chip
              key={q}
              clickable
              label={QUARTER_LABELS[system][q]}
              color={quarter === q ? "primary" : "default"}
              variant={quarter === q ? "filled" : "outlined"}
              onClick={() => setQuarter(q)}
              sx={{ fontWeight: 700, height: 34, flexShrink: 0 }}
            />
          ))}
        </Stack>

        {query.error ? (
          <Alert severity="error">{query.error}</Alert>
        ) : (
          <Stack spacing={2}>
            <Grid container spacing={1.25}>
              <Grid size={{ xs: 6, md: 4 }}>
                <KpiTile
                  label="Quarter Revenue"
                  value={overview ? analyticsMoney(overview.summary.value) : "—"}
                  deltaPercent={overview?.previous?.change.percent}
                  deltaLabel="QoQ"
                  loading={query.loading}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 4 }}>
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
              <Grid size={{ xs: 12, md: 4 }}>
                <KpiTile
                  label="Previous Quarter Revenue"
                  value={overview?.previous ? analyticsMoney(overview.previous.summary.value) : "—"}
                  subtext={
                    overview?.previous
                      ? `${analyticsCount(overview.previous.summary.purchases)} orders`
                      : undefined
                  }
                  loading={query.loading}
                />
              </Grid>
            </Grid>

            {query.loading ? (
              <Skeleton variant="rounded" height={220} />
            ) : months.length === 0 ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ py: 3, textAlign: "center" }}
              >
                No sales recorded in {QUARTER_LABELS[system][quarter]}.
              </Typography>
            ) : (
              <>
                <Box sx={{ width: "100%", height: { xs: 220, sm: 250 } }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {chartMode === "pie" ? (
                      <PieChart>
                        <Pie
                          data={months}
                          dataKey="revenueNum"
                          nameKey="fullLabel"
                          innerRadius={48}
                          outerRadius={84}
                          paddingAngle={2}
                        >
                          {months.map((entry) => (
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
                      <LineChart data={months} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                        <XAxis dataKey="compactLabel" tick={{ fontSize: 11 }} />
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
                      <BarChart data={months} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                        <XAxis dataKey="compactLabel" tick={{ fontSize: 11 }} />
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
                  {months.map((m) => (
                    <Stack
                      key={m.label}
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
                          sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: m.color }}
                        />
                        <div>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {m.fullLabel}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {analyticsCount(m.purchases)} orders
                          </Typography>
                        </div>
                      </Stack>
                      <Box sx={{ textAlign: "right" }}>
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>
                          {analyticsMoney(m.value)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {m.share.toFixed(1)}%
                        </Typography>
                      </Box>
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
