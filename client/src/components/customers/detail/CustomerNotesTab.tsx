import { Button, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import EditOutlined from "@mui/icons-material/EditOutlined";
import StickyNote2Outlined from "@mui/icons-material/StickyNote2Outlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { Link } from "react-router";

import type { CustomerDetails } from "../../../models/customer";
import { formatCalendarDate } from "./customerDetailHelpers";

export default function CustomerNotesTab({
  customer,
  editUrl,
}: {
  customer: CustomerDetails;
  editUrl: string;
}) {
  const sequences = customer.reminderSequences ?? [];

  return (
    <Stack spacing={2}>
      <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
        <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "center", mb: 1.5 }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <StickyNote2Outlined color="primary" />
              <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
                Staff Notes & Reference
              </Typography>
            </Stack>
            <Button
              size="small"
              variant="outlined"
              component={Link}
              to={`${editUrl}${editUrl.includes("?") ? "&" : "?"}tab=personal`}
              startIcon={<EditOutlined />}
            >
              Edit Notes
            </Button>
          </Stack>

          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>Reference:</strong> {customer.reference || "Not recorded"}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-wrap" }}>
            {customer.notes || "No internal staff notes added yet."}
          </Typography>
        </CardContent>
      </Card>

      <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
        <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "center", mb: 1.5 }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <WhatsAppIcon color="success" />
              <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>
                Eye Checkup Reminders
              </Typography>
            </Stack>
            <Button size="small" component={Link} to="/reminders">
              Open Reminders
            </Button>
          </Stack>

          {sequences.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No checkup reminder sequence scheduled for this customer.
            </Typography>
          ) : (
            <Stack spacing={1}>
              {sequences.map((seq) => (
                <Stack
                  key={seq.id}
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
                  <div>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      Due {formatCalendarDate(seq.eligibilityDate)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Step {seq.currentStep} of 3
                    </Typography>
                  </div>
                  <Chip size="small" label={seq.status} color="primary" variant="outlined" />
                </Stack>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
