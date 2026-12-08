import { useState } from "react";
import {
  Alert,
  Box,
  Card,
  CardContent,
  Grid,
  LinearProgress,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import {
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

import type { AnalyticsOverview } from "../../models/analytics";
import { analyticsUrl } from "../../services/analyticsApi";
import { analyticsCount, analyticsMoney, sliceColor } from "../../utils/analytics";
import { useAnalyticsQuery } from "./reportStore";
import { ChartModeToggle, type ChartMode } from "./AnalyticsSharedUi";

function InsightPieOrBarCard({
  title,
  subtitle,
  items,
  loading,
}: {
  title: string;
  subtitle: string;
  items: { name: string; count: number; share: number; extra?: string; colorKey?: string }[];
  loading: boolean;
}) {
  const [mode, setMode] = useState<ChartMode>("pie");
  const max = Math.max(...items.map((i) => i.count), 1);

  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.25 } }}>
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
          <ChartModeToggle value={mode} onChange={setMode} modes={["pie", "bar"]} />
        </Stack>

        {loading ? (
          <Skeleton variant="rounded" height={200} />
        ) : items.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
            No data available.
          </Typography>
        ) : mode === "pie" ? (
          <Stack spacing={1.25}>
            <Box sx={{ width: "100%", height: 195 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={items}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {items.map((item, idx) => (
                      <Cell key={item.name} fill={sliceColor(idx, item.colorKey ?? item.name)} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(val: unknown) => [analyticsCount(Number(val ?? 0)), "Count"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </Box>
            <Stack spacing={0.6}>
              {items.map((item, idx) => (
                <Stack
                  key={item.name}
                  direction="row"
                  sx={{ justifyContent: "space-between", alignItems: "center" }}
                >
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                    <Box
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        bgcolor: sliceColor(idx, item.colorKey ?? item.name),
                        flexShrink: 0,
                      }}
                    />
                    <Typography variant="caption" sx={{ fontWeight: 650 }} noWrap>
                      {item.name}
                    </Typography>
                  </Stack>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontWeight: 700, flexShrink: 0 }}
                  >
                    {analyticsCount(item.count)} ({item.share.toFixed(1)}%)
                    {item.extra ? ` · ${item.extra}` : ""}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </Stack>
        ) : (
          <Stack spacing={1.25}>
            {items.map((item, idx) => (
              <Box key={item.name}>
                <Stack
                  direction="row"
                  sx={{ justifyContent: "space-between", mb: 0.4 }}
                  spacing={1}
                >
                  <Typography variant="caption" sx={{ fontWeight: 650 }} noWrap>
                    {item.name}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontWeight: 700, flexShrink: 0 }}
                  >
                    {analyticsCount(item.count)} ({item.share.toFixed(1)}%)
                  </Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={(item.count / max) * 100}
                  sx={{
                    height: 8,
                    borderRadius: 4,
                    bgcolor: "action.hover",
                    "& .MuiLinearProgress-bar": {
                      borderRadius: 4,
                      bgcolor: sliceColor(idx, item.colorKey ?? item.name),
                    },
                  }}
                />
              </Box>
            ))}
            <Box sx={{ width: "100%", height: 150, mt: 1 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={items} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <RechartsTooltip />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {items.map((item, idx) => (
                      <Cell key={item.name} fill={sliceColor(idx, item.colorKey ?? item.name)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Box>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

export default function OpticalInsightsSection() {
  const query = useAnalyticsQuery<AnalyticsOverview>(
    analyticsUrl("overview", { period: "all", top: "8" }),
    true,
  );
  const overview = query.data;

  const mixItems =
    overview?.mix.map((m) => ({
      name: m.name === "Unclassified" ? "Not Specified" : m.name,
      colorKey: m.name,
      count: m.purchases,
      share: m.share,
    })) ?? [];

  const frameItems =
    overview?.frames.map((f) => ({
      name: f.name === "Unclassified" ? "Not Specified" : f.name,
      count: f.purchases,
      share: f.share,
    })) ?? [];

  const lensItems =
    overview?.lenses.map((l) => ({
      name: l.name === "Unclassified" ? "Not Specified" : l.name,
      count: l.purchases,
      share: l.share,
    })) ?? [];

  const totalCustomers = overview ? overview.newCustomers + overview.repeatCustomers : 0;
  const newVsRepeatItems = overview
    ? [
        {
          name: "New Customers",
          count: overview.newCustomers,
          share: totalCustomers ? (overview.newCustomers / totalCustomers) * 100 : 0,
        },
        {
          name: "Repeat Customers",
          count: overview.repeatCustomers,
          share: totalCustomers ? (overview.repeatCustomers / totalCustomers) * 100 : 0,
        },
      ]
    : [];

  const genderItems =
    overview?.genderRevenue
      .filter((g) => g.customers > 0)
      .map((g) => ({
        name: g.name,
        count: g.customers,
        share: g.share,
        extra: analyticsMoney(g.revenue),
      })) ?? [];

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
        <Box sx={{ mb: 2 }}>
          <Typography
            variant="h6"
            sx={{ fontWeight: 800, fontSize: { xs: "1.05rem", sm: "1.2rem" } }}
          >
            6. Optical Insights & Category Breakdown (Pie-First)
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Frames, Lenses, New vs. Repeat customers, and Gender ratio — toggle any card between Pie
            and Bar
          </Typography>
        </Box>

        {query.error ? (
          <Alert severity="error">{query.error}</Alert>
        ) : (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <InsightPieOrBarCard
                title="Purchase Mix (Frame vs Lens)"
                subtitle="Frame + Lens, Frame Only, Lens Only"
                items={mixItems}
                loading={query.loading}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <InsightPieOrBarCard
                title="New vs. Repeat Customers"
                subtitle="Customer retention breakdown"
                items={newVsRepeatItems}
                loading={query.loading}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <InsightPieOrBarCard
                title="Top Frame Types"
                subtitle="Most popular spectacle frames"
                items={frameItems}
                loading={query.loading}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <InsightPieOrBarCard
                title="Top Lens Types"
                subtitle="Most popular optical lenses"
                items={lensItems}
                loading={query.loading}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <InsightPieOrBarCard
                title="Customer Gender Ratio"
                subtitle="Count, share & revenue contribution"
                items={genderItems}
                loading={query.loading}
              />
            </Grid>
          </Grid>
        )}
      </CardContent>
    </Card>
  );
}
