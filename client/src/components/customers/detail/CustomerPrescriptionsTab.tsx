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
  Stack,
  Typography,
} from "@mui/material";
import EditOutlined from "@mui/icons-material/EditOutlined";
import ExpandMoreOutlined from "@mui/icons-material/ExpandMoreOutlined";
import PictureAsPdfOutlined from "@mui/icons-material/PictureAsPdfOutlined";
import PrintOutlined from "@mui/icons-material/PrintOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { Link } from "react-router";

import type { CustomerDetails, Prescription } from "../../../models/customer";
import { prescriptionHtml } from "../../../utils/customerDocuments";
import { ClinicalPrescriptionTable, PrescriptionComparison } from "./ClinicalRxView";
import { formatCalendarDate } from "./customerDetailHelpers";

export default function CustomerPrescriptionsTab({
  customer,
  prescriptions,
  editUrl,
  busy,
  documentMessage,
  onPrint,
  onDownloadPdf,
  onWhatsAppPdf,
}: {
  customer: CustomerDetails;
  prescriptions: Prescription[];
  editUrl: string;
  busy: boolean;
  documentMessage: string;
  onPrint: (html: string) => void;
  onDownloadPdf: (html: string, filename: string) => Promise<void>;
  onWhatsAppPdf: (html: string, filename: string) => Promise<void>;
}) {
  const [showHistory, setShowHistory] = useState(false);

  if (prescriptions.length === 0) {
    return (
      <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
        <CardContent sx={{ py: 4, textAlign: "center" }}>
          <VisibilityOutlined color="disabled" sx={{ fontSize: 40, mb: 1 }} />
          <Typography variant="body2" color="text.secondary">
            No optical prescriptions recorded for this customer yet.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  const latest = prescriptions[0];
  const older = prescriptions.slice(1);
  const latestHtml = prescriptionHtml(customer, latest);
  const filename = `${customer.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-prescription.pdf`;

  return (
    <Stack spacing={2.5}>
      {documentMessage && <Alert severity="info">{documentMessage}</Alert>}

      {/* Latest Prescription Hero Card */}
      <Card
        variant="outlined"
        sx={{ borderRadius: 2.5, borderWidth: 2, borderColor: "primary.main" }}
      >
        <CardContent sx={{ p: { xs: 1.75, sm: 2.5 } }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1}
            sx={{ justifyContent: "space-between", alignItems: { sm: "center" }, mb: 2 }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Chip
                size="small"
                color="primary"
                label="Latest Prescription"
                sx={{ fontWeight: 700 }}
              />
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 650 }}>
                Recorded {formatCalendarDate(latest.createdAt)}
              </Typography>
            </Stack>

            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 0.75 }}>
              <Button
                size="small"
                startIcon={<PrintOutlined />}
                onClick={() => onPrint(latestHtml)}
              >
                Print
              </Button>
              <Button
                size="small"
                variant="outlined"
                disabled={busy}
                startIcon={<PictureAsPdfOutlined />}
                onClick={() => void onDownloadPdf(latestHtml, filename)}
              >
                PDF
              </Button>
              <Button
                size="small"
                variant="contained"
                color="success"
                disabled={busy}
                startIcon={<WhatsAppIcon />}
                onClick={() => void onWhatsAppPdf(latestHtml, filename)}
              >
                WhatsApp
              </Button>
              <Button
                size="small"
                component={Link}
                to={`${editUrl}${editUrl.includes("?") ? "&" : "?"}tab=prescription&prescriptionId=${latest.id}`}
                startIcon={<EditOutlined />}
              >
                Edit
              </Button>
            </Stack>
          </Stack>

          <ClinicalPrescriptionTable prescription={latest} />
        </CardContent>
      </Card>

      {/* Expandable Historical Prescriptions */}
      {older.length > 0 && (
        <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
          <CardContent sx={{ p: { xs: 1.75, sm: 2.25 } }}>
            <Button
              fullWidth
              onClick={() => setShowHistory((prev) => !prev)}
              endIcon={
                <ExpandMoreOutlined
                  sx={{
                    transform: showHistory ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 150ms",
                  }}
                />
              }
              sx={{ justifyContent: "space-between", fontWeight: 750 }}
            >
              Previous Prescriptions ({older.length})
            </Button>
            <Collapse in={showHistory} unmountOnExit>
              <Stack spacing={2} sx={{ mt: 2 }}>
                {older.map((rx, idx) => (
                  <Box key={rx.id}>
                    <Divider sx={{ mb: 1.5 }} />
                    <Stack
                      direction="row"
                      sx={{ justifyContent: "space-between", alignItems: "center", mb: 1 }}
                    >
                      <Typography variant="subtitle2" sx={{ fontWeight: 750 }}>
                        Rx #{prescriptions.length - (idx + 1)} · {formatCalendarDate(rx.createdAt)}
                      </Typography>
                      <Button
                        size="small"
                        component={Link}
                        to={`${editUrl}${editUrl.includes("?") ? "&" : "?"}tab=prescription&prescriptionId=${rx.id}`}
                        startIcon={<EditOutlined />}
                      >
                        Edit
                      </Button>
                    </Stack>
                    <ClinicalPrescriptionTable prescription={rx} />
                  </Box>
                ))}
              </Stack>
            </Collapse>
          </CardContent>
        </Card>
      )}

      <PrescriptionComparison prescriptions={prescriptions} />
    </Stack>
  );
}
