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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      achievement_rewards: {
        Row: {
          achievement_id: string
          created_at: string
          granted_days: number
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achievement_id: string
          created_at?: string
          granted_days?: number
          id?: string
          user_id: string
        }
        Update: {
          achievement_id?: string
          created_at?: string
          granted_days?: number
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      affiliate_advertisers: {
        Row: {
          adtraction_advertiser_id: string | null
          base_url: string | null
          commission_rate: number | null
          cookie_days: number | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          pin_domain: string | null
          product_feed_format: string
          product_feed_url: string | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adtraction_advertiser_id?: string | null
          base_url?: string | null
          commission_rate?: number | null
          cookie_days?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          pin_domain?: string | null
          product_feed_format?: string
          product_feed_url?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          adtraction_advertiser_id?: string | null
          base_url?: string | null
          commission_rate?: number | null
          cookie_days?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          pin_domain?: string | null
          product_feed_format?: string
          product_feed_url?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      affiliate_clicks: {
        Row: {
          advertiser: string
          banner_id: string | null
          created_at: string
          href: string
          id: string
          ip_hash: string | null
          path: string | null
          product_id: string | null
          referer: string | null
          section_title: string | null
          session_id: string | null
          slug: string | null
          source: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          advertiser: string
          banner_id?: string | null
          created_at?: string
          href: string
          id?: string
          ip_hash?: string | null
          path?: string | null
          product_id?: string | null
          referer?: string | null
          section_title?: string | null
          session_id?: string | null
          slug?: string | null
          source: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          advertiser?: string
          banner_id?: string | null
          created_at?: string
          href?: string
          id?: string
          ip_hash?: string | null
          path?: string | null
          product_id?: string | null
          referer?: string | null
          section_title?: string | null
          session_id?: string | null
          slug?: string | null
          source?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      affiliate_impressions: {
        Row: {
          advertiser: string
          created_at: string
          id: string
          path: string | null
          product_id: string | null
          referer: string | null
          section_title: string | null
          session_id: string | null
          slug: string | null
          source: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          advertiser: string
          created_at?: string
          id?: string
          path?: string | null
          product_id?: string | null
          referer?: string | null
          section_title?: string | null
          session_id?: string | null
          slug?: string | null
          source: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          advertiser?: string
          created_at?: string
          id?: string
          path?: string | null
          product_id?: string | null
          referer?: string | null
          section_title?: string | null
          session_id?: string | null
          slug?: string | null
          source?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      affiliate_link_tests: {
        Row: {
          adtraction_registered_at: string | null
          affiliate_url: string
          id: string
          notes: string | null
          product_id: string | null
          registered_correctly: boolean | null
          tested_at: string
          tested_by: string | null
        }
        ComputedFields: never
        Insert: {
          adtraction_registered_at?: string | null
          affiliate_url: string
          id?: string
          notes?: string | null
          product_id?: string | null
          registered_correctly?: boolean | null
          tested_at?: string
          tested_by?: string | null
        }
        Update: {
          adtraction_registered_at?: string | null
          affiliate_url?: string
          id?: string
          notes?: string | null
          product_id?: string | null
          registered_correctly?: boolean | null
          tested_at?: string
          tested_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_link_tests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "affiliate_products"
            referencedColumns: ["id"]
          },
        ]
      }
      affiliate_products: {
        Row: {
          advertiser_id: string | null
          affiliate_url: string | null
          category: string | null
          created_at: string
          currency: string
          description: string | null
          description_md: string | null
          external_id: string | null
          id: string
          image_url: string | null
          image_urls: string[]
          in_stock: boolean | null
          is_active: boolean
          last_scraped_at: string | null
          name: string
          price: string | null
          price_original: number | null
          product_url: string | null
          short_description: string | null
          slug: string | null
          specs: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advertiser_id?: string | null
          affiliate_url?: string | null
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          description_md?: string | null
          external_id?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[]
          in_stock?: boolean | null
          is_active?: boolean
          last_scraped_at?: string | null
          name: string
          price?: string | null
          price_original?: number | null
          product_url?: string | null
          short_description?: string | null
          slug?: string | null
          specs?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          advertiser_id?: string | null
          affiliate_url?: string | null
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          description_md?: string | null
          external_id?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[]
          in_stock?: boolean | null
          is_active?: boolean
          last_scraped_at?: string | null
          name?: string
          price?: string | null
          price_original?: number | null
          product_url?: string | null
          short_description?: string | null
          slug?: string | null
          specs?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_products_advertiser_id_fkey"
            columns: ["advertiser_id"]
            isOneToOne: false
            referencedRelation: "advertiser_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affiliate_products_advertiser_id_fkey"
            columns: ["advertiser_id"]
            isOneToOne: false
            referencedRelation: "affiliate_advertisers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affiliate_products_advertiser_id_fkey"
            columns: ["advertiser_id"]
            isOneToOne: false
            referencedRelation: "affiliate_advertisers_public"
            referencedColumns: ["id"]
          },
        ]
      }
      agda_chat_logs: {
        Row: {
          answer: string | null
          completed_at: string | null
          completion_tokens: number | null
          context_snapshot: NonNullable<Json>
          created_at: string
          error: string | null
          id: string
          model: string | null
          prompt_tokens: number | null
          question: string
          total_tokens: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          completed_at?: string | null
          completion_tokens?: number | null
          context_snapshot?: NonNullable<Json>
          created_at?: string
          error?: string | null
          id?: string
          model?: string | null
          prompt_tokens?: number | null
          question: string
          total_tokens?: number | null
          user_id: string
        }
        Update: {
          answer?: string | null
          completed_at?: string | null
          completion_tokens?: number | null
          context_snapshot?: NonNullable<Json>
          created_at?: string
          error?: string | null
          id?: string
          model?: string | null
          prompt_tokens?: number | null
          question?: string
          total_tokens?: number | null
          user_id?: string
        }
        Relationships: []
      }
      backup_exports: {
        Row: {
          created_at: string
          error_message: string | null
          expires_at: string | null
          file_path: string | null
          file_size_bytes: number | null
          generated_at: string | null
          id: string
          includes_photos: boolean
          includes_reports: boolean
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          expires_at?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          generated_at?: string | null
          id?: string
          includes_photos?: boolean
          includes_reports?: boolean
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          expires_at?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          generated_at?: string | null
          id?: string
          includes_photos?: boolean
          includes_reports?: boolean
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      blog_comments: {
        Row: {
          content: string
          created_at: string
          display_name: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          display_name?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          display_name?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_id: string
          category: string | null
          content: string
          cover_image_url: string | null
          created_at: string
          excerpt: string | null
          feature_image_url: string | null
          glossary_ids: string[] | null
          id: string
          is_published: boolean
          meta_description: string | null
          meta_keywords: string | null
          meta_title: string | null
          published_at: string | null
          reading_time_minutes: number | null
          slug: string
          tags: string[] | null
          title: string
          updated_at: string
          view_count: number
          word_count: number | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category?: string | null
          content?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          feature_image_url?: string | null
          glossary_ids?: string[] | null
          id?: string
          is_published?: boolean
          meta_description?: string | null
          meta_keywords?: string | null
          meta_title?: string | null
          published_at?: string | null
          reading_time_minutes?: number | null
          slug: string
          tags?: string[] | null
          title: string
          updated_at?: string
          view_count?: number
          word_count?: number | null
        }
        Update: {
          author_id?: string
          category?: string | null
          content?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          feature_image_url?: string | null
          glossary_ids?: string[] | null
          id?: string
          is_published?: boolean
          meta_description?: string | null
          meta_keywords?: string | null
          meta_title?: string | null
          published_at?: string | null
          reading_time_minutes?: number | null
          slug?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
          view_count?: number
          word_count?: number | null
        }
        Relationships: []
      }
      breeding_pairs: {
        Row: {
          created_at: string
          end_date: string | null
          flock_id: string | null
          goal: string | null
          hen_ids: string[]
          id: string
          name: string
          notes: string | null
          rooster_id: string | null
          start_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date?: string | null
          flock_id?: string | null
          goal?: string | null
          hen_ids?: string[]
          id?: string
          name: string
          notes?: string | null
          rooster_id?: string | null
          start_date?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          end_date?: string | null
          flock_id?: string | null
          goal?: string | null
          hen_ids?: string[]
          id?: string
          name?: string
          notes?: string | null
          rooster_id?: string | null
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "breeding_pairs_flock_id_fkey"
            columns: ["flock_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breeding_pairs_rooster_id_fkey"
            columns: ["rooster_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      care_passes: {
        Row: {
          contact: string
          created_at: string
          ends_on: string
          evening: string
          id: string
          morning: string
          photo: string | null
          revoked_at: string | null
          starts_on: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact?: string
          created_at?: string
          ends_on: string
          evening: string
          id?: string
          morning: string
          photo?: string | null
          revoked_at?: string | null
          starts_on: string
          token?: string
          user_id?: string
        }
        Update: {
          contact?: string
          created_at?: string
          ends_on?: string
          evening?: string
          id?: string
          morning?: string
          photo?: string | null
          revoked_at?: string | null
          starts_on?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      care_rounds: {
        Row: {
          care_day: string
          created_at: string
          eggs: number
          note: string
          pass_id: string
          round: string
        }
        ComputedFields: never
        Insert: {
          care_day: string
          created_at?: string
          eggs: number
          note: string
          pass_id: string
          round: string
        }
        Update: {
          care_day?: string
          created_at?: string
          eggs?: number
          note?: string
          pass_id?: string
          round?: string
        }
        Relationships: [
          {
            foreignKeyName: "care_rounds_pass_id_fkey"
            columns: ["pass_id"]
            isOneToOne: false
            referencedRelation: "care_passes"
            referencedColumns: ["id"]
          },
        ]
      }
      chore_completions: {
        Row: {
          advanced_due_at: string | null
          chore_id: string
          completed_date: string
          created_at: string
          id: string
          previous_due_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          advanced_due_at?: string | null
          chore_id: string
          completed_date?: string
          created_at?: string
          id?: string
          previous_due_at?: string | null
          user_id: string
        }
        Update: {
          advanced_due_at?: string | null
          chore_id?: string
          completed_date?: string
          created_at?: string
          id?: string
          previous_due_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chore_completions_chore_id_fkey"
            columns: ["chore_id"]
            isOneToOne: false
            referencedRelation: "daily_chores"
            referencedColumns: ["id"]
          },
        ]
      }
      click_events: {
        Row: {
          created_at: string
          element_id: string | null
          element_text: string | null
          event_name: string
          id: string
          metadata: Json | null
          path: string | null
          session_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          element_id?: string | null
          element_text?: string | null
          event_name: string
          id?: string
          metadata?: Json | null
          path?: string | null
          session_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          element_id?: string | null
          element_text?: string | null
          event_name?: string
          id?: string
          metadata?: Json | null
          path?: string | null
          session_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      client_error_logs: {
        Row: {
          build_time: string | null
          client_ts: string | null
          context: Json | null
          created_at: string
          id: string
          level: string
          message: string
          notified: boolean
          stack: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          build_time?: string | null
          client_ts?: string | null
          context?: Json | null
          created_at?: string
          id?: string
          level?: string
          message: string
          notified?: boolean
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          build_time?: string | null
          client_ts?: string | null
          context?: Json | null
          created_at?: string
          id?: string
          level?: string
          message?: string
          notified?: boolean
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      community_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          image_url: string | null
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          id?: string
          image_url?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          image_url?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      community_helpful_answers: {
        Row: {
          comment_id: string
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_helpful_answers_comment_post_fkey"
            columns: ["post_id", "comment_id"]
            isOneToOne: false
            referencedRelation: "community_comments"
            referencedColumns: ["post_id", "id"]
          },
          {
            foreignKeyName: "community_helpful_answers_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: true
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      community_moderation_log: {
        Row: {
          action: string
          created_at: string
          id: string
          moderator_id: string
          moderator_name: string | null
          reason: string | null
          snapshot: Json | null
          target_id: string
          target_type: string
          target_user_id: string | null
          target_user_name: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          moderator_id: string
          moderator_name?: string | null
          reason?: string | null
          snapshot?: Json | null
          target_id: string
          target_type: string
          target_user_id?: string | null
          target_user_name?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          moderator_id?: string
          moderator_name?: string | null
          reason?: string | null
          snapshot?: Json | null
          target_id?: string
          target_type?: string
          target_user_id?: string | null
          target_user_name?: string | null
        }
        Relationships: []
      }
      community_posts: {
        Row: {
          category: string
          contact_info: string | null
          content: string
          created_at: string
          id: string
          image_url: string | null
          is_pinned: boolean
          is_sold: boolean
          location: string | null
          price: number | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          contact_info?: string | null
          content: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_pinned?: boolean
          is_sold?: boolean
          location?: string | null
          price?: number | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          contact_info?: string | null
          content?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_pinned?: boolean
          is_sold?: boolean
          location?: string | null
          price?: number | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      community_reactions: {
        Row: {
          comment_id: string | null
          created_at: string
          id: string
          post_id: string | null
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id?: string | null
          created_at?: string
          id?: string
          post_id?: string | null
          reaction_type?: string
          user_id: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          id?: string
          post_id?: string | null
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_reactions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "community_comments"
            referencedColumns: ["id"]
          },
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
          comment_id: string | null
          created_at: string
          id: string
          post_id: string | null
          reason: string
          reported_by: string
          status: string
        }
        ComputedFields: never
        Insert: {
          comment_id?: string | null
          created_at?: string
          id?: string
          post_id?: string | null
          reason: string
          reported_by: string
          status?: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          id?: string
          post_id?: string | null
          reason?: string
          reported_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "community_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      coop_doors: {
        Row: {
          key_hash: string
          observed_at: string | null
          owner_id: string
          position: string | null
        }
        ComputedFields: never
        Insert: {
          key_hash: string
          observed_at?: string | null
          owner_id: string
          position?: string | null
        }
        Update: {
          key_hash?: string
          observed_at?: string | null
          owner_id?: string
          position?: string | null
        }
        Relationships: []
      }
      coop_settings: {
        Row: {
          city: string | null
          coop_name: string | null
          created_at: string
          hen_count: number | null
          id: string
          latitude: number | null
          location: string | null
          longitude: number | null
          postal_code: string | null
          region: string | null
          settings: Json | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          coop_name?: string | null
          created_at?: string
          hen_count?: number | null
          id?: string
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          postal_code?: string | null
          region?: string | null
          settings?: Json | null
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string | null
          coop_name?: string | null
          created_at?: string
          hen_count?: number | null
          id?: string
          latitude?: number | null
          location?: string | null
          longitude?: number | null
          postal_code?: string | null
          region?: string | null
          settings?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_ai_tip: {
        Row: {
          created_at: string
          date: string
          id: string
          season: string
          source: string | null
          tip_text: string
          version: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          season: string
          source?: string | null
          tip_text: string
          version?: number | null
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          season?: string
          source?: string | null
          tip_text?: string
          version?: number | null
        }
        Relationships: []
      }
      daily_chores: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_default: boolean | null
          next_due_at: string | null
          recurrence: string | null
          reminder_enabled: boolean | null
          reminder_hours_before: number | null
          sort_order: number | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean | null
          next_due_at?: string | null
          recurrence?: string | null
          reminder_enabled?: boolean | null
          reminder_hours_before?: number | null
          sort_order?: number | null
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean | null
          next_due_at?: string | null
          recurrence?: string | null
          reminder_enabled?: boolean | null
          reminder_hours_before?: number | null
          sort_order?: number | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      device_tokens: {
        Row: {
          created_at: string
          device_info: Json | null
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_info?: Json | null
          id?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_info?: Json | null
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      digital_access_tokens: {
        Row: {
          created_at: string
          id: string
          last_used_at: string | null
          order_id: string
          revoked: boolean
          source: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          order_id: string
          revoked?: boolean
          source?: string
          token_hash: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          order_id?: string
          revoked?: boolean
          source?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "digital_access_tokens_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "digital_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      digital_download_events: {
        Row: {
          created_at: string
          id: string
          ip_hash: string | null
          order_id: string
          token_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip_hash?: string | null
          order_id: string
          token_id?: string | null
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ip_hash?: string | null
          order_id?: string
          token_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "digital_download_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "digital_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "digital_download_events_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "digital_access_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      digital_orders: {
        Row: {
          admin_note: string | null
          amount_ore: number
          consent_at: string | null
          consent_immediate_delivery: boolean
          consent_terms_version: string | null
          created_at: string
          currency: string
          customer_email: string | null
          declared_country: string | null
          download_count: number
          fulfillment_status: string
          id: string
          last_downloaded_at: string | null
          livemode: boolean | null
          max_downloads: number | null
          order_number: string
          paid_at: string | null
          payment_intent_id: string | null
          product_name: string
          product_slug: string
          receipt_message_id: string | null
          receipt_sent_at: string | null
          refunded_at: string | null
          review_reason: string | null
          status: string
          stripe_session_id: string | null
          updated_at: string
          vat_rate: number
          verified_country: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount_ore: number
          consent_at?: string | null
          consent_immediate_delivery?: boolean
          consent_terms_version?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          declared_country?: string | null
          download_count?: number
          fulfillment_status?: string
          id?: string
          last_downloaded_at?: string | null
          livemode?: boolean | null
          max_downloads?: number | null
          order_number?: string
          paid_at?: string | null
          payment_intent_id?: string | null
          product_name: string
          product_slug: string
          receipt_message_id?: string | null
          receipt_sent_at?: string | null
          refunded_at?: string | null
          review_reason?: string | null
          status?: string
          stripe_session_id?: string | null
          updated_at?: string
          vat_rate?: number
          verified_country?: string | null
        }
        Update: {
          admin_note?: string | null
          amount_ore?: number
          consent_at?: string | null
          consent_immediate_delivery?: boolean
          consent_terms_version?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          declared_country?: string | null
          download_count?: number
          fulfillment_status?: string
          id?: string
          last_downloaded_at?: string | null
          livemode?: boolean | null
          max_downloads?: number | null
          order_number?: string
          paid_at?: string | null
          payment_intent_id?: string | null
          product_name?: string
          product_slug?: string
          receipt_message_id?: string | null
          receipt_sent_at?: string | null
          refunded_at?: string | null
          review_reason?: string | null
          status?: string
          stripe_session_id?: string | null
          updated_at?: string
          vat_rate?: number
          verified_country?: string | null
        }
        Relationships: []
      }
      digital_rate_limits: {
        Row: {
          key_hash: string
          request_count: number
          scope: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          key_hash: string
          request_count?: number
          scope: string
          window_start: string
        }
        Update: {
          key_hash?: string
          request_count?: number
          scope?: string
          window_start?: string
        }
        Relationships: []
      }
      egg_basket_uses: {
        Row: {
          eggs: number
          id: string
          reason: string
          used_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          eggs: number
          id: string
          reason: string
          used_on: string
          user_id: string
        }
        Update: {
          eggs?: number
          id?: string
          reason?: string
          used_on?: string
          user_id?: string
        }
        Relationships: []
      }
      egg_baskets: {
        Row: {
          household: number
          listing_id: string | null
          opening_eggs: number
          start_day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          household: number
          listing_id?: string | null
          opening_eggs: number
          start_day: string
          user_id: string
        }
        Update: {
          household?: number
          listing_id?: string | null
          opening_eggs?: number
          start_day?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "egg_baskets_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_forecast_snapshots: {
        Row: {
          estimate: number
          high: number
          issued_on: string
          low: number
          members: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          estimate: number
          high: number
          issued_on: string
          low: number
          members: string[]
          user_id: string
        }
        Update: {
          estimate?: number
          high?: number
          issued_on?: string
          low?: number
          members?: string[]
          user_id?: string
        }
        Relationships: []
      }
      egg_goals: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          period: string
          target_count: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          period?: string
          target_count?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          period?: string
          target_count?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      egg_logs: {
        Row: {
          client_id: string | null
          count: number
          created_at: string
          date: string
          flock_id: string | null
          hen_id: string | null
          id: string
          notes: string | null
          shell_colors: Json | null
          shell_traits: Json | null
          user_id: string
          weather: Json | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          count?: number
          created_at?: string
          date: string
          flock_id?: string | null
          hen_id?: string | null
          id?: string
          notes?: string | null
          shell_colors?: Json | null
          shell_traits?: Json | null
          user_id: string
          weather?: Json | null
        }
        Update: {
          client_id?: string | null
          count?: number
          created_at?: string
          date?: string
          flock_id?: string | null
          hen_id?: string | null
          id?: string
          notes?: string | null
          shell_colors?: Json | null
          shell_traits?: Json | null
          user_id?: string
          weather?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "egg_logs_flock_id_fkey"
            columns: ["flock_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "egg_logs_hen_id_fkey"
            columns: ["hen_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_reminder_dispatch: {
        Row: {
          sent_day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          sent_day: string
          user_id: string
        }
        Update: {
          sent_day?: string
          user_id?: string
        }
        Relationships: []
      }
      egg_sale_booking_events: {
        Row: {
          actor: string
          booking_id: string
          created_at: string
          event_type: string
          id: string
          listing_id: string | null
          metadata: Json | null
          new_status: string | null
          old_status: string | null
          seller_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string
          booking_id: string
          created_at?: string
          event_type: string
          id?: string
          listing_id?: string | null
          metadata?: Json | null
          new_status?: string | null
          old_status?: string | null
          seller_user_id?: string | null
        }
        Update: {
          actor?: string
          booking_id?: string
          created_at?: string
          event_type?: string
          id?: string
          listing_id?: string | null
          metadata?: Json | null
          new_status?: string | null
          old_status?: string | null
          seller_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "egg_sale_booking_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_sale_booking_tokens: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "egg_sale_booking_tokens_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "public_egg_sale_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_sale_notification_queue: {
        Row: {
          attempts: number
          booking_id: string | null
          created_at: string
          data: NonNullable<Json>
          deliver_after: string
          delivered_at: string | null
          destination: string | null
          error_message: string | null
          id: string
          kind: string
          listing_id: string | null
          state: string
          unique_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          booking_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          deliver_after?: string
          delivered_at?: string | null
          destination?: string | null
          error_message?: string | null
          id?: string
          kind: string
          listing_id?: string | null
          state?: string
          unique_key: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          booking_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          deliver_after?: string
          delivered_at?: string | null
          destination?: string | null
          error_message?: string | null
          id?: string
          kind?: string
          listing_id?: string | null
          state?: string
          unique_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "egg_sale_notification_queue_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "egg_sale_notification_queue_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_sale_pickup_slots: {
        Row: {
          created_at: string
          current_bookings: number
          ends_at: string
          id: string
          is_active: boolean
          label: string | null
          listing_id: string
          max_bookings: number
          seller_user_id: string
          starts_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_bookings?: number
          ends_at: string
          id?: string
          is_active?: boolean
          label?: string | null
          listing_id: string
          max_bookings?: number
          seller_user_id: string
          starts_at: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_bookings?: number
          ends_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          listing_id?: string
          max_bookings?: number
          seller_user_id?: string
          starts_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "egg_sale_pickup_slots_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_sale_review_tokens: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          listing_id: string
          seller_user_id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          listing_id: string
          seller_user_id: string
          token?: string
          used_at?: string | null
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          listing_id?: string
          seller_user_id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "egg_sale_review_tokens_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "public_egg_sale_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "egg_sale_review_tokens_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_sale_reviews: {
        Row: {
          booking_id: string
          comment: string | null
          created_at: string
          customer_name: string
          id: string
          is_published: boolean
          listing_id: string
          rating: number
          seller_user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          comment?: string | null
          created_at?: string
          customer_name: string
          id?: string
          is_published?: boolean
          listing_id: string
          rating: number
          seller_user_id: string
        }
        Update: {
          booking_id?: string
          comment?: string | null
          created_at?: string
          customer_name?: string
          id?: string
          is_published?: boolean
          listing_id?: string
          rating?: number
          seller_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "egg_sale_reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "public_egg_sale_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "egg_sale_reviews_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_sale_subscriptions: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          consecutive_failures: number
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string | null
          frequency: string
          id: string
          last_booking_id: string | null
          last_error: string | null
          listing_id: string
          next_run_at: string
          notes: string | null
          packs: number
          paused_until: string | null
          pickup_slot_id: string | null
          preferred_weekday: number | null
          seller_user_id: string
          skip_next: boolean
          status: string
          total_bookings: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          consecutive_failures?: number
          created_at?: string
          customer_email: string
          customer_name: string
          customer_phone?: string | null
          frequency: string
          id?: string
          last_booking_id?: string | null
          last_error?: string | null
          listing_id: string
          next_run_at?: string
          notes?: string | null
          packs?: number
          paused_until?: string | null
          pickup_slot_id?: string | null
          preferred_weekday?: number | null
          seller_user_id: string
          skip_next?: boolean
          status?: string
          total_bookings?: number
          updated_at?: string
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          consecutive_failures?: number
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string | null
          frequency?: string
          id?: string
          last_booking_id?: string | null
          last_error?: string | null
          listing_id?: string
          next_run_at?: string
          notes?: string | null
          packs?: number
          paused_until?: string | null
          pickup_slot_id?: string | null
          preferred_weekday?: number | null
          seller_user_id?: string
          skip_next?: boolean
          status?: string
          total_bookings?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "egg_sale_subscriptions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "egg_sale_subscriptions_pickup_slot_id_fkey"
            columns: ["pickup_slot_id"]
            isOneToOne: false
            referencedRelation: "egg_sale_pickup_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_sale_templates: {
        Row: {
          created_at: string
          id: string
          name: string
          snapshot: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          snapshot?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          snapshot?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      egg_sale_waitlist: {
        Row: {
          accepted_at: string | null
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_phone: string | null
          expired_at: string | null
          id: string
          listing_id: string
          notified_at: string | null
          offer_expires_at: string | null
          offer_token: string | null
          offered_packs: number | null
          pack_size: number | null
          packs_wanted: number
          seller_user_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name: string
          customer_phone?: string | null
          expired_at?: string | null
          id?: string
          listing_id: string
          notified_at?: string | null
          offer_expires_at?: string | null
          offer_token?: string | null
          offered_packs?: number | null
          pack_size?: number | null
          packs_wanted?: number
          seller_user_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string | null
          expired_at?: string | null
          id?: string
          listing_id?: string
          notified_at?: string | null
          offer_expires_at?: string | null
          offer_token?: string | null
          offered_packs?: number | null
          pack_size?: number | null
          packs_wanted?: number
          seller_user_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "egg_sale_waitlist_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      egg_sales: {
        Row: {
          amount: number
          created_at: string
          customer: string
          eggs: number
          id: string
          note: string | null
          paid: boolean
          sale_date: string
          source_booking_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          customer: string
          eggs?: number
          id?: string
          note?: string | null
          paid?: boolean
          sale_date?: string
          source_booking_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          customer?: string
          eggs?: number
          id?: string
          note?: string | null
          paid?: boolean
          sale_date?: string
          source_booking_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      egg_withdrawal_lots: {
        Row: {
          basis: string
          held: number | null
          kind: string
          log_id: string
          previous_revision: string | null
          revision: string
        }
        ComputedFields: never
        Insert: {
          basis: string
          held?: number | null
          kind: string
          log_id: string
          previous_revision?: string | null
          revision?: string
        }
        Update: {
          basis?: string
          held?: number | null
          kind?: string
          log_id?: string
          previous_revision?: string | null
          revision?: string
        }
        Relationships: [
          {
            foreignKeyName: "egg_withdrawal_lots_log_id_fkey"
            columns: ["log_id"]
            isOneToOne: true
            referencedRelation: "egg_logs"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      farm_chore_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string
          care_date: string
          chore_id: string | null
          created_at: string
          id: string
          owner_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name: string
          care_date: string
          chore_id?: string | null
          created_at?: string
          id?: string
          owner_id: string
          title: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string
          care_date?: string
          chore_id?: string | null
          created_at?: string
          id?: string
          owner_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_chore_events_chore_id_fkey"
            columns: ["chore_id"]
            isOneToOne: false
            referencedRelation: "daily_chores"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_invitations: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          farm_id: string
          id: string
          invite_role: string
          invited_by: string
          status: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          expires_at?: string
          farm_id: string
          id?: string
          invite_role?: string
          invited_by: string
          status?: string
          token?: string
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          farm_id?: string
          id?: string
          invite_role?: string
          invited_by?: string
          status?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_invitations_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "coop_settings"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_members: {
        Row: {
          farm_id: string
          id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          farm_id: string
          id?: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          farm_id?: string
          id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "farm_members_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "coop_settings"
            referencedColumns: ["id"]
          },
        ]
      }
      farm_program_runs: {
        Row: {
          program: string
          start_day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          program: string
          start_day: string
          user_id: string
        }
        Update: {
          program?: string
          start_day?: string
          user_id?: string
        }
        Relationships: []
      }
      feed_receipt_links: {
        Row: {
          id: string
          item_id: string | null
          kg: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id: string
          item_id?: string | null
          kg: number
          user_id: string
        }
        Update: {
          id?: string
          item_id?: string | null
          kg?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_receipt_links_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_records: {
        Row: {
          affiliate_product_id: string | null
          amount_kg: number | null
          brand: string | null
          cost: number | null
          created_at: string
          date: string
          feed_category: string | null
          feed_type: string | null
          id: string
          notes: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          affiliate_product_id?: string | null
          amount_kg?: number | null
          brand?: string | null
          cost?: number | null
          created_at?: string
          date: string
          feed_category?: string | null
          feed_type?: string | null
          id?: string
          notes?: string | null
          user_id: string
        }
        Update: {
          affiliate_product_id?: string | null
          amount_kg?: number | null
          brand?: string | null
          cost?: number | null
          created_at?: string
          date?: string
          feed_category?: string | null
          feed_type?: string | null
          id?: string
          notes?: string | null
          user_id?: string
        }
        Relationships: []
      }
      feed_weighings: {
        Row: {
          day: string
          kg: number
          measured_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          kg: number
          measured_at?: string
          user_id?: string
        }
        Update: {
          day?: string
          kg?: number
          measured_at?: string
          user_id?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          admin_reply: string | null
          admin_reply_at: string | null
          created_at: string
          id: string
          message: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_reply?: string | null
          admin_reply_at?: string | null
          created_at?: string
          id?: string
          message: string
          status?: string
          user_id: string
        }
        Update: {
          admin_reply?: string | null
          admin_reply_at?: string | null
          created_at?: string
          id?: string
          message?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      flock_plans: {
        Row: {
          arrived_at: string | null
          bird_price: number
          breed: string
          created_at: string
          flock_id: string | null
          id: string
          quantity: number
          setup_cost: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          arrived_at?: string | null
          bird_price: number
          breed: string
          created_at?: string
          flock_id?: string | null
          id: string
          quantity: number
          setup_cost: number
          user_id?: string
        }
        Update: {
          arrived_at?: string | null
          bird_price?: number
          breed?: string
          created_at?: string
          flock_id?: string | null
          id?: string
          quantity?: number
          setup_cost?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flock_plans_flock_id_fkey"
            columns: ["flock_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
        ]
      }
      flocks: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      generated_reports: {
        Row: {
          created_at: string
          download_count: number
          error_message: string | null
          farm_id: string
          file_path: string | null
          file_size_bytes: number | null
          generated_at: string | null
          id: string
          period_end: string
          period_start: string
          report_type: string
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          download_count?: number
          error_message?: string | null
          farm_id: string
          file_path?: string | null
          file_size_bytes?: number | null
          generated_at?: string | null
          id?: string
          period_end: string
          period_start: string
          report_type: string
          status?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          download_count?: number
          error_message?: string | null
          farm_id?: string
          file_path?: string | null
          file_size_bytes?: number | null
          generated_at?: string | null
          id?: string
          period_end?: string
          period_start?: string
          report_type?: string
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "generated_reports_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "coop_settings"
            referencedColumns: ["id"]
          },
        ]
      }
      google_play_purchases: {
        Row: {
          active: boolean
          base_plan_id: string
          expires_at: string
          observed_at: string
          product_id: string
          purchase_token: string
          subscription_state: string
          test_purchase: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active: boolean
          base_plan_id: string
          expires_at: string
          observed_at: string
          product_id: string
          purchase_token: string
          subscription_state: string
          test_purchase?: boolean
          user_id: string
        }
        Update: {
          active?: boolean
          base_plan_id?: string
          expires_at?: string
          observed_at?: string
          product_id?: string
          purchase_token?: string
          subscription_state?: string
          test_purchase?: boolean
          user_id?: string
        }
        Relationships: []
      }
      hatch_sessions: {
        Row: {
          species: string
          breed: string | null
          actual_hatch_date: string | null
          breeding_pair_id: string | null
          chicks_survived_7d: number | null
          created_at: string
          eggs_fertile: number | null
          eggs_hatched: number | null
          eggs_set: number
          expected_hatch_date: string | null
          flock_id: string | null
          humidity_avg: number | null
          id: string
          incubator_type: string | null
          name: string
          notes: string | null
          set_date: string
          status: string
          temperature_avg: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          species?: string
          breed?: string | null
          actual_hatch_date?: string | null
          breeding_pair_id?: string | null
          chicks_survived_7d?: number | null
          created_at?: string
          eggs_fertile?: number | null
          eggs_hatched?: number | null
          eggs_set: number
          expected_hatch_date?: never
          flock_id?: string | null
          humidity_avg?: number | null
          id?: string
          incubator_type?: string | null
          name: string
          notes?: string | null
          set_date: string
          status?: string
          temperature_avg?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          species?: string
          breed?: string | null
          actual_hatch_date?: string | null
          breeding_pair_id?: string | null
          chicks_survived_7d?: number | null
          created_at?: string
          eggs_fertile?: number | null
          eggs_hatched?: number | null
          eggs_set?: number
          expected_hatch_date?: never
          flock_id?: string | null
          humidity_avg?: number | null
          id?: string
          incubator_type?: string | null
          name?: string
          notes?: string | null
          set_date?: string
          status?: string
          temperature_avg?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hatch_sessions_breeding_pair_id_fkey"
            columns: ["breeding_pair_id"]
            isOneToOne: false
            referencedRelation: "breeding_pairs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hatch_sessions_flock_id_fkey"
            columns: ["flock_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
        ]
      }
      hatchings: {
        Row: {
          species: string
          breed: string | null
          breeding_pair_id: string | null
          incubator_type: string | null
          created_at: string
          egg_count: number
          expected_hatch_date: string | null
          hatched_count: number | null
          id: string
          notes: string | null
          outcome_date: string | null
          outcome_session_id: string | null
          start_date: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          species?: string
          breed?: string | null
          breeding_pair_id?: string | null
          incubator_type?: string | null
          created_at?: string
          egg_count?: number
          expected_hatch_date?: string | null
          hatched_count?: number | null
          id?: string
          notes?: string | null
          outcome_date?: string | null
          outcome_session_id?: string | null
          start_date: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          species?: string
          breed?: string | null
          breeding_pair_id?: string | null
          incubator_type?: string | null
          created_at?: string
          egg_count?: number
          expected_hatch_date?: string | null
          hatched_count?: number | null
          id?: string
          notes?: string | null
          outcome_date?: string | null
          outcome_session_id?: string | null
          start_date?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hatchings_outcome_session_id_fkey"
            columns: ["outcome_session_id"]
            isOneToOne: false
            referencedRelation: "hatch_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      health_events: {
        Row: {
          created_at: string
          description: string | null
          egg_hold_from: string | null
          egg_safe_from: string | null
          event_date: string
          event_type: string
          flock_id: string | null
          hen_id: string | null
          id: string
          karens_end_notified: boolean
          meat_safe_from: string | null
          photo_url: string | null
          resolved: boolean
          resolved_at: string | null
          title: string
          treatment: string | null
          updated_at: string
          user_id: string
          withdrawal_egg_days: number | null
          withdrawal_meat_days: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          egg_hold_from?: string | null
          egg_safe_from?: string | null
          event_date?: string
          event_type: string
          flock_id?: string | null
          hen_id?: string | null
          id?: string
          karens_end_notified?: boolean
          meat_safe_from?: string | null
          photo_url?: string | null
          resolved?: boolean
          resolved_at?: string | null
          title: string
          treatment?: string | null
          updated_at?: string
          user_id: string
          withdrawal_egg_days?: number | null
          withdrawal_meat_days?: number | null
        }
        Update: {
          created_at?: string
          description?: string | null
          egg_hold_from?: string | null
          egg_safe_from?: string | null
          event_date?: string
          event_type?: string
          flock_id?: string | null
          hen_id?: string | null
          id?: string
          karens_end_notified?: boolean
          meat_safe_from?: string | null
          photo_url?: string | null
          resolved?: boolean
          resolved_at?: string | null
          title?: string
          treatment?: string | null
          updated_at?: string
          user_id?: string
          withdrawal_egg_days?: number | null
          withdrawal_meat_days?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "health_events_flock_id_fkey"
            columns: ["flock_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_events_hen_id_fkey"
            columns: ["hen_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      health_logs: {
        Row: {
          chart_event: string | null
          created_at: string
          date: string
          description: string | null
          hen_id: string | null
          id: string
          type: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chart_event?: string | null
          created_at?: string
          date: string
          description?: string | null
          hen_id?: string | null
          id?: string
          type?: string | null
          user_id: string
        }
        Update: {
          chart_event?: string | null
          created_at?: string
          date?: string
          description?: string | null
          hen_id?: string | null
          id?: string
          type?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_logs_hen_id_fkey"
            columns: ["hen_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      health_schedules: {
        Row: {
          care_type: string
          created_at: string
          default_withdrawal_egg_days: number | null
          flock_id: string | null
          hen_id: string | null
          id: string
          interval_days: number
          is_active: boolean
          last_done_date: string | null
          last_reminded_due: string | null
          next_due_date: string
          notes: string | null
          reminder_days_before: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          care_type: string
          created_at?: string
          default_withdrawal_egg_days?: number | null
          flock_id?: string | null
          hen_id?: string | null
          id?: string
          interval_days: number
          is_active?: boolean
          last_done_date?: string | null
          last_reminded_due?: string | null
          next_due_date: string
          notes?: string | null
          reminder_days_before?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          care_type?: string
          created_at?: string
          default_withdrawal_egg_days?: number | null
          flock_id?: string | null
          hen_id?: string | null
          id?: string
          interval_days?: number
          is_active?: boolean
          last_done_date?: string | null
          last_reminded_due?: string | null
          next_due_date?: string
          notes?: string | null
          reminder_days_before?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_schedules_flock_id_fkey"
            columns: ["flock_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_schedules_hen_id_fkey"
            columns: ["hen_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      hen_handoffs: {
        Row: {
          claimed_by: string | null
          expires_at: string
          hen_id: string
          imported_id: string | null
          owner_id: string
          payload: NonNullable<Json>
          revoked_at: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          claimed_by?: string | null
          expires_at?: string
          hen_id: string
          imported_id?: string | null
          owner_id: string
          payload: NonNullable<Json>
          revoked_at?: string | null
          token?: string
        }
        Update: {
          claimed_by?: string | null
          expires_at?: string
          hen_id?: string
          imported_id?: string | null
          owner_id?: string
          payload?: NonNullable<Json>
          revoked_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "hen_handoffs_hen_id_fkey"
            columns: ["hen_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hen_handoffs_imported_id_fkey"
            columns: ["imported_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      hen_photos: {
        Row: {
          caption: string | null
          created_at: string
          file_path: string | null
          hen_id: string
          id: string
          photo_url: string
          taken_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          file_path?: string | null
          hen_id: string
          id?: string
          photo_url: string
          taken_at?: string
          user_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          file_path?: string | null
          hen_id?: string
          id?: string
          photo_url?: string
          taken_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hen_photos_hen_id_fkey"
            columns: ["hen_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      hen_weighings: {
        Row: {
          hen_id: string
          user_id: string
          weighed_on: string
          grams: number
          updated_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      hens: {
        Row: {
          species: string
          birth_date: string | null
          bloodline: string | null
          breed: string | null
          color: string | null
          created_at: string
          death_cause: string | null
          death_date: string | null
          father_id: string | null
          father_name: string | null
          flock_id: string | null
          hatch_session_id: string | null
          hen_type: string
          id: string
          image_url: string | null
          is_active: boolean
          mother_id: string | null
          mother_name: string | null
          name: string
          notes: string | null
          shell_color: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          species?: string
          birth_date?: string | null
          bloodline?: string | null
          breed?: string | null
          color?: string | null
          created_at?: string
          death_cause?: string | null
          death_date?: string | null
          father_id?: string | null
          father_name?: string | null
          flock_id?: string | null
          hatch_session_id?: string | null
          hen_type?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          mother_id?: string | null
          mother_name?: string | null
          name: string
          notes?: string | null
          shell_color?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          species?: string
          birth_date?: string | null
          bloodline?: string | null
          breed?: string | null
          color?: string | null
          created_at?: string
          death_cause?: string | null
          death_date?: string | null
          father_id?: string | null
          father_name?: string | null
          flock_id?: string | null
          hatch_session_id?: string | null
          hen_type?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          mother_id?: string | null
          mother_name?: string | null
          name?: string
          notes?: string | null
          shell_color?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_hens_hatch_session"
            columns: ["hatch_session_id"]
            isOneToOne: false
            referencedRelation: "hatch_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hens_father_id_fkey"
            columns: ["father_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hens_flock_id_fkey"
            columns: ["flock_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hens_mother_id_fkey"
            columns: ["mother_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          category: string
          created_at: string
          current_quantity: number
          id: string
          low_threshold: number | null
          name: string
          notes: string | null
          unit: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          current_quantity?: number
          id?: string
          low_threshold?: number | null
          name: string
          notes?: string | null
          unit: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          current_quantity?: number
          id?: string
          low_threshold?: number | null
          name?: string
          notes?: string | null
          unit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      inventory_transactions: {
        Row: {
          cost: number | null
          created_at: string
          id: string
          inventory_item_id: string
          notes: string | null
          quantity: number
          transaction_date: string
          transaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cost?: number | null
          created_at?: string
          id?: string
          inventory_item_id: string
          notes?: string | null
          quantity: number
          transaction_date?: string
          transaction_type: string
          user_id: string
        }
        Update: {
          cost?: number | null
          created_at?: string
          id?: string
          inventory_item_id?: string
          notes?: string | null
          quantity?: number
          transaction_date?: string
          transaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      lifecycle_emails_sent: {
        Row: {
          email_key: string
          id: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email_key: string
          id?: string
          sent_at?: string
          user_id: string
        }
        Update: {
          email_key?: string
          id?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      link_glossary: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          keyword: string
          rel: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          keyword: string
          rel?: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          keyword?: string
          rel?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      marketplace_alerts: {
        Row: {
          active: boolean
          category: string | null
          created_at: string
          id: string
          last_notified_at: string | null
          region: string | null
          search_term: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string | null
          created_at?: string
          id?: string
          last_notified_at?: string | null
          region?: string | null
          search_term?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          category?: string | null
          created_at?: string
          id?: string
          last_notified_at?: string | null
          region?: string | null
          search_term?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      marketplace_favorites: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_favorites_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_listings: {
        Row: {
          category: string
          city: string | null
          condition: string | null
          created_at: string
          currency: string
          description: string
          expires_at: string
          id: string
          image_urls: string[]
          is_giveaway: boolean
          postal_code: string | null
          price: number | null
          region: string | null
          reminded_at: string | null
          search_vector: unknown
          slug: string
          sold_at: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          category: string
          city?: string | null
          condition?: string | null
          created_at?: string
          currency?: string
          description: string
          expires_at?: string
          id?: string
          image_urls?: string[]
          is_giveaway?: boolean
          postal_code?: string | null
          price?: number | null
          region?: string | null
          reminded_at?: string | null
          search_vector?: never
          slug: string
          sold_at?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
          view_count?: number
        }
        Update: {
          category?: string
          city?: string | null
          condition?: string | null
          created_at?: string
          currency?: string
          description?: string
          expires_at?: string
          id?: string
          image_urls?: string[]
          is_giveaway?: boolean
          postal_code?: string | null
          price?: number | null
          region?: string | null
          reminded_at?: string | null
          search_vector?: never
          slug?: string
          sold_at?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
          view_count?: number
        }
        Relationships: []
      }
      marketplace_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          listing_id: string
          read_at: string | null
          recipient_user_id: string
          sender_user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          listing_id: string
          read_at?: string | null
          recipient_user_id: string
          sender_user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          listing_id?: string
          read_at?: string | null
          recipient_user_id?: string
          sender_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_messages_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_reports: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          reason: string
          reported_by: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          reason: string
          reported_by: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          reason?: string
          reported_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_reports_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          id: string
          notification_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          notification_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          id?: string
          notification_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          author_id: string
          created_at: string
          id: string
          message: string
          title: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          message: string
          title: string
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          message?: string
          title?: string
        }
        Relationships: []
      }
      page_views: {
        Row: {
          country: string | null
          created_at: string
          device_type: string | null
          id: string
          path: string
          referrer: string | null
          session_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          device_type?: string | null
          id?: string
          path: string
          referrer?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          device_type?: string | null
          id?: string
          path?: string
          referrer?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      pitch_leads: {
        Row: {
          created_at: string
          email: string | null
          id: string
          location: string | null
          packs: string | null
          phone: string | null
          pitch: string | null
          price: string | null
          source: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          location?: string | null
          packs?: string | null
          phone?: string | null
          pitch?: string | null
          price?: string | null
          source?: string | null
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          location?: string | null
          packs?: string | null
          phone?: string | null
          pitch?: string | null
          price?: string | null
          source?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      product_commerce_profiles: {
        Row: {
          biocide_registration_verified: boolean
          capacity_hens_max: number | null
          capacity_hens_min: number | null
          capacity_liters: number | null
          commission_rate: number | null
          control_modes: string[]
          created_at: string
          evidence_source: string | null
          floor_area_m2: number | null
          frost_resistant: boolean | null
          id: string
          last_verified_at: string | null
          life_stages: string[]
          margin_tier: string | null
          material: string | null
          metadata: NonNullable<Json>
          package_size_kg: number | null
          power_source: string | null
          predator_protection_level: string | null
          product_id: string
          recommendation_priority: number
          regulatory_note: string | null
          risk_class: string
          season_months: number[]
          source_type: string
          test_status: string
          updated_at: string
          use_cases: string[]
          winter_rated: boolean | null
        }
        ComputedFields: never
        Insert: {
          biocide_registration_verified?: boolean
          capacity_hens_max?: number | null
          capacity_hens_min?: number | null
          capacity_liters?: number | null
          commission_rate?: number | null
          control_modes?: string[]
          created_at?: string
          evidence_source?: string | null
          floor_area_m2?: number | null
          frost_resistant?: boolean | null
          id?: string
          last_verified_at?: string | null
          life_stages?: string[]
          margin_tier?: string | null
          material?: string | null
          metadata?: NonNullable<Json>
          package_size_kg?: number | null
          power_source?: string | null
          predator_protection_level?: string | null
          product_id: string
          recommendation_priority?: number
          regulatory_note?: string | null
          risk_class?: string
          season_months?: number[]
          source_type: string
          test_status?: string
          updated_at?: string
          use_cases?: string[]
          winter_rated?: boolean | null
        }
        Update: {
          biocide_registration_verified?: boolean
          capacity_hens_max?: number | null
          capacity_hens_min?: number | null
          capacity_liters?: number | null
          commission_rate?: number | null
          control_modes?: string[]
          created_at?: string
          evidence_source?: string | null
          floor_area_m2?: number | null
          frost_resistant?: boolean | null
          id?: string
          last_verified_at?: string | null
          life_stages?: string[]
          margin_tier?: string | null
          material?: string | null
          metadata?: NonNullable<Json>
          package_size_kg?: number | null
          power_source?: string | null
          predator_protection_level?: string | null
          product_id?: string
          recommendation_priority?: number
          regulatory_note?: string | null
          risk_class?: string
          season_months?: number[]
          source_type?: string
          test_status?: string
          updated_at?: string
          use_cases?: string[]
          winter_rated?: boolean | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          country_code: string | null
          created_at: string
          currency_code: string | null
          display_name: string | null
          email: string | null
          id: string
          is_lifetime_premium: boolean
          language_code: string | null
          locale: string | null
          measurement_system: string | null
          postal_code: string | null
          preferences: NonNullable<Json>
          premium_expires_at: string | null
          referral_code: string | null
          referred_by: string | null
          stripe_customer_id: string | null
          subscription_status: string
          temperature_unit: string | null
          terms_accepted_at: string | null
          timezone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          country_code?: string | null
          created_at?: string
          currency_code?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          is_lifetime_premium?: boolean
          language_code?: string | null
          locale?: string | null
          measurement_system?: string | null
          postal_code?: string | null
          preferences?: NonNullable<Json>
          premium_expires_at?: string | null
          referral_code?: string | null
          referred_by?: string | null
          stripe_customer_id?: string | null
          subscription_status?: string
          temperature_unit?: string | null
          terms_accepted_at?: string | null
          timezone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          country_code?: string | null
          created_at?: string
          currency_code?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          is_lifetime_premium?: boolean
          language_code?: string | null
          locale?: string | null
          measurement_system?: string | null
          postal_code?: string | null
          preferences?: NonNullable<Json>
          premium_expires_at?: string | null
          referral_code?: string | null
          referred_by?: string | null
          stripe_customer_id?: string | null
          subscription_status?: string
          temperature_unit?: string | null
          terms_accepted_at?: string | null
          timezone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      public_egg_alert_sends: {
        Row: {
          alert_id: string
          email: string
          id: string
          listing_id: string
          ort_slug: string | null
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          alert_id: string
          email: string
          id?: string
          listing_id: string
          ort_slug?: string | null
          sent_at?: string
        }
        Update: {
          alert_id?: string
          email?: string
          id?: string
          listing_id?: string
          ort_slug?: string | null
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_egg_alert_sends_alert_id_fkey"
            columns: ["alert_id"]
            isOneToOne: false
            referencedRelation: "public_egg_alerts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_egg_alert_sends_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      public_egg_alerts: {
        Row: {
          created_at: string
          email: string
          id: string
          last_notified_at: string | null
          ort_name: string | null
          ort_slug: string | null
          source: string | null
          unsubscribe_token: string
          updated_at: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
          verified: boolean
          verified_at: string | null
          verify_token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          last_notified_at?: string | null
          ort_name?: string | null
          ort_slug?: string | null
          source?: string | null
          unsubscribe_token?: string
          updated_at?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          verified?: boolean
          verified_at?: string | null
          verify_token?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          last_notified_at?: string | null
          ort_name?: string | null
          ort_slug?: string | null
          source?: string | null
          unsubscribe_token?: string
          updated_at?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          verified?: boolean
          verified_at?: string | null
          verify_token?: string
        }
        Relationships: []
      }
      public_egg_sale_bookings: {
        Row: {
          basket_amount: number | null
          basket_eggs: number | null
          basket_request_id: string | null
          cancelled_at: string | null
          confirmed_at: string | null
          created_at: string
          customer_email: string | null
          customer_message: string | null
          customer_name: string
          customer_phone: string | null
          id: string
          listing_id: string
          no_show_at: string | null
          packed_at: string | null
          packs: number
          paid_at: string | null
          payment_reminder_count: number
          payment_reminder_last_sent_at: string | null
          payment_status: string
          picked_up_at: string | null
          pickup_person_name: string | null
          pickup_person_phone: string | null
          pickup_reminder_sent_at: string | null
          pickup_slot_id: string | null
          refunded_at: string | null
          review_request_sent_at: string | null
          seller_user_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          basket_amount?: number | null
          basket_eggs?: number | null
          basket_request_id?: string | null
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          customer_email?: string | null
          customer_message?: string | null
          customer_name: string
          customer_phone?: string | null
          id?: string
          listing_id: string
          no_show_at?: string | null
          packed_at?: string | null
          packs?: number
          paid_at?: string | null
          payment_reminder_count?: number
          payment_reminder_last_sent_at?: string | null
          payment_status?: string
          picked_up_at?: string | null
          pickup_person_name?: string | null
          pickup_person_phone?: string | null
          pickup_reminder_sent_at?: string | null
          pickup_slot_id?: string | null
          refunded_at?: string | null
          review_request_sent_at?: string | null
          seller_user_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          basket_amount?: number | null
          basket_eggs?: number | null
          basket_request_id?: string | null
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          customer_email?: string | null
          customer_message?: string | null
          customer_name?: string
          customer_phone?: string | null
          id?: string
          listing_id?: string
          no_show_at?: string | null
          packed_at?: string | null
          packs?: number
          paid_at?: string | null
          payment_reminder_count?: number
          payment_reminder_last_sent_at?: string | null
          payment_status?: string
          picked_up_at?: string | null
          pickup_person_name?: string | null
          pickup_person_phone?: string | null
          pickup_reminder_sent_at?: string | null
          pickup_slot_id?: string | null
          refunded_at?: string | null
          review_request_sent_at?: string | null
          seller_user_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_egg_sale_bookings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "public_egg_sale_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_egg_sale_bookings_pickup_slot_id_fkey"
            columns: ["pickup_slot_id"]
            isOneToOne: false
            referencedRelation: "egg_sale_pickup_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      public_egg_sale_listings: {
        Row: {
          auto_publish: boolean
          contact_info: string | null
          contact_phone: string | null
          created_at: string
          description: string
          eggs_per_pack: number
          expires_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          latitude: number | null
          listing_kind: string
          location: string | null
          longitude: number | null
          manage_token: string | null
          owner_email: string | null
          p12_price: number | null
          p30_price: number | null
          p6_price: number | null
          packs_available: number
          pickup_info: string | null
          price_per_pack: number
          price_tiers: NonNullable<Json>
          regular_customer_threshold: number
          reko_enabled: boolean
          reko_group_name: string | null
          reko_next_pickup_at: string | null
          reko_pickup_location: string | null
          reko_recurring_biweekly: boolean
          reko_reminder_sent_for: string | null
          reserved_packs: number
          sections: NonNullable<Json>
          slug: string
          sold_out_manually: boolean
          stock_packs: number
          stock_source: string
          submitted_ip: string | null
          swish_message: string | null
          swish_name: string | null
          swish_number: string | null
          theme: NonNullable<Json>
          title: string
          updated_at: string
          user_id: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          auto_publish?: boolean
          contact_info?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string
          eggs_per_pack?: number
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          latitude?: number | null
          listing_kind?: string
          location?: string | null
          longitude?: number | null
          manage_token?: string | null
          owner_email?: string | null
          p12_price?: number | null
          p30_price?: number | null
          p6_price?: number | null
          packs_available?: number
          pickup_info?: string | null
          price_per_pack?: number
          price_tiers?: NonNullable<Json>
          regular_customer_threshold?: number
          reko_enabled?: boolean
          reko_group_name?: string | null
          reko_next_pickup_at?: string | null
          reko_pickup_location?: string | null
          reko_recurring_biweekly?: boolean
          reko_reminder_sent_for?: string | null
          reserved_packs?: number
          sections?: NonNullable<Json>
          slug: string
          sold_out_manually?: boolean
          stock_packs?: number
          stock_source?: string
          submitted_ip?: string | null
          swish_message?: string | null
          swish_name?: string | null
          swish_number?: string | null
          theme?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string | null
          verified_at?: string | null
        }
        Update: {
          auto_publish?: boolean
          contact_info?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string
          eggs_per_pack?: number
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          latitude?: number | null
          listing_kind?: string
          location?: string | null
          longitude?: number | null
          manage_token?: string | null
          owner_email?: string | null
          p12_price?: number | null
          p30_price?: number | null
          p6_price?: number | null
          packs_available?: number
          pickup_info?: string | null
          price_per_pack?: number
          price_tiers?: NonNullable<Json>
          regular_customer_threshold?: number
          reko_enabled?: boolean
          reko_group_name?: string | null
          reko_next_pickup_at?: string | null
          reko_pickup_location?: string | null
          reko_recurring_biweekly?: boolean
          reko_reminder_sent_for?: string | null
          reserved_packs?: number
          sections?: NonNullable<Json>
          slug?: string
          sold_out_manually?: boolean
          stock_packs?: number
          stock_source?: string
          submitted_ip?: string | null
          swish_message?: string | null
          swish_name?: string | null
          swish_number?: string | null
          theme?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string | null
          verified_at?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          function_name: string
          id: string
          request_count: number
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          function_name: string
          id?: string
          request_count?: number
          user_id: string
          window_start?: string
        }
        Update: {
          function_name?: string
          id?: string
          request_count?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          redeemed_at: string | null
          referred_user_id: string
          referrer_user_id: string
          rewarded: boolean
          rewarded_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          redeemed_at?: string | null
          referred_user_id: string
          referrer_user_id: string
          rewarded?: boolean
          rewarded_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          redeemed_at?: string | null
          referred_user_id?: string
          referrer_user_id?: string
          rewarded?: boolean
          rewarded_at?: string | null
        }
        Relationships: []
      }
      reminder_settings: {
        Row: {
          created_at: string
          enabled: boolean | null
          evening_reminder: boolean | null
          evening_time: string | null
          id: string
          morning_reminder: boolean | null
          morning_time: string | null
          settings: Json | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean | null
          evening_reminder?: boolean | null
          evening_time?: string | null
          id?: string
          morning_reminder?: boolean | null
          morning_time?: string | null
          settings?: Json | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean | null
          evening_reminder?: boolean | null
          evening_time?: string | null
          id?: string
          morning_reminder?: boolean | null
          morning_time?: string | null
          settings?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reminders: {
        Row: {
          completed_at: string | null
          created_at: string
          due_date: string
          farm_id: string | null
          flock_id: string | null
          hen_id: string | null
          id: string
          notes: string | null
          recurrence: string
          reminder_type: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          due_date: string
          farm_id?: string | null
          flock_id?: string | null
          hen_id?: string | null
          id?: string
          notes?: string | null
          recurrence?: string
          reminder_type?: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          due_date?: string
          farm_id?: string | null
          flock_id?: string | null
          hen_id?: string | null
          id?: string
          notes?: string | null
          recurrence?: string
          reminder_type?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_farm_id_fkey"
            columns: ["farm_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_flock_id_fkey"
            columns: ["flock_id"]
            isOneToOne: false
            referencedRelation: "flocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_hen_id_fkey"
            columns: ["hen_id"]
            isOneToOne: false
            referencedRelation: "hens"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_leads: {
        Row: {
          business_type: string | null
          city: string | null
          created_at: string
          created_by: string | null
          do_not_contact: boolean
          found_at: string
          id: string
          last_contacted_at: string | null
          name: string
          notes: string | null
          public_email: string | null
          public_phone: string | null
          region: string | null
          relevance_score: number
          social_urls: NonNullable<Json>
          source_description: string | null
          source_title: string | null
          source_url: string | null
          status: string
          updated_at: string
          website: string | null
          website_domain: string | null
        }
        ComputedFields: never
        Insert: {
          business_type?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          do_not_contact?: boolean
          found_at?: string
          id?: string
          last_contacted_at?: string | null
          name: string
          notes?: string | null
          public_email?: string | null
          public_phone?: string | null
          region?: string | null
          relevance_score?: number
          social_urls?: NonNullable<Json>
          source_description?: string | null
          source_title?: string | null
          source_url?: string | null
          status?: string
          updated_at?: string
          website?: string | null
          website_domain?: string | null
        }
        Update: {
          business_type?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          do_not_contact?: boolean
          found_at?: string
          id?: string
          last_contacted_at?: string | null
          name?: string
          notes?: string | null
          public_email?: string | null
          public_phone?: string | null
          region?: string | null
          relevance_score?: number
          social_urls?: NonNullable<Json>
          source_description?: string | null
          source_title?: string | null
          source_url?: string | null
          status?: string
          updated_at?: string
          website?: string | null
          website_domain?: string | null
        }
        Relationships: []
      }
      scrape_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          error: string | null
          id: string
          product_id: string | null
          result: Json | null
          source_url: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          product_id?: string | null
          result?: Json | null
          source_url?: string | null
          status: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          product_id?: string | null
          result?: Json | null
          source_url?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "scrape_jobs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "affiliate_products"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_breeds: {
        Row: {
          adult_weight_hen_kg: number | null
          adult_weight_rooster_kg: number | null
          ai_model_used: string | null
          authoritative_sources: Json | null
          avg_eggs_per_year: number | null
          beginner_friendly: boolean | null
          breed_group: string | null
          broody_tendency: string | null
          cold_hardy: boolean | null
          conservation_status: string | null
          content: string | null
          created_at: string
          egg_color: string | null
          egg_size: string | null
          faq: Json | null
          generation_status: string
          id: string
          is_swedish_landrace: boolean | null
          key_facts: Json | null
          last_generated_at: string | null
          medical_disclaimer: string | null
          medically_reviewed_by: string | null
          meta_description: string | null
          meta_title: string | null
          name: string
          name_alt: string[] | null
          name_latin: string | null
          noise_level: string | null
          og_image_url: string | null
          origin_country: string | null
          published: boolean
          reviewed_at: string | null
          slug: string
          space_requirement_m2_per_hen: number | null
          summary: string | null
          temperament: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adult_weight_hen_kg?: number | null
          adult_weight_rooster_kg?: number | null
          ai_model_used?: string | null
          authoritative_sources?: Json | null
          avg_eggs_per_year?: number | null
          beginner_friendly?: boolean | null
          breed_group?: string | null
          broody_tendency?: string | null
          cold_hardy?: boolean | null
          conservation_status?: string | null
          content?: string | null
          created_at?: string
          egg_color?: string | null
          egg_size?: string | null
          faq?: Json | null
          generation_status?: string
          id?: string
          is_swedish_landrace?: boolean | null
          key_facts?: Json | null
          last_generated_at?: string | null
          medical_disclaimer?: string | null
          medically_reviewed_by?: string | null
          meta_description?: string | null
          meta_title?: string | null
          name: string
          name_alt?: string[] | null
          name_latin?: string | null
          noise_level?: string | null
          og_image_url?: string | null
          origin_country?: string | null
          published?: boolean
          reviewed_at?: string | null
          slug: string
          space_requirement_m2_per_hen?: number | null
          summary?: string | null
          temperament?: string | null
          updated_at?: string
        }
        Update: {
          adult_weight_hen_kg?: number | null
          adult_weight_rooster_kg?: number | null
          ai_model_used?: string | null
          authoritative_sources?: Json | null
          avg_eggs_per_year?: number | null
          beginner_friendly?: boolean | null
          breed_group?: string | null
          broody_tendency?: string | null
          cold_hardy?: boolean | null
          conservation_status?: string | null
          content?: string | null
          created_at?: string
          egg_color?: string | null
          egg_size?: string | null
          faq?: Json | null
          generation_status?: string
          id?: string
          is_swedish_landrace?: boolean | null
          key_facts?: Json | null
          last_generated_at?: string | null
          medical_disclaimer?: string | null
          medically_reviewed_by?: string | null
          meta_description?: string | null
          meta_title?: string | null
          name?: string
          name_alt?: string[] | null
          name_latin?: string | null
          noise_level?: string | null
          og_image_url?: string | null
          origin_country?: string | null
          published?: boolean
          reviewed_at?: string | null
          slug?: string
          space_requirement_m2_per_hen?: number | null
          summary?: string | null
          temperament?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      seo_care_topics: {
        Row: {
          ai_model_used: string | null
          authoritative_sources: Json | null
          category: string
          content: string | null
          cost_estimate_sek: string | null
          created_at: string
          difficulty_level: string | null
          faq: Json | null
          generation_status: string
          howto_steps: Json | null
          id: string
          intent: string | null
          key_facts: Json | null
          last_generated_at: string | null
          meta_description: string | null
          meta_title: string | null
          name: string
          og_image_url: string | null
          published: boolean
          required_materials: Json | null
          slug: string
          summary: string | null
          time_required: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_model_used?: string | null
          authoritative_sources?: Json | null
          category: string
          content?: string | null
          cost_estimate_sek?: string | null
          created_at?: string
          difficulty_level?: string | null
          faq?: Json | null
          generation_status?: string
          howto_steps?: Json | null
          id?: string
          intent?: string | null
          key_facts?: Json | null
          last_generated_at?: string | null
          meta_description?: string | null
          meta_title?: string | null
          name: string
          og_image_url?: string | null
          published?: boolean
          required_materials?: Json | null
          slug: string
          summary?: string | null
          time_required?: string | null
          updated_at?: string
        }
        Update: {
          ai_model_used?: string | null
          authoritative_sources?: Json | null
          category?: string
          content?: string | null
          cost_estimate_sek?: string | null
          created_at?: string
          difficulty_level?: string | null
          faq?: Json | null
          generation_status?: string
          howto_steps?: Json | null
          id?: string
          intent?: string | null
          key_facts?: Json | null
          last_generated_at?: string | null
          meta_description?: string | null
          meta_title?: string | null
          name?: string
          og_image_url?: string | null
          published?: boolean
          required_materials?: Json | null
          slug?: string
          summary?: string | null
          time_required?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      seo_indexing_queue: {
        Row: {
          action: string
          created_at: string
          entity_id: string
          entity_type: string
          generation_status: string
          id: string
          processed_at: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string
          created_at?: string
          entity_id: string
          entity_type: string
          generation_status?: string
          id?: string
          processed_at?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          generation_status?: string
          id?: string
          processed_at?: string | null
        }
        Relationships: []
      }
      seo_months: {
        Row: {
          ai_model_used: string | null
          common_problems_this_month: Json | null
          content: string | null
          created_at: string
          daylight_considerations: string | null
          egg_production_expectation: string | null
          faq: Json | null
          generation_status: string
          id: string
          key_facts: Json | null
          last_generated_at: string | null
          meta_description: string | null
          meta_title: string | null
          month_number: number
          name: string
          og_image_url: string | null
          published: boolean
          slug: string
          summary: string | null
          temperature_considerations: string | null
          typical_tasks: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_model_used?: string | null
          common_problems_this_month?: Json | null
          content?: string | null
          created_at?: string
          daylight_considerations?: string | null
          egg_production_expectation?: string | null
          faq?: Json | null
          generation_status?: string
          id?: string
          key_facts?: Json | null
          last_generated_at?: string | null
          meta_description?: string | null
          meta_title?: string | null
          month_number: number
          name: string
          og_image_url?: string | null
          published?: boolean
          slug: string
          summary?: string | null
          temperature_considerations?: string | null
          typical_tasks?: Json | null
          updated_at?: string
        }
        Update: {
          ai_model_used?: string | null
          common_problems_this_month?: Json | null
          content?: string | null
          created_at?: string
          daylight_considerations?: string | null
          egg_production_expectation?: string | null
          faq?: Json | null
          generation_status?: string
          id?: string
          key_facts?: Json | null
          last_generated_at?: string | null
          meta_description?: string | null
          meta_title?: string | null
          month_number?: number
          name?: string
          og_image_url?: string | null
          published?: boolean
          slug?: string
          summary?: string | null
          temperature_considerations?: string | null
          typical_tasks?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      seo_problem_breeds: {
        Row: {
          breed_id: string
          generation_status: string
          id: string
          note: string | null
          problem_id: string
        }
        ComputedFields: never
        Insert: {
          breed_id: string
          generation_status?: string
          id?: string
          note?: string | null
          problem_id: string
        }
        Update: {
          breed_id?: string
          generation_status?: string
          id?: string
          note?: string | null
          problem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_problem_breeds_breed_id_fkey"
            columns: ["breed_id"]
            isOneToOne: false
            referencedRelation: "seo_breeds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_problem_breeds_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "seo_problems"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_problems: {
        Row: {
          ai_model_used: string | null
          authoritative_sources: Json | null
          category: string
          causes: Json | null
          content: string | null
          created_at: string
          diagnosis_steps: Json | null
          faq: Json | null
          generation_status: string
          id: string
          is_notifiable: boolean | null
          is_zoonotic: boolean | null
          key_facts: Json | null
          last_generated_at: string | null
          medical_disclaimer: string | null
          medically_reviewed_by: string | null
          meta_description: string | null
          meta_title: string | null
          name: string
          name_alt: string[] | null
          og_image_url: string | null
          prevention_steps: Json | null
          published: boolean
          reviewed_at: string | null
          severity: string | null
          slug: string
          summary: string | null
          symptoms: Json | null
          treatment_overview: string | null
          updated_at: string
          when_to_call_vet: string | null
        }
        ComputedFields: never
        Insert: {
          ai_model_used?: string | null
          authoritative_sources?: Json | null
          category: string
          causes?: Json | null
          content?: string | null
          created_at?: string
          diagnosis_steps?: Json | null
          faq?: Json | null
          generation_status?: string
          id?: string
          is_notifiable?: boolean | null
          is_zoonotic?: boolean | null
          key_facts?: Json | null
          last_generated_at?: string | null
          medical_disclaimer?: string | null
          medically_reviewed_by?: string | null
          meta_description?: string | null
          meta_title?: string | null
          name: string
          name_alt?: string[] | null
          og_image_url?: string | null
          prevention_steps?: Json | null
          published?: boolean
          reviewed_at?: string | null
          severity?: string | null
          slug: string
          summary?: string | null
          symptoms?: Json | null
          treatment_overview?: string | null
          updated_at?: string
          when_to_call_vet?: string | null
        }
        Update: {
          ai_model_used?: string | null
          authoritative_sources?: Json | null
          category?: string
          causes?: Json | null
          content?: string | null
          created_at?: string
          diagnosis_steps?: Json | null
          faq?: Json | null
          generation_status?: string
          id?: string
          is_notifiable?: boolean | null
          is_zoonotic?: boolean | null
          key_facts?: Json | null
          last_generated_at?: string | null
          medical_disclaimer?: string | null
          medically_reviewed_by?: string | null
          meta_description?: string | null
          meta_title?: string | null
          name?: string
          name_alt?: string[] | null
          og_image_url?: string | null
          prevention_steps?: Json | null
          published?: boolean
          reviewed_at?: string | null
          severity?: string | null
          slug?: string
          summary?: string | null
          symptoms?: Json | null
          treatment_overview?: string | null
          updated_at?: string
          when_to_call_vet?: string | null
        }
        Relationships: []
      }
      seo_settings: {
        Row: {
          created_at: string
          default_ai_model: string
          default_medical_disclaimer: string | null
          editorial_org_name: string
          generation_status: string
          id: string
          last_sitemap_ping_at: string | null
          llms_txt_enabled: boolean
          public_routes_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_ai_model?: string
          default_medical_disclaimer?: string | null
          editorial_org_name?: string
          generation_status?: string
          id?: string
          last_sitemap_ping_at?: string | null
          llms_txt_enabled?: boolean
          public_routes_enabled?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_ai_model?: string
          default_medical_disclaimer?: string | null
          editorial_org_name?: string
          generation_status?: string
          id?: string
          last_sitemap_ping_at?: string | null
          llms_txt_enabled?: boolean
          public_routes_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      shop_orders: {
        Row: {
          admin_note: string | null
          amount_total_ore: number
          completed_at: string | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          discount_ore: number
          fulfillment_status: string
          id: string
          items: NonNullable<Json>
          order_number: string | null
          paid_at: string | null
          payment_intent_id: string | null
          public_token: string | null
          shipped_at: string | null
          shipping_address: Json | null
          shipping_ore: number
          status: string
          stock_applied: boolean
          stripe_session_id: string | null
          subtotal_ore: number
          tracking_number: string | null
          tracking_url: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount_total_ore?: number
          completed_at?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          discount_ore?: number
          fulfillment_status?: string
          id?: string
          items?: NonNullable<Json>
          order_number?: string | null
          paid_at?: string | null
          payment_intent_id?: string | null
          public_token?: string | null
          shipped_at?: string | null
          shipping_address?: Json | null
          shipping_ore?: number
          status?: string
          stock_applied?: boolean
          stripe_session_id?: string | null
          subtotal_ore?: number
          tracking_number?: string | null
          tracking_url?: string | null
          user_id?: string | null
        }
        Update: {
          admin_note?: string | null
          amount_total_ore?: number
          completed_at?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          discount_ore?: number
          fulfillment_status?: string
          id?: string
          items?: NonNullable<Json>
          order_number?: string | null
          paid_at?: string | null
          payment_intent_id?: string | null
          public_token?: string | null
          shipped_at?: string | null
          shipping_address?: Json | null
          shipping_ore?: number
          status?: string
          stock_applied?: boolean
          stripe_session_id?: string | null
          subtotal_ore?: number
          tracking_number?: string | null
          tracking_url?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      shop_product_variants: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          options: NonNullable<Json>
          price_override_ore: number | null
          product_id: string
          sku: string | null
          sort_order: number
          stock: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          options?: NonNullable<Json>
          price_override_ore?: number | null
          product_id: string
          sku?: string | null
          sort_order?: number
          stock?: number | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          options?: NonNullable<Json>
          price_override_ore?: number | null
          product_id?: string
          sku?: string | null
          sort_order?: number
          stock?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "shop_products"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_products: {
        Row: {
          active: boolean
          badge: string | null
          category: string | null
          created_at: string
          description: string
          emoji: string
          featured: boolean
          features: string[]
          id: string
          image_url: string | null
          images: string[]
          is_example: boolean
          long_description: string | null
          name: string
          price_ore: number
          shipping_days_max: number | null
          shipping_days_min: number | null
          slug: string
          sort_order: number
          specifications: NonNullable<Json>
          stock: number | null
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          badge?: string | null
          category?: string | null
          created_at?: string
          description?: string
          emoji?: string
          featured?: boolean
          features?: string[]
          id?: string
          image_url?: string | null
          images?: string[]
          is_example?: boolean
          long_description?: string | null
          name: string
          price_ore: number
          shipping_days_max?: number | null
          shipping_days_min?: number | null
          slug: string
          sort_order?: number
          specifications?: NonNullable<Json>
          stock?: number | null
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          active?: boolean
          badge?: string | null
          category?: string | null
          created_at?: string
          description?: string
          emoji?: string
          featured?: boolean
          features?: string[]
          id?: string
          image_url?: string | null
          images?: string[]
          is_example?: boolean
          long_description?: string | null
          name?: string
          price_ore?: number
          shipping_days_max?: number | null
          shipping_days_min?: number | null
          slug?: string
          sort_order?: number
          specifications?: NonNullable<Json>
          stock?: number | null
          updated_at?: string
          vat_rate?: number
        }
        Relationships: []
      }
      shop_withdrawal_requests: {
        Row: {
          admin_note: string | null
          confirmation_code: string
          created_at: string
          customer_email: string
          customer_message: string | null
          id: string
          order_id: string
          order_number: string
          receipt_method: string
          requested_at: string
          requested_items: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          confirmation_code: string
          created_at?: string
          customer_email: string
          customer_message?: string | null
          id?: string
          order_id: string
          order_number: string
          receipt_method: string
          requested_at?: string
          requested_items: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          confirmation_code?: string
          created_at?: string
          customer_email?: string
          customer_message?: string | null
          id?: string
          order_id?: string
          order_number?: string
          receipt_method?: string
          requested_at?: string
          requested_items?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_withdrawal_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          category: string | null
          created_at: string
          date: string
          description: string | null
          id: string
          source_egg_sale_id: string | null
          source_feed_receipt_id: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string | null
          created_at?: string
          date: string
          description?: string | null
          id?: string
          source_egg_sale_id?: string | null
          source_feed_receipt_id?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string | null
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          source_egg_sale_id?: string | null
          source_feed_receipt_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          metadata: Json | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          metadata?: Json | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          metadata?: Json | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      weather_advice_cache: {
        Row: {
          cache_date: string
          city_name: string | null
          created_at: string
          history_insight: string | null
          id: string
          latitude: number | null
          longitude: number | null
          model: string | null
          production_forecast: string | null
          summary: string | null
          today_advice: string | null
          updated_at: string
          user_id: string
          weather_snapshot: Json | null
          week_advice: string | null
        }
        ComputedFields: never
        Insert: {
          cache_date?: string
          city_name?: string | null
          created_at?: string
          history_insight?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          model?: string | null
          production_forecast?: string | null
          summary?: string | null
          today_advice?: string | null
          updated_at?: string
          user_id: string
          weather_snapshot?: Json | null
          week_advice?: string | null
        }
        Update: {
          cache_date?: string
          city_name?: string | null
          created_at?: string
          history_insight?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          model?: string | null
          production_forecast?: string | null
          summary?: string | null
          today_advice?: string | null
          updated_at?: string
          user_id?: string
          weather_snapshot?: Json | null
          week_advice?: string | null
        }
        Relationships: []
      }
      weather_alert_preferences: {
        Row: {
          city_name: string | null
          cold_threshold_c: number
          created_at: string
          enabled: boolean
          heat_threshold_c: number
          id: string
          latitude: number | null
          longitude: number | null
          notify_email: boolean
          notify_in_app: boolean
          rain_threshold_mm: number
          updated_at: string
          user_id: string
          wind_threshold_ms: number
        }
        ComputedFields: never
        Insert: {
          city_name?: string | null
          cold_threshold_c?: number
          created_at?: string
          enabled?: boolean
          heat_threshold_c?: number
          id?: string
          latitude?: number | null
          longitude?: number | null
          notify_email?: boolean
          notify_in_app?: boolean
          rain_threshold_mm?: number
          updated_at?: string
          user_id: string
          wind_threshold_ms?: number
        }
        Update: {
          city_name?: string | null
          cold_threshold_c?: number
          created_at?: string
          enabled?: boolean
          heat_threshold_c?: number
          id?: string
          latitude?: number | null
          longitude?: number | null
          notify_email?: boolean
          notify_in_app?: boolean
          rain_threshold_mm?: number
          updated_at?: string
          user_id?: string
          wind_threshold_ms?: number
        }
        Relationships: []
      }
      weather_alerts_sent: {
        Row: {
          alert_date: string
          alert_type: string
          created_at: string
          details: Json | null
          forecast_date: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alert_date: string
          alert_type: string
          created_at?: string
          details?: Json | null
          forecast_date: string
          id?: string
          user_id: string
        }
        Update: {
          alert_date?: string
          alert_type?: string
          created_at?: string
          details?: Json | null
          forecast_date?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      advertiser_config: {
        Row: {
          adtraction_advertiser_id: string | null
          base_tracking_url: string | null
          base_url: string | null
          commission_rate: number | null
          id: string | null
          is_active: boolean | null
          name: string | null
          partner_id: string | null
          pin_domain: string | null
          slug: string | null
        }
        ComputedFields: never
        Insert: {
          adtraction_advertiser_id?: string | null
          base_tracking_url?: never
          base_url?: string | null
          commission_rate?: number | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          partner_id?: never
          pin_domain?: string | null
          slug?: string | null
        }
        Update: {
          adtraction_advertiser_id?: string | null
          base_tracking_url?: never
          base_url?: string | null
          commission_rate?: number | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          partner_id?: never
          pin_domain?: string | null
          slug?: string | null
        }
        Relationships: []
      }
      affiliate_advertisers_public: {
        Row: {
          adtraction_advertiser_id: string | null
          base_url: string | null
          commission_rate: number | null
          cookie_days: number | null
          created_at: string | null
          id: string | null
          is_active: boolean | null
          name: string | null
          pin_domain: string | null
          slug: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          adtraction_advertiser_id?: string | null
          base_url?: string | null
          commission_rate?: number | null
          cookie_days?: number | null
          created_at?: string | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          pin_domain?: string | null
          slug?: string | null
          updated_at?: string | null
        }
        Update: {
          adtraction_advertiser_id?: string | null
          base_url?: string | null
          commission_rate?: number | null
          cookie_days?: number | null
          created_at?: string | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          pin_domain?: string | null
          slug?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      can_start_hatch: { Args: never; Returns: boolean }
      update_hatch: {
        Args: {
          p_id: string
          p_version: string
          p_name: string | null
          p_species: string
          p_eggs: number
          p_start: string
          p_breed: string | null
          p_incubator: string | null
          p_pair: string | null
        }
        Returns: undefined
      }
      correct_hatch_outcome: {
        Args: {
          p_id: string
          p_count: number
          p_day: string
          p_add_birds: boolean
          p_previous_count: number
          p_previous_day: string
        }
        Returns: undefined
      }
      reopen_hatch: {
        Args: { p_id: string; p_previous_count: number; p_previous_day: string }
        Returns: undefined
      }
      remove_hatch_photo: { Args: { p_observation: string }; Returns: string | null }
      save_hen_weight: {
        Args: { p_hen: string; p_day: string; p_grams: number; p_previous: number | null }
        Returns: number
      }
      move_flock_birds: {
        Args: { p_target: string; p_birds: string[] }
        Returns: number
      }
      accept_member_invitation: {
        Args: { p_actor: string; p_token: string }
        Returns: {
          farm_name: string
          invitation_id: string
          inviter_id: string
          membership_role: string
        }[]
      }
      accept_waitlist_offer: { Args: { p_token: string }; Returns: Json }
      achievement_progress: {
        Args: { _metric: string; _uid: string }
        Returns: number
      }
      achievement_rule: {
        Args: { _achievement_id: string }
        Returns: {
          metric: string
          target: number
          tier: string
        }[]
      }
      active_native_push_tokens: {
        Args: { p_token?: string; p_user_ids: string[] }
        Returns: {
          created_at: string
          device_info: Json | null
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "device_tokens"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_set_premium: {
        Args: { _days?: number; _mode: string; _user_id: string }
        Returns: undefined
      }
      apply_apple_iap_entitlement: {
        Args: { _entitlement: Json; _user_id: string }
        Returns: Json
      }
      apply_google_play_purchase: {
        Args: { _purchase_token: string; _state: Json; _user_id: string }
        Returns: Json
      }
      apply_stripe_plus_status: {
        Args: {
          _active: boolean
          _customer_id: string
          _observed_at: string
          _period_end: string
          _user_id: string
        }
        Returns: undefined
      }
      basket_listing_packs: { Args: { p_listing: string }; Returns: number }
      basket_totals: { Args: { p_owner: string }; Returns: Json }
      billing_without_google_expiry: {
        Args: { cached: string; prefs: Json }
        Returns: string
      }
      build_affiliate_url: {
        Args: { p_advertiser_id: string; p_product_url: string }
        Returns: string
      }
      cancel_booking_by_token: { Args: { p_token: string }; Returns: Json }
      cancel_egg_subscription: {
        Args: { p_reason?: string; p_subscription_id: string }
        Returns: Json
      }
      cancel_order_by_token: { Args: { p_token: string }; Returns: Json }
      check_rate_limit: {
        Args: {
          _function_name: string
          _max_requests: number
          _user_id: string
          _window_minutes?: number
        }
        Returns: boolean
      }
      claim_achievement_reward: {
        Args: { _achievement_id: string; _tier: string }
        Returns: Json
      }
      claim_cron_ticket: {
        Args: { _function: string; _ticket: string }
        Returns: boolean
      }
      claim_due_egg_subscriptions: {
        Args: { p_limit?: number }
        Returns: {
          cancellation_reason: string | null
          cancelled_at: string | null
          consecutive_failures: number
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string | null
          frequency: string
          id: string
          last_booking_id: string | null
          last_error: string | null
          listing_id: string
          next_run_at: string
          notes: string | null
          packs: number
          paused_until: string | null
          pickup_slot_id: string | null
          preferred_weekday: number | null
          seller_user_id: string
          skip_next: boolean
          status: string
          total_bookings: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "egg_sale_subscriptions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_egg_notifications: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          booking_id: string | null
          created_at: string
          data: NonNullable<Json>
          deliver_after: string
          delivered_at: string | null
          destination: string | null
          error_message: string | null
          id: string
          kind: string
          listing_id: string | null
          state: string
          unique_key: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "egg_sale_notification_queue"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_egg_reminder: { Args: { p_user: string }; Returns: boolean }
      cleanup_old_client_error_logs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      complete_care_round: {
        Args: {
          p_day: string
          p_eggs: number
          p_note: string
          p_round: string
          p_token: string
        }
        Returns: boolean
      }
      complete_egg_notification: {
        Args: { p_error?: string; p_id: string }
        Returns: undefined
      }
      complete_egg_subscription_run: {
        Args: {
          p_booking_id?: string
          p_error?: string
          p_id: string
          p_next_run_at?: string
          p_ok: boolean
        }
        Returns: undefined
      }
      configure_egg_basket: {
        Args: {
          p_day: string
          p_household: number
          p_listing: string
          p_opening: number
        }
        Returns: undefined
      }
      confirm_egg_withdrawal: {
        Args: { p_held: number; p_log: string; p_revision: string }
        Returns: undefined
      }
      confirm_hatch_outcome: {
        Args: {
          p_add_birds: boolean
          p_count: number
          p_day: string
          p_father: string
          p_flock: string
          p_id: string
          p_mother: string
        }
        Returns: string
      }
      confirm_public_egg_alert: { Args: { p_token: string }; Returns: Json }
      count_user_backups_today: { Args: { _uid: string }; Returns: number }
      count_user_reports_today: { Args: { _uid: string }; Returns: number }
      create_hen_handoff: {
        Args: { p_hen: string; p_parents: boolean; p_photo: boolean }
        Returns: string
      }
      create_next_waitlist_offer: {
        Args: { p_listing_id: string; p_packs?: number }
        Returns: Json
      }
      deactivate_expired_simple_listings: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      digital_finalize_paid_order:
        | {
            Args: {
              p_amount_total_ore: number
              p_customer_email: string
              p_order_id: string
              p_payment_intent_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_amount_total_ore: number
              p_currency?: string
              p_customer_email: string
              p_livemode?: boolean
              p_order_id: string
              p_payment_intent_id: string
              p_verified_country?: string
            }
            Returns: Json
          }
      digital_issue_receipt: {
        Args: {
          p_message_id: string
          p_order_id: string
          p_payload: Json
          p_token_hash: string
        }
        Returns: Json
      }
      digital_rate_limit: {
        Args: {
          p_key_hash: string
          p_max: number
          p_scope: string
          p_window_minutes: number
        }
        Returns: boolean
      }
      digital_register_download: {
        Args: {
          p_ip_hash?: string
          p_max_per_hour?: number
          p_token_hash: string
          p_user_agent?: string
        }
        Returns: Json
      }
      disconnect_coop_door: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      due_egg_reminders: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          email: string
          user_id: string
        }[]
      }
      egg_forecast_report: { Args: Record<PropertyKey, never>; Returns: Json }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enable_round_reminder_schedule: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      expire_marketplace_listings: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      farm_coop_doors: {
        Args: Record<PropertyKey, never>
        Returns: {
          mine: boolean
          observed_at: string
          position: string
        }[]
      }
      farm_growth_totals: { Args: Record<PropertyKey, never>; Returns: Json }
      get_affiliate_article_profile: {
        Args: { p_slug: string }
        Returns: {
          article_count: number
          max_blocks: number
          percentile: number
          rank_30d: number
          tier: string
          unique_visitors_30d: number
          views_30d: number
        }[]
      }
      get_booking_by_token: { Args: { p_token: string }; Returns: Json }
      get_egg_sale_listing_stats: {
        Args: { p_days?: number; p_listing_id: string }
        Returns: Json
      }
      get_farm_member_display_names: {
        Args: { _uid: string }
        Returns: {
          display_name: string
          user_id: string
        }[]
      }
      get_farm_user_ids: { Args: { _uid: string }; Returns: string[] }
      get_flock_benchmark: {
        Args: Record<PropertyKey, never>
        Returns: {
          national_avg_eggs_per_hen: number
          sample_flocks: number
          user_eggs_per_hen: number
          user_percentile: number
        }[]
      }
      get_hen_ancestors: {
        Args: { _generations?: number; _hen_id: string }
        Returns: {
          birth_date: string
          breed: string
          color: string
          depth: number
          father_id: string
          hen_type: string
          id: string
          image_url: string
          mother_id: string
          name: string
          relation: string
        }[]
      }
      get_order_by_token: { Args: { p_token: string }; Returns: Json }
      get_public_egg_sale_reserved_packs: {
        Args: { p_listing_id: string }
        Returns: number
      }
      get_public_egg_sale_social_proof: {
        Args: { p_listing_id: string }
        Returns: {
          bookings_today: number
          last_booked_at: string
        }[]
      }
      get_shop_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      get_user_farm_ids: { Args: { _uid: string }; Returns: string[] }
      get_waitlist_offer: { Args: { p_token: string }; Returns: Json }
      grant_premium_days: {
        Args: { _days: number; _user_id: string }
        Returns: undefined
      }
      grant_referral_reward_for_referred: {
        Args: { _referred_user_id: string }
        Returns: boolean
      }
      has_farm_role_for_owner: {
        Args: { _owner_uid: string; _required_role?: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      html_escape: { Args: { _value: string }; Returns: string }
      increment_marketplace_view: {
        Args: { _slug: string }
        Returns: undefined
      }
      invoke_cron_function: {
        Args: { _body?: Json; _function: string; _timeout_ms?: number }
        Returns: number
      }
      is_verified_egg_seller: { Args: { _seller_id: string }; Returns: boolean }
      list_pickup_slots_by_token: { Args: { p_token: string }; Returns: Json }
      lock_egg_withdrawal_farm: {
        Args: { p_owner: string }
        Returns: undefined
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_basket_withdrawals: {
        Args: Record<PropertyKey, never>
        Returns: {
          day: string
          eggs: number
          held: number
          kind: string
          log_id: string
          logged_at: string
          revision: string
          source: string
        }[]
      }
      my_egg_basket: { Args: Record<PropertyKey, never>; Returns: Json }
      pair_coop_door: { Args: Record<PropertyKey, never>; Returns: string }
      pause_egg_subscription: {
        Args: { p_paused_until?: string; p_subscription_id: string }
        Returns: Json
      }
      process_referral: {
        Args: { _new_user_id: string; _referral_code: string }
        Returns: boolean
      }
      publish_basket_packs: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      read_care_pass: { Args: { p_token: string }; Returns: Json }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      read_hen_handoff: { Args: { p_token: string }; Returns: Json }
      receive_flock_plan: {
        Args: { p_id: string; p_name: string; p_quantity: number }
        Returns: string
      }
      receive_hen_handoff: {
        Args: { p_flock: string; p_token: string }
        Returns: string
      }
      record_basket_use: {
        Args: { p_eggs: number; p_id: string; p_reason: string }
        Returns: undefined
      }
      refresh_egg_withdrawal: { Args: { p_log: string }; Returns: undefined }
      register_native_push: {
        Args: { p_platform: string; p_registration_id: string; p_token: string }
        Returns: boolean
      }
      report_coop_door: {
        Args: { p_observed_at: string; p_position: string; p_token: string }
        Returns: boolean
      }
      request_public_egg_alert: {
        Args: {
          p_email: string
          p_ort_name?: string
          p_ort_slug?: string
          p_source?: string
          p_utm_campaign?: string
          p_utm_medium?: string
          p_utm_source?: string
        }
        Returns: Json
      }
      reschedule_order_by_token: {
        Args: { p_new_slot_id: string; p_token: string }
        Returns: Json
      }
      resume_egg_subscription: {
        Args: { p_subscription_id: string }
        Returns: Json
      }
      save_feed_receipt: {
        Args: {
          p_cost: number
          p_day: string
          p_id: string
          p_item: string
          p_kg: number
          p_name: string
        }
        Returns: string
      }
      save_flock_plan: {
        Args: {
          p_bird_price: number
          p_breed: string
          p_id: string
          p_quantity: number
          p_setup_cost: number
        }
        Returns: string
      }
      seo_public_routes_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      set_farm_chore_completion: {
        Args: {
          p_chore_id: string
          p_complete: boolean
          p_completion_id?: string
          p_date: string
          p_timezone?: string
        }
        Returns: Json
      }
      set_lifetime_premium: {
        Args: { _is_lifetime: boolean; _user_id: string }
        Returns: undefined
      }
      shop_admin_update_order_fulfillment: {
        Args: {
          p_admin_note?: string
          p_fulfillment_status: string
          p_order_id: string
          p_tracking_number?: string
          p_tracking_url?: string
        }
        Returns: Json
      }
      shop_finalize_paid_order: {
        Args: {
          p_amount_total_ore: number
          p_customer_email?: string
          p_customer_name?: string
          p_customer_phone?: string
          p_discount_ore?: number
          p_order_id: string
          p_payment_intent_id?: string
          p_shipping_address?: Json
        }
        Returns: Json
      }
      shop_launch_checklist: { Args: Record<PropertyKey, never>; Returns: Json }
      shop_public_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      shop_variant_order_usage: {
        Args: { p_variant_id: string }
        Returns: number
      }
      start_farm_program: {
        Args: { p_day: string; p_program: string }
        Returns: boolean
      }
      sync_profile_from_auth: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      transition_egg_booking_status: {
        Args: { p_booking_id: string; p_new_status: string; p_note?: string }
        Returns: Json
      }
      unaccent: { Args: { "": string }; Returns: string }
      unsubscribe_public_egg_alert: { Args: { p_token: string }; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
