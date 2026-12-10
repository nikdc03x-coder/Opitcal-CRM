/**
 * Optical CRM — Customers Page
 *
 * Search customer records quickly and open
 * the correct customer, even when mobile numbers repeat.
 *
 * Improvements:
 * - Cleaner search and results layout
 * - Debounced API requests
 * - Clear search and retry actions
 * - Responsive customer list
 * - Preserved search when returning from details
 * - Loading skeletons and empty states
 */

import { useEffect, useRef, useState } from "react";

import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";

import SearchOutlined from "@mui/icons-material/SearchOutlined";
import PersonAddOutlined from "@mui/icons-material/PersonAddOutlined";
import ArrowForwardOutlined from "@mui/icons-material/ArrowForwardOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import RefreshOutlined from "@mui/icons-material/RefreshOutlined";
import PeopleOutlineOutlined from "@mui/icons-material/PeopleOutlineOutlined";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import AddOutlined from "@mui/icons-material/AddOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";

import { Link, useLocation, useSearchParams } from "react-router";

import { searchCustomersWithMeta, type CustomerSearchResult } from "../services/customerApi";
import { getSwrData, setSwrData } from "../services/swrCache";
import { type CustomerSummary } from "../models/customer";
import { customerDetailsUrl } from "../utils/customerHistory";

// Display customer registration dates consistently.
function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// Generate initials without depending on profile photos.
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return "?";
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

function CustomerListSkeleton() {
  return (
    <Stack spacing={0}>
      {[1, 2, 3, 4].map((item) => (
        <Stack
          key={item}
          direction="row"
          spacing={2}

          sx={{
            alignItems: "center",
            px: { xs: 2, sm: 3 },
            py: 2,
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <Skeleton variant="circular" width={44} height={44} />

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Skeleton width="45%" height={24} />
            <Skeleton width="65%" height={20} />
          </Box>

          <Skeleton variant="rounded" width={24} height={24} />
        </Stack>
      ))}
    </Stack>
  );
}

export default function CustomersPage() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  // The URL remembers the last customer search.
  const search = params.get("search") ?? "";
  const swrKey = `customers:${search.trim()}`;
  const [retryCount, setRetryCount] = useState(0);
  const cachedForRender = retryCount === 0 ? getSwrData<CustomerSearchResult>(swrKey) : null;

  const [resultState, setResultState] = useState<{
    key: string;
    data: CustomerSummary[];
    totalCount: number;
    syncedAt: string | null;
  } | null>(() => {
    const initial = getSwrData<CustomerSearchResult>(swrKey);
    return initial
      ? {
          key: swrKey,
          data: initial.data.data,
          totalCount: initial.data.totalCount,
          syncedAt: initial.data.syncedAt ?? null,
        }
      : null;
  });
  const [fetching, setFetching] = useState(() => !getSwrData<CustomerSearchResult>(swrKey));
  const [error, setError] = useState("");

  const hasCurrentState = resultState?.key === swrKey;
  const customers = hasCurrentState
    ? resultState.data
    : (cachedForRender?.data.data ?? resultState?.data ?? []);
  const totalCount = hasCurrentState
    ? resultState.totalCount
    : (cachedForRender?.data.totalCount ?? resultState?.totalCount ?? 0);
  const lastUpdatedAt = hasCurrentState
    ? resultState.syncedAt
    : (cachedForRender?.data.syncedAt ?? resultState?.syncedAt ?? null);
  const loading = !error && !cachedForRender && (fetching || !hasCurrentState);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const sharedPhoneSet = new Set<string>();
  const seenPhones = new Set<string>();
  for (const c of customers) {
    const digits = (c.mobNumber ?? "").replace(/\D/g, "").slice(-10);
    if (digits.length === 10) {
      if (seenPhones.has(digits)) sharedPhoneSet.add(digits);
      else seenPhones.add(digits);
    }
  }

  // Focus the search input cleanly without causing aria-hidden race conditions on #root.
  useEffect(() => {
    const root = document.getElementById("root");
    if (root && root.getAttribute("aria-hidden") === "true") {
      const observer = new MutationObserver(() => {
        if (root.getAttribute("aria-hidden") !== "true") {
          observer.disconnect();
          searchInputRef.current?.focus();
        }
      });
      observer.observe(root, { attributes: true, attributeFilter: ["aria-hidden"] });
      return () => observer.disconnect();
    }

    searchInputRef.current?.focus();
  }, []);

  // Wait briefly while staff are typing.
  // Cancel older requests so slow responses cannot
  // overwrite results for newer search terms.

  useEffect(() => {
    const controller = new AbortController();
    const currentKey = `customers:${search.trim()}`;
    const hasCached = retryCount === 0 && Boolean(getSwrData<CustomerSearchResult>(currentKey));

    const timer = window.setTimeout(
      async () => {
        if (!hasCached) setFetching(true);
        setError("");

        try {
          const result = await searchCustomersWithMeta(search, controller.signal);

          if (!controller.signal.aborted) {
            const syncedAt = result.syncedAt ?? new Date().toISOString();
            setSwrData<CustomerSearchResult>(currentKey, { ...result, syncedAt }, 20_000);
            setResultState({
              key: currentKey,
              data: result.data,
              totalCount: result.totalCount,
              syncedAt,
            });
          }
        } catch (err) {
          if (!controller.signal.aborted && !hasCached) {
            setError(err instanceof Error ? err.message : "Unable to load customers.");
          }
        } finally {
          if (!controller.signal.aborted) {
            setFetching(false);
          }
        }
      },
      search ? 300 : 0,
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, retryCount]);

  function handleSearch(value: string) {
    const cleaned = value.slice(0, 150);

    // Don't restrict searching to 10 digits.
    // Partial mobile numbers are useful at the counter.
    setParams(cleaned ? { search: cleaned } : {}, { replace: true });

    // Immediately show loading feedback for new searches when uncached.
    setError("");
    setFetching(true);
  }

  function clearSearch() {
    setParams({}, { replace: true });
    setError("");
    setFetching(true);
  }

  function retrySearch() {
    setError("");
    setFetching(true);
    setRetryCount((previous) => previous + 1);
  }

  return (
    <Box sx={{ maxWidth: 1180, mx: "auto", pb: 5 }}>
      <Stack spacing={2.5}>
        {location.state?.success && (
          <Alert severity="success">{String(location.state.success)}</Alert>
        )}
        {/* PAGE HEADER */}

        <Stack
          direction={{ xs: "column", sm: "row" }}

          spacing={2}
          sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}
        >
          <Box>
            <Typography
              variant="h4"
              sx={{
                fontWeight: 800,
                letterSpacing: "-0.5px",
              }}
            >
              Customers
            </Typography>

            <Stack
              direction="row"
              spacing={1}
              sx={{ mt: 0.75, alignItems: "center", flexWrap: "wrap" }}
            >
              <Typography variant="body2" color="text.secondary">
                Find customers and manage their optical records.
              </Typography>
              {!loading && totalCount > 0 && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${totalCount} total`}
                  sx={{ fontWeight: 600, height: 22 }}
                />
              )}
              {lastUpdatedAt && (
                <Tooltip title="Click to refresh customer list">
                  <Chip
                    size="small"
                    variant="outlined"
                    color="success"
                    icon={<RefreshOutlined sx={{ fontSize: 14 }} />}
                    label={`Live · ${new Date(lastUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`}
                    onClick={retrySearch}
                    sx={{ cursor: "pointer", fontWeight: 600, height: 22 }}
                  />
                </Tooltip>
              )}
            </Stack>
          </Box>

          <Button
            component={Link}
            to="/customers/new"
            variant="contained"
            startIcon={<PersonAddOutlined />}
            sx={{
              borderRadius: 2,
              fontWeight: 700,
              textTransform: "none",
              alignSelf: {
                xs: "stretch",
                sm: "auto",
              },
            }}
          >
            Add Customer
          </Button>
        </Stack>

        {/* CUSTOMER SEARCH */}

        <Card
          variant="outlined"
          sx={{
            position: "sticky",
            top: { xs: 60, md: 72 },
            zIndex: (t) => t.zIndex.appBar - 1,
            borderRadius: 3,
            overflow: "visible",
            bgcolor: "background.paper",
          }}
        >
          <CardContent
            sx={{
              p: { xs: 2, sm: 2.5 },
              "&:last-child": {
                pb: { xs: 2, sm: 2.5 },
              },
            }}
          >
            <Stack spacing={1.5}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Search Customer Records
              </Typography>

              <TextField
                fullWidth
                inputRef={searchInputRef}
                autoComplete="off"
                label="Customer Name or Mobile Number"
                placeholder="Type a name or mobile number"
                value={search}
                onChange={(event) => handleSearch(event.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchOutlined color="action" />
                      </InputAdornment>
                    ),
                    endAdornment: search ? (
                      <InputAdornment position="end">
                        <Tooltip title="Clear search">
                          <IconButton size="small" aria-label="Clear search" onClick={clearSearch}>
                            <CloseOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </InputAdornment>
                    ) : undefined,
                  },
                }}
              />

              <Stack
                direction={{ xs: "column", sm: "row" }}

                spacing={0.5}
                sx={{ justifyContent: "space-between" }}
              >
                <Typography variant="caption" color="text.secondary">
                  Search by full name, partial name or mobile.
                </Typography>

                <Typography variant="caption" color="text.secondary">
                  Each customer has a separate record.
                </Typography>
              </Stack>
            </Stack>
          </CardContent>
        </Card>

        {/* RESULTS CARD */}

        <Card
          variant="outlined"
          sx={{
            borderRadius: 3,
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              px: { xs: 2, sm: 3 },
              py: 2,
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            <Stack
              direction="row"

              spacing={1}
              sx={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {search.trim() ? "Search Results" : "Customer Records"}
                </Typography>

                <Typography variant="caption" color="text.secondary">
                  Select a customer to view their details.
                </Typography>
              </Box>

              <Stack
                direction="row"

                spacing={1}
                sx={{ alignItems: "center" }}
              >
                {!loading && !error && (
                  <Chip size="small" variant="outlined" label={`${customers.length} shown`} />
                )}

                <Tooltip title="Refresh customer list">
                  <span>
                    <IconButton
                      aria-label="Refresh customers"
                      size="small"
                      disabled={loading}
                      onClick={retrySearch}
                    >
                      {loading ? (
                        <CircularProgress size={18} />
                      ) : (
                        <RefreshOutlined fontSize="small" />
                      )}
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            </Stack>
          </Box>

          {/* LOADING STATE */}

          {loading ? (
            <CustomerListSkeleton />
          ) : error ? (
            /* ERROR STATE */

            <Box sx={{ p: 3 }}>
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>

              <Button variant="outlined" startIcon={<RefreshOutlined />} onClick={retrySearch}>
                Try Again
              </Button>
            </Box>
          ) : customers.length === 0 ? (
            /* EMPTY STATE */

            <Box
              sx={{
                px: 3,
                py: 6,
                textAlign: "center",
              }}
            >
              <Box
                sx={{
                  width: 64,
                  height: 64,
                  borderRadius: 3,
                  bgcolor: "action.hover",
                  color: "text.secondary",
                  mx: "auto",
                  mb: 2,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <PeopleOutlineOutlined fontSize="large" />
              </Box>

              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                {search.trim() ? "No Matching Customers" : "No Customers Available"}
              </Typography>

              <Typography
                variant="body2"
                color="text.secondary"
                sx={{
                  mt: 1,
                  mb: 2.5,
                  maxWidth: 380,
                  mx: "auto",
                }}
              >
                {search.trim()
                  ? "Try a different spelling, name or mobile number."
                  : "Add your first customer to start managing optical records."}
              </Typography>

              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1}

                sx={{ justifyContent: "center" }}
              >
                {search.trim() && (
                  <Button variant="outlined" onClick={clearSearch}>
                    Clear Search
                  </Button>
                )}

                <Button
                  component={Link}
                  to="/customers/new"
                  variant="contained"
                  startIcon={<PersonAddOutlined />}
                >
                  Add Customer
                </Button>
              </Stack>
            </Box>
          ) : (
            /* CUSTOMER RESULTS */

            <List disablePadding>
              {customers.map((customer, index) => (
                <ListItem
                  key={customer.id}
                  disablePadding
                  divider={index !== customers.length - 1}
                  sx={{ flexWrap: { xs: "wrap", sm: "nowrap" } }}
                >
                  <ListItemButton
                    component={Link}
                    to={customerDetailsUrl(customer.id, search)}
                    sx={{
                      px: { xs: 2, sm: 3 },
                      py: 1.75,
                      alignItems: "center",
                      gap: 1,
                      transition: "background-color 0.15s",
                      "&:hover": {
                        bgcolor: "action.hover",
                      },
                      "&:focus-visible": {
                        outline: "2px solid",
                        outlineColor: "primary.main",
                        outlineOffset: -2,
                      },
                    }}
                  >
                    {/* CUSTOMER INITIALS */}

                    <ListItemAvatar sx={{ minWidth: 54 }}>
                      <Avatar
                        sx={{
                          width: 42,
                          height: 42,
                          bgcolor: "action.selected",
                          color: (theme) =>
                            theme.palette.mode === "dark" ? "primary.light" : "primary.main",
                          fontWeight: 700,
                          fontSize: "0.9rem",
                        }}
                      >
                        {getInitials(customer.name)}
                      </Avatar>
                    </ListItemAvatar>

                    {/* CUSTOMER DETAILS */}

                    <ListItemText
                      disableTypography
                      sx={{ minWidth: 0 }}
                      primary={
                        <Typography
                          variant="subtitle1"
                          sx={{
                            fontWeight: 700,
                            overflowWrap: "anywhere",
                          }}
                        >
                          {customer.name}
                        </Typography>
                      }
                      secondary={
                        <Stack
                          direction="row"

                          sx={{
                            alignItems: "center",
                            flexWrap: "wrap",
                            columnGap: 1.5,
                            rowGap: 0.5,
                            mt: 0.5,
                          }}
                        >
                          <Stack
                            direction="row"

                            spacing={0.5}
                            sx={{ alignItems: "center" }}
                          >
                            <PhoneOutlined sx={{ fontSize: 15 }} />

                            <Typography variant="body2" color="text.secondary">
                              {customer.mobNumber || "No mobile number"}
                            </Typography>
                          </Stack>

                          <Typography variant="caption" color="text.secondary">
                            Added {formatDate(customer.createdAt)}
                          </Typography>

                          {customer.mobNumber &&
                            sharedPhoneSet.has(
                              customer.mobNumber.replace(/\D/g, "").slice(-10),
                            ) && (
                              <Chip
                                size="small"
                                variant="outlined"
                                label="Family / Shared phone"
                                sx={{ height: 20, fontSize: "0.7rem" }}
                              />
                            )}
                        </Stack>
                      }
                    />

                    {/* OPEN CUSTOMER */}

                    <ArrowForwardOutlined color="action" fontSize="small" />
                  </ListItemButton>
                  <Stack
                    direction="row"
                    spacing={0.5}
                    sx={{
                      alignItems: "center",
                      flexShrink: 0,
                      px: { xs: 1.5, sm: 2 },
                      pb: { xs: 1, sm: 0 },
                    }}
                  >
                    {customer.mobNumber && /\d{4,}/.test(customer.mobNumber) && (
                      <>
                        <Tooltip title={`Call ${customer.name}`}>
                          <IconButton
                            component="a"
                            href={`tel:${customer.mobNumber.replace(/[^\d+]/g, "")}`}
                            aria-label={`Call ${customer.name}`}
                            size="small"
                            sx={{ width: 40, height: 40, border: 1, borderColor: "divider" }}
                          >
                            <PhoneOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={`WhatsApp ${customer.name}`}>
                          <IconButton
                            component="a"
                            href={`https://wa.me/${(() => {
                              const d = customer.mobNumber.replace(/\D/g, "");
                              return d.length === 10 ? `91${d}` : d;
                            })()}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`WhatsApp ${customer.name}`}
                            size="small"
                            color="success"
                            sx={{ width: 40, height: 40, border: 1, borderColor: "divider" }}
                          >
                            <WhatsAppIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                    <Button
                      component={Link}
                      to={customerDetailsUrl(customer.id, search, true)}
                      startIcon={<AddOutlined />}
                      aria-label={`New Purchase for ${customer.name}`}
                      sx={{ flexShrink: 0, minHeight: 40 }}
                    >
                      New Purchase
                    </Button>
                  </Stack>
                </ListItem>
              ))}
            </List>
          )}
        </Card>

        {/* SMALL WORKFLOW TIP */}

        <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>
          Tip: Search before adding a customer to check for existing records.
        </Typography>
      </Stack>
    </Box>
  );
}
