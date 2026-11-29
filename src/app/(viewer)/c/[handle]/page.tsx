import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getChannelProfile } from "@/lib/viewer/data";
import { ChannelProfileView } from "@/components/viewer/channel-profile";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const channel = await getChannelProfile(handle);
  if (!channel) return { title: "Channel not found" };
  return {
    title: channel.name,
    description: channel.bio ?? undefined,
    openGraph: { title: channel.name, description: channel.bio ?? undefined, images: channel.avatarUrl ? [channel.avatarUrl] : [] },
  };
}

export default async function ChannelPage({ params }: Props) {
  const { handle } = await params;
  const channel = await getChannelProfile(handle);
  if (!channel) notFound();
  return <ChannelProfileView channel={channel} />;
}
