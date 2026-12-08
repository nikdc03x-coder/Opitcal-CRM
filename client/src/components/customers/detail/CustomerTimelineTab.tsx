import { Box, Button, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import StickyNote2Outlined from "@mui/icons-material/StickyNote2Outlined";

import type { CustomerDetails, CustomerRecord, Prescription } from "../../../models/customer";
import { getPurchaseFlag } from "../../../utils/customerHistory";
import { formatCalendarDate, formatMoney, purchaseFlagInfo } from "./customerDetailHelpers";

type TimelineEvent =
  | { kind: "PURCHASE"; id: string; date: string; record: CustomerRecord }
  | { kind: "RX"; id: string; date: string; rx: Prescription };

export default function CustomerTimelineTab({
  customer,
  sortedRecords,
  sortedPrescriptions,
  onSelectPurchaseTab,
  onSelectRxTab,
}: {
  customer: CustomerDetails;
  sortedRecords: CustomerRecord[];
  sortedPrescriptions: Prescription[];
  onSelectPurchaseTab: () => void;
  onSelectRxTab: () => void;
}) {
  const events: TimelineEvent[] = [
    ...sortedRecords.map((record) => ({
      kind: "PURCHASE" as const,
      id: `p-${record.id}`,
      date: record.purchaseDate ?? record.createdAt,
      record,
    })),
    ...sortedPrescriptions.map((rx) => ({
      kind: "RX" as const,
      id: `rx-${rx.id}`,
      date: rx.createdAt,
      rx,
    })),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  return (
    <Stack spacing={2}>
      {(customer.reference || customer.notes) && (
        <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
          <CardContent sx={{ p: { xs: 1.75, sm: 2.25 } }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
              <StickyNote2Outlined color="primary" fontSize="small" />
              <Typography variant="subtitle2" sx={{ fontWeight: 750 }}>
                Staff Notes & Reference
              </Typography>
            </Stack>
            {customer.reference && (
              <Typography variant="body2" sx={{ mb: 0.5 }}>
                <strong>Reference:</strong> {customer.reference}
              </Typography>
            )}
            {customer.notes && (
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-wrap" }}>
                {customer.notes}
              </Typography>
            )}
          </CardContent>
        </Card>
      )}

      {events.length === 0 ? (
        <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
          <CardContent sx={{ py: 4, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary">
              No visits, purchases, or prescriptions recorded for this customer yet.
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={1.25}>
          {events.map((ev) => {
            if (ev.kind === "PURCHASE") {
              const r = ev.record;
              const flag = purchaseFlagInfo[getPurchaseFlag(r)];
              return (
                <Card key={ev.id} variant="outlined" sx={{ borderRadius: 2.5 }}>
                  <CardContent
                    sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}
                  >
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1}
                      sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}
                    >
                      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                        <ReceiptLongOutlined color="primary" fontSize="small" />
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 750 }}>
                            Purchase · {formatCalendarDate(ev.date)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {[r.specsType, r.lensType].filter(Boolean).join(" + ") ||
                              "Custom Optical Order"}
                          </Typography>
                        </Box>
                      </Stack>
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Chip
                          size="small"
                          label={flag.label}
                          color={flag.color}
                          variant="outlined"
                        />
                        {r.order && (
                          <Chip
                            size="small"
                            label={r.order.status}
                            color="info"
                            variant="outlined"
                          />
                        )}
                        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                          {formatMoney(r.mrp)}
                        </Typography>
                        <Button size="small" onClick={onSelectPurchaseTab}>
                          Details
                        </Button>
                      </Stack>
                    </Stack>
                  </CardContent>
                </Card>
              );
            }

            return (
              <Card key={ev.id} variant="outlined" sx={{ borderRadius: 2.5 }}>
                <CardContent
                  sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}
                >
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1}
                    sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}
                  >
                    <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                      <VisibilityOutlined color="secondary" fontSize="small" />
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 750 }}>
                          Eye Prescription Recorded · {formatCalendarDate(ev.date)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          RE SPH {ev.rx.reDistSph ?? "—"} · LE SPH {ev.rx.leDistSph ?? "—"}
                        </Typography>
                      </Box>
                    </Stack>
                    <Button size="small" onClick={onSelectRxTab}>
                      View Rx
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}
