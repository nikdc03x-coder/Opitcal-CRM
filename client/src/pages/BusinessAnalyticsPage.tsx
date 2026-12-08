import { Box, Chip, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import RefreshOutlined from "@mui/icons-material/RefreshOutlined";

import { AnalyticsDataProvider } from "../components/analytics/AnalyticsData";
import { useAnalyticsRefresh } from "../components/analytics/reportStore";
import SectionErrorBoundary from "../components/common/SectionErrorBoundary";
import DailySalesSection from "../components/analytics/DailySalesSection";
import WeeklySalesSection from "../components/analytics/WeeklySalesSection";
import MonthlySalesSection from "../components/analytics/MonthlySalesSection";
import QuarterlySalesSection from "../components/analytics/QuarterlySalesSection";
import YearlySalesSection from "../components/analytics/YearlySalesSection";
import OpticalInsightsSection from "../components/analytics/OpticalInsightsSection";
import { formatShortDate } from "../utils/analytics";
import { todayInIndia } from "../utils/dates";

const SECTIONS = [
  { id: "sec-daily", label: "1. Daily" },
  { id: "sec-weekly", label: "2. Weekly" },
  { id: "sec-monthly", label: "3. Monthly" },
  { id: "sec-quarterly", label: "4. Quarterly" },
  { id: "sec-yearly", label: "5. Yearly" },
  { id: "sec-insights", label: "6. Insights (Pie)" },
] as const;

function AnalyticsWorkspace() {
  const refresh = useAnalyticsRefresh();
  const today = todayInIndia();

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: 1360,
        mx: "auto",
        pb: 6,
        minWidth: 0,
        overflowX: "clip",
      }}
    >
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          pt: { xs: 1, md: 2 },
          pb: 1.5,
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            component="h1"
            sx={{
              fontSize: { xs: "1.35rem", md: "1.75rem" },
              fontWeight: 800,
              letterSpacing: "-0.03em",
            }}
          >
            Business Analytics
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            Today: {formatShortDate(today)} (IST) · Server-aggregated NeonDB reports
          </Typography>
        </Box>

        <Tooltip title="Refresh all analytics">
          <IconButton
            onClick={refresh}
            aria-label="Refresh analytics"
            sx={{ border: 1, borderColor: "divider", width: 44, height: 44 }}
          >
            <RefreshOutlined />
          </IconButton>
        </Tooltip>
      </Stack>

      {/* Quick Section Jump Bar */}
      <Stack
        direction="row"
        spacing={0.75}
        sx={{
          overflowX: "auto",
          pb: 1.5,
          mb: 1,
          "&::-webkit-scrollbar": { display: "none" },
          scrollbarWidth: "none",
        }}
      >
        {SECTIONS.map((sec) => (
          <Chip
            key={sec.id}
            clickable
            label={sec.label}
            variant="outlined"
            onClick={() => jumpTo(sec.id)}
            sx={{ fontWeight: 700, height: 34, flexShrink: 0 }}
          />
        ))}
      </Stack>

      <Stack spacing={2.5}>
        <Box id="sec-daily" sx={{ scrollMarginTop: 80 }}>
          <SectionErrorBoundary title="Daily Sales">
            <DailySalesSection />
          </SectionErrorBoundary>
        </Box>

        <Box id="sec-weekly" sx={{ scrollMarginTop: 80 }}>
          <SectionErrorBoundary title="Weekly Sales">
            <WeeklySalesSection />
          </SectionErrorBoundary>
        </Box>

        <Box id="sec-monthly" sx={{ scrollMarginTop: 80 }}>
          <SectionErrorBoundary title="Monthly Sales">
            <MonthlySalesSection />
          </SectionErrorBoundary>
        </Box>

        <Box id="sec-quarterly" sx={{ scrollMarginTop: 80 }}>
          <SectionErrorBoundary title="Quarterly Sales">
            <QuarterlySalesSection />
          </SectionErrorBoundary>
        </Box>

        <Box id="sec-yearly" sx={{ scrollMarginTop: 80 }}>
          <SectionErrorBoundary title="Yearly Sales">
            <YearlySalesSection />
          </SectionErrorBoundary>
        </Box>

        <Box id="sec-insights" sx={{ scrollMarginTop: 80 }}>
          <SectionErrorBoundary title="Optical Insights">
            <OpticalInsightsSection />
          </SectionErrorBoundary>
        </Box>
      </Stack>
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
