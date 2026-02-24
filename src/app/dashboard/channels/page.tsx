"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { ChannelConnection } from "@/lib/supabase";
import ChannelCard from "@/components/ChannelCard";
import { MessageCircle, Hash, Phone } from "lucide-react";

export default function ChannelsPage() {
  const [channels, setChannels] = useState<ChannelConnection[]>([]);
  const [workspaceCode, setWorkspaceCode] = useState("UTR-XXXXXX");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchChannels() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      const [channelsRes, profileRes] = await Promise.all([
        supabase.from("channel_connections").select("*").eq("user_id", session.user.id),
        fetch("/api/profile", {
          headers: session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {},
        }).then(r => r.ok ? r.json() : { profile: null }),
      ]);

      if (channelsRes.data) setChannels(channelsRes.data);
      if (profileRes.profile?.workspace_code) setWorkspaceCode(profileRes.profile.workspace_code);
      setLoading(false);
    }
    fetchChannels();
  }, []);

  function isConnected(channel: string): boolean {
    return channels.some((c) => c.channel === channel && c.status === "connected");
  }

  function getChannelUserId(channel: string): string | null {
    const conn = channels.find((c) => c.channel === channel && c.status === "connected");
    return conn?.channel_user_id || null;
  }

  if (loading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-surface rounded w-36" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-48 bg-surface rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-text-primary">Channels</h1>
        <p className="text-text-secondary text-sm mt-1">
          Connect your messaging platforms to access Ultron from anywhere
        </p>
      </div>

      <div className="card p-4 border-secondary/20 bg-secondary/5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-text-primary font-medium">Your Workspace Code</p>
            <p className="text-xs text-text-secondary mt-0.5">
              Use this code to link your messaging channels to Ultron
            </p>
          </div>
          <code className="text-lg font-mono font-bold text-secondary bg-surface px-4 py-2 rounded-lg border border-border">
            {workspaceCode}
          </code>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ChannelCard
          channel="telegram"
          name="Telegram"
          description="Access Ultron through Telegram bot"
          icon={<MessageCircle className="w-6 h-6 text-white" />}
          connected={isConnected("telegram")}
          channelUserId={getChannelUserId("telegram")}
          workspaceCode={workspaceCode}
        />
        <ChannelCard
          channel="slack"
          name="Slack"
          description="Add Ultron to your Slack workspace"
          icon={<Hash className="w-6 h-6 text-white" />}
          connected={isConnected("slack")}
          channelUserId={getChannelUserId("slack")}
          workspaceCode={workspaceCode}
        />
        <ChannelCard
          channel="whatsapp"
          name="WhatsApp"
          description="Chat with Ultron on WhatsApp"
          icon={<Phone className="w-6 h-6 text-white" />}
          connected={isConnected("whatsapp")}
          channelUserId={getChannelUserId("whatsapp")}
          workspaceCode={workspaceCode}
        />
      </div>
    </div>
  );
}
