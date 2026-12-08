import {
  Card,
  CardContent,
  Chip,
  Skeleton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import BarChartOutlined from "@mui/icons-material/BarChartOutlined";
import PieChartOutlineOutlined from "@mui/icons-material/PieChartOutlineOutlined";
import ShowChartOutlined from "@mui/icons-material/ShowChartOutlined";
import TrendingDownOutlined from "@mui/icons-material/TrendingDownOutlined";
import TrendingUpOutlined from "@mui/icons-material/TrendingUpOutlined";

export type ChartMode = "pie" | "bar" | "line";

export function DeltaChip({
  percent,
  label,
}: {
  percent: number | null | undefined;
  label?: string;
}) {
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

export function KpiTile({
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
      <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontWeight: 650, display: "block" }}
        >
          {label}
        </Typography>
        {loading ? (
          <Skeleton variant="text" width="75%" height={34} sx={{ mt: 0.5 }} />
        ) : (
          <Typography
            sx={{
              fontSize: { xs: "1.1rem", sm: "1.35rem" },
              fontWeight: 800,
              mt: 0.35,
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

export function ChartModeToggle({
  value,
  onChange,
  modes = ["bar", "line", "pie"],
  ariaLabel = "Chart display mode",
}: {
  value: ChartMode;
  onChange: (next: ChartMode) => void;
  modes?: ChartMode[];
  ariaLabel?: string;
}) {
  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={value}
      onChange={(_, next: ChartMode | null) => {
        if (next) onChange(next);
      }}
      aria-label={ariaLabel}
    >
      {modes.includes("pie") && (
        <ToggleButton value="pie" aria-label="Pie chart" sx={{ px: 1, minHeight: 34 }}>
          <PieChartOutlineOutlined fontSize="small" />
        </ToggleButton>
      )}
      {modes.includes("bar") && (
        <ToggleButton value="bar" aria-label="Bar chart" sx={{ px: 1, minHeight: 34 }}>
          <BarChartOutlined fontSize="small" />
        </ToggleButton>
      )}
      {modes.includes("line") && (
        <ToggleButton value="line" aria-label="Line chart" sx={{ px: 1, minHeight: 34 }}>
          <ShowChartOutlined fontSize="small" />
        </ToggleButton>
      )}
    </ToggleButtonGroup>
  );
}
