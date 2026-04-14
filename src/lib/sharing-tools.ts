/**
 * Sharing chat tools — let Ultron create/manage shareable links from chat.
 *
 * Wire into chat-tools.ts:
 *   1. import { SHARING_TOOLS, executeSharingTool } from "@/lib/sharing-tools";
 *   2. ...SHARING_TOOLS in CHAT_TOOLS array
 *   3. case "share_create":
 *      case "share_list":
 *      case "share_revoke":
 *      case "share_stats":
 *        return executeSharingTool(name, args, ctx);
 */

import type { ToolContext } from "@/lib/chat-tools";
import {
  createShareLink,
  listUserLinks,
  revokeShareLink,
  getLinkStats,
  type ResourceType,
} from "@/lib/sharing";

const VALID_TYPES: ResourceType[] = [
  "file",
  "note",
  "chat",
  "agreement",
  "deal",
  "document",
  "canvas",
  "custom",
];

export const SHARING_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "share_create",
      description:
        "Create a shareable public link for a resource (file, note, chat, agreement, deal). Returns a URL the user can send to others. Supports password protection, expiration, email gating, download control, and watermarks.",
      parameters: {
        type: "object",
        properties: {
          resource_type: {
            type: "string",
            enum: VALID_TYPES,
            description:
              "Type of resource being shared (file/note/chat/agreement/deal/document/canvas/custom).",
          },
          resource_id: {
            type: "string",
            description: "ID of the resource to share (brain_files.id, note id, etc.).",
          },
          name: {
            type: "string",
            description: "Optional friendly name for the link (e.g. 'Q4 Report for Acme').",
          },
          password: {
            type: "string",
            description: "Optional password viewers must enter to access the link.",
          },
          expires_in_days: {
            type: "number",
            description: "Optional: link expires after N days.",
          },
          email_protected: {
            type: "boolean",
            description: "If true, viewers must enter their email before access.",
          },
          email_verified: {
            type: "boolean",
            description: "If true, viewers receive an OTP to verify their email (implies email_protected).",
          },
          allow_list: {
            type: "array",
            items: { type: "string" },
            description:
              "Only allow these emails or domains (e.g. ['user@acme.com','@partner.io']).",
          },
          deny_list: {
            type: "array",
            items: { type: "string" },
            description: "Block these emails or domains.",
          },
          allow_download: {
            type: "boolean",
            description: "Allow downloading the underlying file (default: true).",
          },
          enable_notification: {
            type: "boolean",
            description: "Email the owner when someone views the link (default: true).",
          },
          enable_watermark: {
            type: "boolean",
            description: "Apply a watermark when displaying the resource.",
          },
          watermark_text: {
            type: "string",
            description: "Watermark text (e.g. viewer email or 'CONFIDENTIAL').",
          },
          max_views: {
            type: "number",
            description: "Optional: link stops working after N views.",
          },
        },
        required: ["resource_type", "resource_id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "share_list",
      description:
        "List the user's active shareable links. Optionally filter by resource type or resource id.",
      parameters: {
        type: "object",
        properties: {
          resource_type: {
            type: "string",
            enum: VALID_TYPES,
            description: "Filter by resource type.",
          },
          resource_id: {
            type: "string",
            description: "Filter by specific resource id.",
          },
          include_archived: {
            type: "boolean",
            description: "Include revoked/archived links (default: false).",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "share_revoke",
      description:
        "Revoke (archive) a shared link so it stops working. Use link_id from share_list.",
      parameters: {
        type: "object",
        properties: {
          link_id: { type: "string", description: "The share link id." },
        },
        required: ["link_id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "share_stats",
      description:
        "Get view analytics for a share link: total views, unique viewers, downloads, recent activity.",
      parameters: {
        type: "object",
        properties: {
          link_id: { type: "string", description: "The share link id." },
        },
        required: ["link_id"],
      },
    },
  },
];

export async function executeSharingTool(
  name: string,
  args: Record<string, unknown>,
  ctx?: ToolContext
): Promise<string> {
  if (!ctx) return "Internal error: no database context.";

  switch (name) {
    case "share_create": {
      const resourceType = args.resource_type as ResourceType;
      const resourceId = args.resource_id as string;
      if (!resourceType || !resourceId) {
        return "Error: resource_type and resource_id are required.";
      }
      if (!VALID_TYPES.includes(resourceType)) {
        return `Error: invalid resource_type. Must be one of: ${VALID_TYPES.join(", ")}`;
      }

      try {
        const watermarkText = args.watermark_text as string | undefined;
        const { slug, url, id } = await createShareLink(ctx.supabase, {
          userId: ctx.userId,
          resourceType,
          resourceId,
          name: args.name as string | undefined,
          password: args.password as string | undefined,
          expiresInDays: args.expires_in_days as number | undefined,
          emailProtected: args.email_protected as boolean | undefined,
          emailVerified: args.email_verified as boolean | undefined,
          allowList: args.allow_list as string[] | undefined,
          denyList: args.deny_list as string[] | undefined,
          allowDownload: args.allow_download as boolean | undefined,
          enableNotification: args.enable_notification as boolean | undefined,
          enableWatermark:
            (args.enable_watermark as boolean | undefined) || !!watermarkText,
          watermarkConfig: watermarkText
            ? { text: watermarkText, opacity: 0.15 }
            : undefined,
          maxViews: args.max_views as number | undefined,
        });
        return `Share link created: ${url}\n\nID: ${id}\nSlug: ${slug}\nType: ${resourceType}${args.password ? "\nPassword protected: yes" : ""}${args.expires_in_days ? `\nExpires in: ${args.expires_in_days} days` : ""}${args.email_protected ? "\nEmail gate: on" : ""}`;
      } catch (err) {
        return `Failed to create link: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    case "share_list": {
      try {
        const links = await listUserLinks(ctx.supabase, ctx.userId, {
          resourceType: args.resource_type as ResourceType | undefined,
          resourceId: args.resource_id as string | undefined,
          includeArchived: !!args.include_archived,
        });
        if (links.length === 0) return "No shared links found.";

        const baseUrl =
          process.env.NEXT_PUBLIC_APP_URL || "https://ultron.nexity.network";
        const lines = links.slice(0, 30).map((l) => {
          const flags = [
            l.password_hash ? "pwd" : null,
            l.email_protected ? "email" : null,
            l.expires_at ? `expires ${new Date(l.expires_at).toISOString().slice(0, 10)}` : null,
            l.is_archived ? "archived" : null,
          ].filter(Boolean);
          return `\u2022 [${l.id.slice(0, 8)}] ${l.name || `${l.resource_type} ${l.resource_id.slice(0, 8)}`} \u2014 ${baseUrl}/s/${l.slug} \u2014 ${l.view_count} views${flags.length ? ` (${flags.join(", ")})` : ""}`;
        });
        return `Shared links (${links.length}):\n${lines.join("\n")}`;
      } catch (err) {
        return `Failed to list: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    case "share_revoke": {
      const linkId = args.link_id as string;
      if (!linkId) return "Error: link_id is required.";
      try {
        await revokeShareLink(ctx.supabase, linkId, ctx.userId);
        return `Link ${linkId.slice(0, 8)} revoked. It will no longer work for viewers.`;
      } catch (err) {
        return `Failed to revoke: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    case "share_stats": {
      const linkId = args.link_id as string;
      if (!linkId) return "Error: link_id is required.";
      try {
        const stats = await getLinkStats(ctx.supabase, linkId, ctx.userId);
        const recent = stats.recentViews
          .slice(0, 10)
          .map(
            (v) =>
              `  - ${v.email || "(anonymous)"}${v.name ? ` (${v.name})` : ""} \u2014 ${new Date(v.viewedAt).toISOString()}${v.country ? ` [${v.country}]` : ""}${v.durationMs ? ` \u2014 ${Math.round(v.durationMs / 1000)}s` : ""}`
          )
          .join("\n");
        return `Link ${linkId.slice(0, 8)} stats:\n\u2022 Total views: ${stats.totalViews}\n\u2022 Unique viewers: ${stats.uniqueViewers}\n\u2022 Downloads: ${stats.totalDownloads}${recent ? `\n\nRecent views:\n${recent}` : ""}`;
      } catch (err) {
        return `Failed to get stats: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    default:
      return `Unknown sharing tool: ${name}`;
  }
}
