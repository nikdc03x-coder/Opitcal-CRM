import {
  Avatar,
  Box,
  Button,
  Chip,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import AddOutlined from "@mui/icons-material/AddOutlined";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { Link } from "react-router";

import type { CustomerDetails } from "../../../models/customer";
import { formatCalendarDate, whatsappUrl } from "./customerDetailHelpers";

export default function CustomerProfileHeader({
  customer,
  totalSpend,
  lastVisitDate,
  editUrl,
  onAddPurchase,
  onDeleteCustomer,
}: {
  customer: CustomerDetails;
  totalSpend: number;
  lastVisitDate: string | null;
  editUrl: string;
  onAddPurchase: () => void;
  onDeleteCustomer: () => void;
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const initials = customer.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const tierLabel =
    totalSpend >= 10000
      ? "VIP Patron"
      : customer.records.length > 1
        ? "Repeat Customer"
        : "New Customer";

  const waHref = whatsappUrl(customer.mobNumber);
  const telHref = customer.mobNumber ? `tel:${customer.mobNumber.replace(/[^\d+]/g, "")}` : null;

  return (
    <Paper
      variant="outlined"
      sx={{
        position: { md: "sticky" },
        top: { md: 72 },
        zIndex: (t) => t.zIndex.appBar - 2,
        borderRadius: 3,
        p: { xs: 1.5, sm: 2.25 },
        bgcolor: "background.paper",
      }}
    >
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={1.5}
        sx={{ justifyContent: "space-between", alignItems: { xs: "stretch", md: "center" } }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", minWidth: 0, flex: 1 }}>
          <Avatar
            sx={{
              width: { xs: 48, sm: 58 },
              height: { xs: 48, sm: 58 },
              bgcolor: "primary.main",
              fontWeight: 800,
              fontSize: { xs: "1.1rem", sm: "1.35rem" },
              flexShrink: 0,
            }}
          >
            {initials || <PersonOutlined />}
          </Avatar>

          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack
              direction="row"
              spacing={0.75}
              sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.5 }}
            >
              <Typography
                variant="h5"
                sx={{
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  fontSize: { xs: "1.2rem", sm: "1.5rem" },
                  overflowWrap: "anywhere",
                }}
              >
                {customer.name}
              </Typography>
              <Chip
                size="small"
                label={tierLabel}
                sx={{
                  height: 22,
                  fontWeight: 700,
                  fontSize: "0.72rem",
                  bgcolor:
                    totalSpend >= 10000
                      ? isDark
                        ? "rgba(245, 158, 11, 0.18)"
                        : "#FEF3C7"
                      : isDark
                        ? "rgba(59, 130, 246, 0.18)"
                        : "#EFF6FF",
                  color:
                    totalSpend >= 10000
                      ? isDark
                        ? "#FCD34D"
                        : "#92400E"
                      : isDark
                        ? "#93C5FD"
                        : "#1D4ED8",
                }}
              />
            </Stack>

            <Stack
              direction="row"
              spacing={1}
              sx={{
                mt: 0.5,
                flexWrap: "wrap",
                alignItems: "center",
                gap: 0.75,
                color: "text.secondary",
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 650, color: "text.primary" }}>
                {customer.mobNumber || "No phone"}
              </Typography>
              {customer.gender && (
                <Typography variant="caption" color="text.secondary">
                  · {customer.gender}
                </Typography>
              )}
              {customer.ageAtRecording != null && (
                <Typography variant="caption" color="text.secondary">
                  · Age {customer.ageAtRecording}
                </Typography>
              )}
              <Typography variant="caption" color="text.secondary">
                · Last visit: {formatCalendarDate(lastVisitDate ?? customer.createdAt)}
              </Typography>
            </Stack>
          </Box>
        </Stack>

        {/* Quick Actions Row */}
        <Stack
          direction="row"
          spacing={0.75}
          sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.75 }}
        >
          {telHref && (
            <Tooltip title="Call customer">
              <IconButton
                component="a"
                href={telHref}
                aria-label="Call customer"
                sx={{ width: 42, height: 42, border: 1, borderColor: "divider" }}
              >
                <PhoneOutlined fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          {waHref && (
            <Tooltip title="Message on WhatsApp">
              <IconButton
                component="a"
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp customer"
                color="success"
                sx={{ width: 42, height: 42, border: 1, borderColor: "divider" }}
              >
                <WhatsAppIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          <Button
            variant="contained"
            startIcon={<AddOutlined />}
            onClick={onAddPurchase}
            sx={{ minHeight: 42, fontWeight: 700, flex: { xs: 1, sm: "none" } }}
          >
            New Purchase
          </Button>

          <Button
            component={Link}
            to={editUrl}
            variant="outlined"
            startIcon={<EditOutlined />}
            sx={{ minHeight: 42, fontWeight: 650 }}
          >
            Edit
          </Button>

          <Tooltip title="Move customer to Trash">
            <IconButton
              color="error"
              aria-label="Delete customer"
              onClick={onDeleteCustomer}
              sx={{ width: 42, height: 42, border: 1, borderColor: "divider" }}
            >
              <DeleteOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>
    </Paper>
  );
}
