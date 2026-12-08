import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import { useNavigate } from "react-router";

import { searchCustomers } from "../../../services/customerApi";
import type { CustomerSummary } from "../../../models/customer";
import { formatCalendarDate } from "./customerDetailHelpers";

export default function CustomerLookupBar({
  currentCustomerId,
  currentPhone,
}: {
  currentCustomerId: string;
  currentPhone: string | null;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [familyMatches, setFamilyMatches] = useState<CustomerSummary[]>([]);

  // Check if other customers share the same phone number (family members)
  useEffect(() => {
    const cleanPhone = (currentPhone ?? "").replace(/\D/g, "");
    if (cleanPhone.length < 7 || cleanPhone === "9999999999") {
      return;
    }
    const controller = new AbortController();
    searchCustomers(cleanPhone.slice(-10), controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) {
          setFamilyMatches(found.filter((c) => c.id !== currentCustomerId));
        }
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      controller.abort();
      setFamilyMatches([]);
    };
  }, [currentCustomerId, currentPhone]);

  // Debounced instant phone/name search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      searchCustomers(trimmed, controller.signal)
        .then((found) => {
          if (!controller.signal.aborted) {
            setResults(found);
            setOpen(true);
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setError(err instanceof Error ? err.message : "Lookup failed.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <Box sx={{ position: "relative" }}>
      <Stack spacing={1}>
        <TextField
          fullWidth
          size="small"
          label="Quick Lookup by Phone or Name"
          placeholder="Type phone number or customer name to switch..."
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            if (val.trim().length < 2) {
              setResults([]);
              setLoading(false);
              setError("");
              setOpen(false);
            }
          }}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          slotProps={{
            htmlInput: { inputMode: "search" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlined fontSize="small" color="action" />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  {loading && <CircularProgress size={16} sx={{ mr: 0.5 }} />}
                  {query && (
                    <IconButton
                      size="small"
                      aria-label="Clear lookup"
                      onClick={() => {
                        setQuery("");
                        setResults([]);
                        setOpen(false);
                      }}
                    >
                      <CloseOutlined fontSize="small" />
                    </IconButton>
                  )}
                </InputAdornment>
              ),
            },
          }}
          sx={{ bgcolor: "background.paper", borderRadius: 2 }}
        />

        {/* Family / Shared-Phone Quick Switcher */}
        {familyMatches.length > 0 && (
          <Stack
            direction="row"
            spacing={0.75}
            sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.5 }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 650 }}>
              Same Phone ({familyMatches.length}):
            </Typography>
            {familyMatches.slice(0, 5).map((member) => (
              <Chip
                key={member.id}
                size="small"
                clickable
                icon={<PersonOutlined fontSize="small" />}
                label={`${member.name}${member._count?.records ? ` (${member._count.records})` : ""}`}
                variant="outlined"
                onClick={() => {
                  setOpen(false);
                  setQuery("");
                  navigate(`/customers/${member.id}`);
                }}
                sx={{ fontWeight: 600 }}
              />
            ))}
          </Stack>
        )}
      </Stack>

      {open && query.trim().length >= 2 && (
        <Paper
          elevation={6}
          variant="outlined"
          sx={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            mt: 0.5,
            zIndex: (t) => t.zIndex.modal,
            maxHeight: 280,
            overflowY: "auto",
            borderRadius: 2,
          }}
        >
          {error ? (
            <Alert severity="error" sx={{ m: 1 }}>
              {error}
            </Alert>
          ) : results.length === 0 && !loading ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: "center" }}>
              No matching customers found for "{query.trim()}".
            </Typography>
          ) : (
            <List disablePadding dense>
              {results.map((item) => (
                <ListItemButton
                  key={item.id}
                  selected={item.id === currentCustomerId}
                  onClick={() => {
                    setOpen(false);
                    setQuery("");
                    navigate(`/customers/${item.id}`);
                  }}
                >
                  <ListItemText
                    primary={
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {item.name}
                        </Typography>
                        {item._count && (
                          <Chip
                            size="small"
                            label={`${item._count.records} orders`}
                            sx={{ height: 20, fontSize: "0.7rem" }}
                          />
                        )}
                      </Stack>
                    }
                    secondary={`${item.mobNumber || "No phone"} · Added ${formatCalendarDate(item.createdAt)}`}
                  />
                </ListItemButton>
              ))}
            </List>
          )}
        </Paper>
      )}
    </Box>
  );
}
