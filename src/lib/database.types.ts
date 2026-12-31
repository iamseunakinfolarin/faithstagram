export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          details: Json
          entity: string
          entity_id: string | null
          id: number
        }
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          details?: Json
          entity: string
          entity_id?: string | null
          id?: never
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          details?: Json
          entity?: string
          entity_id?: string | null
          id?: never
        }
        Relationships: []
      }
      candidates: {
        Row: {
          created_at: string
          external_id: string
          id: string
          platform: Database["public"]["Enums"]["clip_platform"]
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["candidate_status"]
          suggest_count: number
          updated_at: string
          url: string
        }
        Insert: {
          created_at?: string
          external_id: string
          id?: string
          platform: Database["public"]["Enums"]["clip_platform"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["candidate_status"]
          suggest_count?: number
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          external_id?: string
          id?: string
          platform?: Database["public"]["Enums"]["clip_platform"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["candidate_status"]
          suggest_count?: number
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      channels: {
        Row: {
          avatar_path: string | null
          bio: string | null
          claimed_at: string | null
          contact_email: string | null
          created_at: string
          follower_count: number
          handle: string
          id: string
          instagram_handle: string | null
          kind: Database["public"]["Enums"]["channel_kind"]
          ministry_status: Database["public"]["Enums"]["ministry_status"]
          name: string
          status: Database["public"]["Enums"]["channel_status"]
          stories_per_day: number
          tiktok_handle: string | null
          updated_at: string
          verified: boolean
          workspace_id: string
          youtube_channel_id: string | null
        }
        Insert: {
          avatar_path?: string | null
          bio?: string | null
          claimed_at?: string | null
          contact_email?: string | null
          created_at?: string
          follower_count?: number
          handle: string
          id?: string
          instagram_handle?: string | null
          kind?: Database["public"]["Enums"]["channel_kind"]
          ministry_status?: Database["public"]["Enums"]["ministry_status"]
          name: string
          status?: Database["public"]["Enums"]["channel_status"]
          stories_per_day?: number
          tiktok_handle?: string | null
          updated_at?: string
          verified?: boolean
          workspace_id: string
          youtube_channel_id?: string | null
        }
        Update: {
          avatar_path?: string | null
          bio?: string | null
          claimed_at?: string | null
          contact_email?: string | null
          created_at?: string
          follower_count?: number
          handle?: string
          id?: string
          instagram_handle?: string | null
          kind?: Database["public"]["Enums"]["channel_kind"]
          ministry_status?: Database["public"]["Enums"]["ministry_status"]
          name?: string
          status?: Database["public"]["Enums"]["channel_status"]
          stories_per_day?: number
          tiktok_handle?: string | null
          updated_at?: string
          verified?: boolean
          workspace_id?: string
          youtube_channel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "channels_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          audience: Database["public"]["Enums"]["post_audience"]
          author_id: string
          body: string
          category: Database["public"]["Enums"]["post_category"]
          created_at: string
          featured_at: string | null
          id: string
          moderated_at: string | null
          moderated_by: string | null
          moderation_labels: string[]
          moderation_note: string | null
          moderation_status: Database["public"]["Enums"]["moderation_status"]
          photo_alt: string | null
          photo_height: number | null
          photo_path: string | null
          photo_width: number | null
          updated_at: string
        }
        Insert: {
          audience?: Database["public"]["Enums"]["post_audience"]
          author_id?: string
          body: string
          category: Database["public"]["Enums"]["post_category"]
          created_at?: string
          featured_at?: string | null
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_labels?: string[]
          moderation_note?: string | null
          moderation_status?: Database["public"]["Enums"]["moderation_status"]
          photo_alt?: string | null
          photo_height?: number | null
          photo_path?: string | null
          photo_width?: number | null
          updated_at?: string
        }
        Update: {
          audience?: Database["public"]["Enums"]["post_audience"]
          author_id?: string
          body?: string
          category?: Database["public"]["Enums"]["post_category"]
          created_at?: string
          featured_at?: string | null
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_labels?: string[]
          moderation_note?: string | null
          moderation_status?: Database["public"]["Enums"]["moderation_status"]
          photo_alt?: string | null
          photo_height?: number | null
          photo_path?: string | null
          photo_width?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      community_reactions: {
        Row: {
          created_at: string
          kind: Database["public"]["Enums"]["reaction_kind"]
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          kind: Database["public"]["Enums"]["reaction_kind"]
          post_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          kind?: Database["public"]["Enums"]["reaction_kind"]
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      community_reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          post_id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["report_status"]
        }
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          post_id: string
          reason: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          post_id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "community_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          channel_id: string
          created_at: string
          guest_id: string
        }
        Insert: {
          channel_id: string
          created_at?: string
          guest_id?: string
        }
        Update: {
          channel_id?: string
          created_at?: string
          guest_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      likes: {
        Row: {
          created_at: string
          guest_id: string
          post_id: string
        }
        Insert: {
          created_at?: string
          guest_id?: string
          post_id: string
        }
        Update: {
          created_at?: string
          guest_id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      ministry_requests: {
        Row: {
          channel_id: string | null
          contact_name: string
          contact_role: string
          created_at: string
          evidence: string | null
          id: string
          kind: Database["public"]["Enums"]["ministry_request_kind"]
          ministry_name: string
          proposed_handle: string | null
          requester_email: string | null
          requester_id: string
          result_channel_id: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["ministry_request_status"]
          updated_at: string
          verification_code: string
          website: string | null
        }
        Insert: {
          channel_id?: string | null
          contact_name: string
          contact_role: string
          created_at?: string
          evidence?: string | null
          id?: string
          kind: Database["public"]["Enums"]["ministry_request_kind"]
          ministry_name: string
          proposed_handle?: string | null
          requester_email?: string | null
          requester_id?: string
          result_channel_id?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["ministry_request_status"]
          updated_at?: string
          verification_code?: string
          website?: string | null
        }
        Update: {
          channel_id?: string | null
          contact_name?: string
          contact_role?: string
          created_at?: string
          evidence?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["ministry_request_kind"]
          ministry_name?: string
          proposed_handle?: string | null
          requester_email?: string | null
          requester_id?: string
          result_channel_id?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["ministry_request_status"]
          updated_at?: string
          verification_code?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ministry_requests_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ministry_requests_result_channel_id_fkey"
            columns: ["result_channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      person_follows: {
        Row: {
          created_at: string
          followee_id: string
          follower_id: string
        }
        Insert: {
          created_at?: string
          followee_id: string
          follower_id?: string
        }
        Update: {
          created_at?: string
          followee_id?: string
          follower_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_follows_followee_id_fkey"
            columns: ["followee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      post_media: {
        Row: {
          alt_text: string | null
          caption_track_id: string | null
          captions_not_needed: boolean
          created_at: string
          duration_seconds: number | null
          height: number | null
          id: string
          kind: Database["public"]["Enums"]["media_kind"]
          position: number
          post_id: string
          provider: string | null
          provider_asset_id: string | null
          provider_playback_id: string | null
          status: Database["public"]["Enums"]["media_status"]
          storage_path: string | null
          thumb_path: string | null
          width: number | null
        }
        Insert: {
          alt_text?: string | null
          caption_track_id?: string | null
          captions_not_needed?: boolean
          created_at?: string
          duration_seconds?: number | null
          height?: number | null
          id?: string
          kind: Database["public"]["Enums"]["media_kind"]
          position?: number
          post_id: string
          provider?: string | null
          provider_asset_id?: string | null
          provider_playback_id?: string | null
          status?: Database["public"]["Enums"]["media_status"]
          storage_path?: string | null
          thumb_path?: string | null
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          caption_track_id?: string | null
          captions_not_needed?: boolean
          created_at?: string
          duration_seconds?: number | null
          height?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["media_kind"]
          position?: number
          post_id?: string
          provider?: string | null
          provider_asset_id?: string | null
          provider_playback_id?: string | null
          status?: Database["public"]["Enums"]["media_status"]
          storage_path?: string | null
          thumb_path?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_topics: {
        Row: {
          post_id: string
          topic_id: string
        }
        Insert: {
          post_id: string
          topic_id: string
        }
        Update: {
          post_id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_topics_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          caption: string | null
          card: Json | null
          channel_id: string
          clip_checked_at: string | null
          clip_external_id: string | null
          clip_platform: Database["public"]["Enums"]["clip_platform"] | null
          clip_url: string | null
          created_at: string
          created_by: string | null
          format: Database["public"]["Enums"]["post_format"]
          id: string
          in_story_loop: boolean
          like_count: number
          publish_at: string | null
          share_count: number
          show_in_feed: boolean
          status: Database["public"]["Enums"]["post_status"]
          updated_at: string
        }
        Insert: {
          caption?: string | null
          card?: Json | null
          channel_id: string
          clip_checked_at?: string | null
          clip_external_id?: string | null
          clip_platform?: Database["public"]["Enums"]["clip_platform"] | null
          clip_url?: string | null
          created_at?: string
          created_by?: string | null
          format: Database["public"]["Enums"]["post_format"]
          id?: string
          in_story_loop?: boolean
          like_count?: number
          publish_at?: string | null
          share_count?: number
          show_in_feed?: boolean
          status?: Database["public"]["Enums"]["post_status"]
          updated_at?: string
        }
        Update: {
          caption?: string | null
          card?: Json | null
          channel_id?: string
          clip_checked_at?: string | null
          clip_external_id?: string | null
          clip_platform?: Database["public"]["Enums"]["clip_platform"] | null
          clip_url?: string | null
          created_at?: string
          created_by?: string | null
          format?: Database["public"]["Enums"]["post_format"]
          id?: string
          in_story_loop?: boolean
          like_count?: number
          publish_at?: string | null
          share_count?: number
          show_in_feed?: boolean
          status?: Database["public"]["Enums"]["post_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          bio: string | null
          created_at: string
          display_name: string
          handle: string
          updated_at: string
          user_id: string
        }
        Insert: {
          bio?: string | null
          created_at?: string
          display_name: string
          handle: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          display_name?: string
          handle?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recommendations: {
        Row: {
          candidate_id: string
          created_at: string
          guest_id: string
          id: string
          note: string | null
          topic_id: string | null
        }
        Insert: {
          candidate_id: string
          created_at?: string
          guest_id?: string
          id?: string
          note?: string | null
          topic_id?: string | null
        }
        Update: {
          candidate_id?: string
          created_at?: string
          guest_id?: string
          id?: string
          note?: string | null
          topic_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recommendations_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recommendations_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          id: string
          post_id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["report_status"]
        }
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          reason: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      saves: {
        Row: {
          created_at: string
          guest_id: string
          post_id: string
        }
        Insert: {
          created_at?: string
          guest_id?: string
          post_id: string
        }
        Update: {
          created_at?: string
          guest_id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saves_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      scripture: {
        Row: {
          book: string
          book_order: number
          chapter: number
          id: number
          text: string
          verse: number
        }
        Insert: {
          book: string
          book_order: number
          chapter: number
          id?: never
          text: string
          verse: number
        }
        Update: {
          book?: string
          book_order?: number
          chapter?: number
          id?: never
          text?: string
          verse?: number
        }
        Relationships: []
      }
      shares: {
        Row: {
          created_at: string
          guest_id: string
          id: string
          post_id: string
          target: string
        }
        Insert: {
          created_at?: string
          guest_id?: string
          id?: string
          post_id: string
          target: string
        }
        Update: {
          created_at?: string
          guest_id?: string
          id?: string
          post_id?: string
          target?: string
        }
        Relationships: [
          {
            foreignKeyName: "shares_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      stories: {
        Row: {
          channel_id: string
          created_at: string
          id: string
          media_id: string | null
          position: number
          post_id: string
          removed_at: string | null
          source: Database["public"]["Enums"]["story_source"]
          story_date: string
          view_count: number
        }
        Insert: {
          channel_id: string
          created_at?: string
          id?: string
          media_id?: string | null
          position: number
          post_id: string
          removed_at?: string | null
          source?: Database["public"]["Enums"]["story_source"]
          story_date: string
          view_count?: number
        }
        Update: {
          channel_id?: string
          created_at?: string
          id?: string
          media_id?: string | null
          position?: number
          post_id?: string
          removed_at?: string | null
          source?: Database["public"]["Enums"]["story_source"]
          story_date?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "stories_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stories_media_fkey"
            columns: ["media_id", "post_id"]
            isOneToOne: false
            referencedRelation: "post_media"
            referencedColumns: ["id", "post_id"]
          },
          {
            foreignKeyName: "stories_post_fkey"
            columns: ["post_id", "channel_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id", "channel_id"]
          },
        ]
      }
      story_views: {
        Row: {
          created_at: string
          guest_id: string
          story_id: string
        }
        Insert: {
          created_at?: string
          guest_id?: string
          story_id: string
        }
        Update: {
          created_at?: string
          guest_id?: string
          story_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_views_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          slug?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id?: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      workspace_members: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          is_platform: boolean
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_platform?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_platform?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      am_i_under_18: { Args: Record<PropertyKey, never>; Returns: boolean }
      choose_story_post: {
        Args: {
          p_channel_id: string
          p_position: number
          p_post_id: string
          p_story_date: string
        }
        Returns: string
      }
      create_profile: {
        Args: { p_born_on: string; p_display_name: string; p_handle: string }
        Returns: Database["public"]["Tables"]["profiles"]["Row"]
      }
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined }
      next_in_loop: { Args: { p_story_id: string }; Returns: string }
      post_readiness: { Args: { p_post_id: string }; Returns: string[] }
      remove_story: { Args: { p_story_id: string }; Returns: undefined }
      review_ministry_request: {
        Args: { p_approve: boolean; p_id: string; p_note?: string }
        Returns: Database["public"]["Tables"]["ministry_requests"]["Row"]
      }
      set_channel_verified: {
        Args: { p_channel: string; p_verified: boolean }
        Returns: undefined
      }
      suggest_clip: {
        Args: {
          p_external_id: string
          p_note?: string
          p_platform: Database["public"]["Enums"]["clip_platform"]
          p_topic_id?: string
          p_url: string
        }
        Returns: string
      }
      workspace_staff: {
        Args: { p_workspace_id: string }
        Returns: {
          added_at: string
          email: string
          invite_pending: boolean
          last_sign_in_at: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }[]
      }
    }
    Enums: {
      candidate_status: "pending" | "approved" | "rejected" | "published"
      channel_kind: "original" | "curated"
      channel_status: "active" | "hidden"
      clip_platform: "youtube" | "tiktok" | "instagram"
      media_kind: "image" | "video"
      media_status: "pending" | "processing" | "ready" | "failed"
      member_role: "admin" | "editor"
      ministry_request_kind: "claim" | "new_ministry" | "removal"
      ministry_request_status: "pending" | "approved" | "rejected"
      ministry_status: "unclaimed" | "claimed"
      moderation_status: "pending" | "clear" | "held" | "removed"
      post_audience: "everyone" | "followers"
      post_category:
        | "what_i_learned"
        | "sermon_notes"
        | "act_of_kindness"
        | "testimony"
        | "scripture"
        | "prayer"
        | "encouragement"
        | "personal_evangelism"
      post_format: "photo" | "carousel" | "video" | "card" | "clip"
      post_status: "draft" | "scheduled" | "published" | "archived"
      reaction_kind: "amen" | "inspired" | "encouraged" | "praying"
      report_status: "open" | "resolved" | "dismissed"
      story_source: "loop" | "editor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      candidate_status: ["pending", "approved", "rejected", "published"],
      channel_kind: ["original", "curated"],
      channel_status: ["active", "hidden"],
      clip_platform: ["youtube", "tiktok", "instagram"],
      media_kind: ["image", "video"],
      media_status: ["pending", "processing", "ready", "failed"],
      member_role: ["admin", "editor"],
      ministry_request_kind: ["claim", "new_ministry", "removal"],
      ministry_request_status: ["pending", "approved", "rejected"],
      ministry_status: ["unclaimed", "claimed"],
      moderation_status: ["pending", "clear", "held", "removed"],
      post_audience: ["everyone", "followers"],
      post_category: [
        "what_i_learned",
        "sermon_notes",
        "act_of_kindness",
        "testimony",
        "scripture",
        "prayer",
        "encouragement",
        "personal_evangelism",
      ],
      post_format: ["photo", "carousel", "video", "card", "clip"],
      post_status: ["draft", "scheduled", "published", "archived"],
      reaction_kind: ["amen", "inspired", "encouraged", "praying"],
      report_status: ["open", "resolved", "dismissed"],
      story_source: ["loop", "editor"],
    },
  },
} as const
