import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  IconButton,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ContentCopyOutlined from "@mui/icons-material/ContentCopyOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import LinkOutlined from "@mui/icons-material/LinkOutlined";
import SaveOutlined from "@mui/icons-material/SaveOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import { updateShortLink, type ShortLinkItem } from "../../services/reminderApi";

interface ShortLinksSettingsCardProps {
  links: ShortLinkItem[];
  isLocalhost: boolean;
  onUpdated: (message: string) => void;
  onError: (message: string) => void;
}

export default function ShortLinksSettingsCard({
  links,
  isLocalhost,
  onUpdated,
  onError,
}: ShortLinksSettingsCardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftSlug, setDraftSlug] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTargetUrl, setDraftTargetUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const startEdit = (item: ShortLinkItem) => {
    setEditingId(item.id);
    setDraftSlug(item.slug);
    setDraftTitle(item.title);
    setDraftTargetUrl(item.targetUrl);
  };

  const handleSave = async (id: string) => {
    try {
      setSaving(true);
      await updateShortLink(id, {
        slug: draftSlug,
        title: draftTitle,
        targetUrl: draftTargetUrl,
      });
      setEditingId(null);
      onUpdated("Short link updated successfully.");
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Failed to update short link");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: ShortLinkItem) => {
    try {
      await updateShortLink(item.id, { isActive: !item.isActive });
      onUpdated(`Short link /r/${item.slug} ${!item.isActive ? "enabled" : "disabled"}.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Failed to toggle short link");
    }
  };

  const handleCopy = async (item: ShortLinkItem) => {
    try {
      await navigator.clipboard.writeText(item.shortUrl);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      onError("Failed to copy short link");
    }
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3, p: 3, maxWidth: 800, mt: 3 }}>
      <Stack spacing={2.5}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Box>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <LinkOutlined color="primary" />
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Built-in Short Links (<code>/r/:slug</code>)
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Use <code>{"{{reviewLink}}"}</code> and <code>{"{{instaLink}}"}</code> in templates to
              send clean, short URLs with click tracking.
            </Typography>
          </Box>
        </Box>

        {isLocalhost && (
          <Alert severity="warning">
            <strong>Localhost Short Links Active:</strong> <code>PUBLIC_APP_URL</code> in{" "}
            <code>server/.env</code> is unset or points to <code>localhost</code>. Set your live
            domain (e.g. <code>https://crm.yourdomain.com</code>) before sending{" "}
            <code>{"{{reviewLink}}"}</code> or <code>{"{{instaLink}}"}</code> to real customers.
          </Alert>
        )}

        <Stack spacing={1.5}>
          {links.map((item) => {
            const isEditing = editingId === item.id;
            return (
              <Card key={item.id} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                {isEditing ? (
                  <Stack spacing={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                      <TextField
                        size="small"
                        label="Title"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        sx={{ flex: 1 }}
                      />
                      <TextField
                        size="small"
                        label="Slug (lowercase a-z, 0-9, -)"
                        value={draftSlug}
                        onChange={(e) => setDraftSlug(e.target.value)}
                        sx={{ width: { xs: "100%", sm: 220 } }}
                      />
                    </Stack>
                    <TextField
                      size="small"
                      fullWidth
                      label="Target URL (preserves query params & #ebo=1)"
                      value={draftTargetUrl}
                      onChange={(e) => setDraftTargetUrl(e.target.value)}
                    />
                    <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                      <Button
                        size="small"
                        startIcon={<CloseOutlined />}
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<SaveOutlined />}
                        disabled={saving}
                        onClick={() => void handleSave(item.id)}
                      >
                        Save
                      </Button>
                    </Stack>
                  </Stack>
                ) : (
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1.5}
                    sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.5 }}
                      >
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          {item.title}
                        </Typography>
                        <Chip
                          size="small"
                          label={`${item.clickCount} clicks`}
                          color="info"
                          variant="outlined"
                        />
                        {item.slug === "review" && (
                          <Chip size="small" label="{{reviewLink}}" variant="outlined" />
                        )}
                        {item.slug === "insta" && (
                          <Chip size="small" label="{{instaLink}}" variant="outlined" />
                        )}
                      </Stack>
                      <Typography
                        variant="body2"
                        sx={{
                          fontFamily: "monospace",
                          color: "primary.main",
                          mt: 0.5,
                          wordBreak: "break-all",
                        }}
                      >
                        {item.shortUrl}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          display: "block",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        → {item.targetUrl}
                      </Typography>
                    </Box>

                    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                      <Tooltip title={copiedId === item.id ? "Copied!" : "Copy Short Link"}>
                        <IconButton size="small" onClick={() => void handleCopy(item)}>
                          <ContentCopyOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Edit Link">
                        <IconButton size="small" onClick={() => startEdit(item)}>
                          <EditOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={item.isActive ? "Active" : "Disabled"}>
                        <Switch
                          size="small"
                          checked={item.isActive}
                          onChange={() => void handleToggleActive(item)}
                        />
                      </Tooltip>
                    </Stack>
                  </Stack>
                )}
              </Card>
            );
          })}
        </Stack>
      </Stack>
    </Card>
  );
}
