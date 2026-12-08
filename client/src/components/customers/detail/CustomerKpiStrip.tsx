import { Card, CardContent, Grid, Typography } from "@mui/material";
import type { CustomerDetails, CustomerRecord } from "../../../models/customer";
import { countItemsInRecord, formatCalendarDate, formatMoney } from "./customerDetailHelpers";

function KpiTile({ label, value, subtext }: { label: string; value: string; subtext: string }) {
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
        <Typography
          sx={{
            fontSize: { xs: "1.1rem", sm: "1.35rem" },
            fontWeight: 800,
            mt: 0.25,
            lineHeight: 1.2,
            overflowWrap: "anywhere",
          }}
        >
          {value}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: "block" }}>
          {subtext}
        </Typography>
      </CardContent>
    </Card>
  );
}

export default function CustomerKpiStrip({
  customer,
  sortedRecords,
  totalSpend,
}: {
  customer: CustomerDetails;
  sortedRecords: CustomerRecord[];
  totalSpend: number;
}) {
  const totalItems = sortedRecords.reduce((sum, r) => sum + countItemsInRecord(r), 0);
  const latestRecord = sortedRecords[0] ?? null;

  const activeSequence =
    customer.reminderSequences?.find(
      (s) => s.status === "SCHEDULED" || s.status === "IN_PROGRESS",
    ) ??
    customer.reminderSequences?.[0] ??
    null;

  const latestOrder = latestRecord?.order ?? null;

  return (
    <Grid container spacing={1.25}>
      <Grid size={{ xs: 6, md: 3 }}>
        <KpiTile
          label="Total Spend"
          value={formatMoney(totalSpend)}
          subtext={
            sortedRecords.length ? `Latest: ${formatMoney(latestRecord?.mrp)}` : "No purchases yet"
          }
        />
      </Grid>
      <Grid size={{ xs: 6, md: 3 }}>
        <KpiTile
          label="Orders & Items"
          value={`${sortedRecords.length} orders`}
          subtext={`${totalItems} optical items purchased`}
        />
      </Grid>
      <Grid size={{ xs: 6, md: 3 }}>
        <KpiTile
          label="Next Checkup Due"
          value={
            activeSequence ? formatCalendarDate(activeSequence.eligibilityDate) : "Not scheduled"
          }
          subtext={`Last visit: ${formatCalendarDate(latestRecord?.purchaseDate ?? customer.createdAt)}`}
        />
      </Grid>
      <Grid size={{ xs: 6, md: 3 }}>
        <KpiTile
          label="Latest Order Status"
          value={latestOrder ? latestOrder.status : "Completed / Walk-in"}
          subtext={
            latestOrder
              ? `Order #${latestOrder.orderNumber}${latestOrder.expectedDeliveryDate ? ` · Due ${formatCalendarDate(latestOrder.expectedDeliveryDate)}` : ""}`
              : `${customer.prescriptions.length} Rx on file`
          }
        />
      </Grid>
    </Grid>
  );
}
