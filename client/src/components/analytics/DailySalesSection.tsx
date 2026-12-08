import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Divider,
  Grid,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CalendarTodayOutlined from "@mui/icons-material/CalendarTodayOutlined";
import ExpandMoreOutlined from "@mui/icons-material/ExpandMoreOutlined";
import { Link } from "react-router";

import type { AnalyticsOverview, AnalyticsPurchases } from "../../models/analytics";
import { analyticsUrl } from "../../services/analyticsApi";
import { analyticsCount, analyticsMoney, formatShortDate } from "../../utils/analytics";
import { todayInIndia } from "../../utils/dates";
import { useAnalyticsQuery } from "./reportStore";
import { KpiTile } from "./AnalyticsSharedUi";

export default function DailySalesSection() {
  const today = todayInIndia();
  const [selectedDate, setSelectedDate] = useState(today);
  const [showTransactions, setShowTransactions] = useState(false);

  const overviewQuery = useAnalyticsQuery<AnalyticsOverview>(
    analyticsUrl("overview", { period: "date", date: selectedDate, top: "5" }),
    true,
  );
  const txQuery = useAnalyticsQuery<AnalyticsPurchases>(
    analyticsUrl("purchases", { period: "date", date: selectedDate, page: 1, pageSize: 50 }),
    showTransactions,
  );

  const overview = overviewQuery.data;
  const summary = overview?.summary;
  const prevChange = overview?.previous?.change;

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.25}
          sx={{ justifyContent: "space-between", alignItems: { sm: "center" }, mb: 2 }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <CalendarTodayOutlined color="primary" fontSize="small" />
            <Box>
              <Typography
                variant="h6"
                sx={{ fontWeight: 800, fontSize: { xs: "1.05rem", sm: "1.2rem" } }}
              >
                1. Daily Sales {selectedDate === today ? "(Today)" : ""}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatShortDate(selectedDate)} · IST shop calendar
              </Typography>
            </Box>
          </Stack>

          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.75 }}
          >
            <Chip
              size="small"
              clickable
              label="Today"
              color={selectedDate === today ? "primary" : "default"}
              variant={selectedDate === today ? "filled" : "outlined"}
              onClick={() => setSelectedDate(today)}
              sx={{ fontWeight: 700, height: 34 }}
            />
            <TextField
              type="date"
              size="small"
              label="Pick Date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 165 }}
            />
          </Stack>
        </Stack>

        {overviewQuery.error ? (
          <Alert severity="error">{overviewQuery.error}</Alert>
        ) : (
          <Grid container spacing={1.25}>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiTile
                label="Daily Revenue"
                value={summary ? analyticsMoney(summary.value) : "—"}
                deltaPercent={prevChange?.percent}
                deltaLabel="vs yesterday"
                loading={overviewQuery.loading}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiTile
                label="Total Orders"
                value={summary ? analyticsCount(summary.purchases) : "—"}
                subtext={
                  prevChange
                    ? `${prevChange.purchases >= 0 ? "+" : ""}${prevChange.purchases} vs yesterday`
                    : undefined
                }
                loading={overviewQuery.loading}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiTile
                label="Items Sold"
                value={summary ? analyticsCount(summary.itemsSold) : "—"}
                subtext={
                  summary ? `${summary.frames} frames · ${summary.lenses} lenses` : undefined
                }
                loading={overviewQuery.loading}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <KpiTile
                label="Average Order Value"
                value={summary ? analyticsMoney(summary.average) : "—"}
                subtext={summary ? `Highest: ${analyticsMoney(summary.highest)}` : undefined}
                loading={overviewQuery.loading}
              />
            </Grid>
          </Grid>
        )}

        <Divider sx={{ my: 2 }} />
        <Button
          size="small"
          onClick={() => setShowTransactions((prev) => !prev)}
          endIcon={
            <ExpandMoreOutlined
              sx={{
                transform: showTransactions ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 150ms",
              }}
            />
          }
          sx={{ fontWeight: 700 }}
        >
          {showTransactions ? "Hide" : "View"} Day&apos;s Transactions (
          {summary ? summary.purchases : "…"})
        </Button>

        <Collapse in={showTransactions} unmountOnExit>
          <Box sx={{ mt: 1.5 }}>
            {txQuery.loading ? (
              <Skeleton variant="rounded" height={120} />
            ) : txQuery.error ? (
              <Alert severity="error">{txQuery.error}</Alert>
            ) : txQuery.data && txQuery.data.rows.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                No sales recorded on {formatShortDate(selectedDate)}.
              </Typography>
            ) : (
              <Stack spacing={1}>
                {txQuery.data?.rows.map((row) => (
                  <Stack
                    key={row.id}
                    direction="row"
                    sx={{
                      justifyContent: "space-between",
                      alignItems: "center",
                      p: 1.25,
                      borderRadius: 2,
                      border: 1,
                      borderColor: "divider",
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        component={Link}
                        to={`/customers/${row.customerId}`}
                        variant="body2"
                        sx={{ fontWeight: 750, color: "primary.main", textDecoration: "none" }}
                      >
                        {row.customerName}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block" }}
                      >
                        {[row.frame, row.lens].filter(Boolean).join(" + ") ||
                          "Custom Optical Order"}
                      </Typography>
                    </Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800, flexShrink: 0 }}>
                      {analyticsMoney(row.mrp)}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            )}
          </Box>
        </Collapse>
      </CardContent>
    </Card>
  );
}
