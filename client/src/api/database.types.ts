export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      accounts: {
        Row: {
          allowed_user_ids: string[];
          archived: boolean;
          created_at: string;
          currency: string;
          id: string;
          kind: string;
          name: string;
          opening_balance: number;
          owner_id: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[];
          archived?: boolean;
          created_at?: string;
          currency?: string;
          id?: string;
          kind?: string;
          name: string;
          opening_balance?: number;
          owner_id?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          allowed_user_ids?: string[];
          archived?: boolean;
          created_at?: string;
          currency?: string;
          id?: string;
          kind?: string;
          name?: string;
          opening_balance?: number;
          owner_id?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          after: Json | null;
          at: string;
          before: Json | null;
          entity_id: string;
          entity_type: string;
          event_id: string;
          household_id: string | null;
          id: number;
          operation: string;
          scope: string;
          summary: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          after?: Json | null;
          at?: string;
          before?: Json | null;
          entity_id: string;
          entity_type: string;
          event_id?: string;
          household_id?: string | null;
          id?: never;
          operation: string;
          scope: string;
          summary?: string;
          user_id?: string | null;
        };
        Update: {
          after?: Json | null;
          at?: string;
          before?: Json | null;
          entity_id?: string;
          entity_type?: string;
          event_id?: string;
          household_id?: string | null;
          id?: never;
          operation?: string;
          scope?: string;
          summary?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          archived: boolean;
          created_at: string;
          household_id: string | null;
          icon: string;
          id: string;
          key: string | null;
          kind: string;
          name: string;
          owner_id: string | null;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          archived?: boolean;
          created_at?: string;
          household_id?: string | null;
          icon?: string;
          id?: string;
          key?: string | null;
          kind: string;
          name: string;
          owner_id?: string | null;
          position?: number;
        };
        Update: {
          archived?: boolean;
          created_at?: string;
          household_id?: string | null;
          icon?: string;
          id?: string;
          key?: string | null;
          kind?: string;
          name?: string;
          owner_id?: string | null;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'categories_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      conversation_members: {
        Row: {
          conversation_id: string;
          joined_at: string;
          last_read_at: string;
          muted: boolean;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          conversation_id: string;
          joined_at?: string;
          last_read_at?: string;
          muted?: boolean;
          user_id: string;
        };
        Update: {
          conversation_id?: string;
          joined_at?: string;
          last_read_at?: string;
          muted?: boolean;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'conversation_members_conversation_id_fkey';
            columns: ['conversation_id'];
            isOneToOne: false;
            referencedRelation: 'conversations';
            referencedColumns: ['id'];
          },
        ];
      };
      conversations: {
        Row: {
          created_at: string;
          created_by: string | null;
          household_id: string;
          id: string;
          kind: string;
          pair: string[] | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          household_id: string;
          id?: string;
          kind: string;
          pair?: string[] | null;
          title?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          household_id?: string;
          id?: string;
          kind?: string;
          pair?: string[] | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'conversations_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      events: {
        Row: {
          allowed_user_ids: string[];
          amount: number | null;
          cancelled: boolean;
          created_at: string;
          end_time: string | null;
          ends_on: string;
          every: number;
          household_id: string | null;
          id: string;
          kind: string;
          note: string;
          owner_id: string | null;
          participant_ids: string[];
          place: string;
          remind: number[];
          responsible_id: string | null;
          skipped: string[];
          start_time: string | null;
          starts_on: string;
          title: string;
          unit: string | null;
          until: string | null;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[];
          amount?: number | null;
          cancelled?: boolean;
          created_at?: string;
          end_time?: string | null;
          ends_on: string;
          every?: number;
          household_id?: string | null;
          id?: string;
          kind?: string;
          note?: string;
          owner_id?: string | null;
          participant_ids?: string[];
          place?: string;
          remind?: number[];
          responsible_id?: string | null;
          skipped?: string[];
          start_time?: string | null;
          starts_on: string;
          title: string;
          unit?: string | null;
          until?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          allowed_user_ids?: string[];
          amount?: number | null;
          cancelled?: boolean;
          created_at?: string;
          end_time?: string | null;
          ends_on?: string;
          every?: number;
          household_id?: string | null;
          id?: string;
          kind?: string;
          note?: string;
          owner_id?: string | null;
          participant_ids?: string[];
          place?: string;
          remind?: number[];
          responsible_id?: string | null;
          skipped?: string[];
          start_time?: string | null;
          starts_on?: string;
          title?: string;
          unit?: string | null;
          until?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'events_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      files: {
        Row: {
          allowed_user_ids: string[];
          created_at: string;
          deleted_at: string | null;
          entity_id: string | null;
          entity_type: string | null;
          household_id: string | null;
          id: string;
          kind: string;
          mime: string;
          note: string;
          owner_id: string;
          path: string;
          size: number;
          title: string;
          updated_at: string;
          valid_until: string | null;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[];
          created_at?: string;
          deleted_at?: string | null;
          entity_id?: string | null;
          entity_type?: string | null;
          household_id?: string | null;
          id?: string;
          kind?: string;
          mime: string;
          note?: string;
          owner_id?: string;
          path: string;
          size: number;
          title: string;
          updated_at?: string;
          valid_until?: string | null;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          allowed_user_ids?: string[];
          created_at?: string;
          deleted_at?: string | null;
          entity_id?: string | null;
          entity_type?: string | null;
          household_id?: string | null;
          id?: string;
          kind?: string;
          mime?: string;
          note?: string;
          owner_id?: string;
          path?: string;
          size?: number;
          title?: string;
          updated_at?: string;
          valid_until?: string | null;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'files_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      goal_entries: {
        Row: {
          amount: number;
          cancelled: boolean;
          created_at: string;
          day: string;
          goal_id: string;
          id: string;
          note: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          cancelled?: boolean;
          created_at?: string;
          day?: string;
          goal_id: string;
          id?: string;
          note?: string;
          user_id?: string | null;
        };
        Update: {
          amount?: number;
          cancelled?: boolean;
          created_at?: string;
          day?: string;
          goal_id?: string;
          id?: string;
          note?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'goal_entries_goal_id_fkey';
            columns: ['goal_id'];
            isOneToOne: false;
            referencedRelation: 'goal_status';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'goal_entries_goal_id_fkey';
            columns: ['goal_id'];
            isOneToOne: false;
            referencedRelation: 'goals';
            referencedColumns: ['id'];
          },
        ];
      };
      goals: {
        Row: {
          allowed_user_ids: string[];
          created_at: string;
          deadline: string | null;
          household_id: string | null;
          id: string;
          note: string;
          owner_id: string | null;
          status: string;
          target: number;
          title: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[];
          created_at?: string;
          deadline?: string | null;
          household_id?: string | null;
          id?: string;
          note?: string;
          owner_id?: string | null;
          status?: string;
          target: number;
          title: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          allowed_user_ids?: string[];
          created_at?: string;
          deadline?: string | null;
          household_id?: string | null;
          id?: string;
          note?: string;
          owner_id?: string | null;
          status?: string;
          target?: number;
          title?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'goals_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      guru_marks: {
        Row: {
          exceptional: boolean;
          transaction_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          exceptional: boolean;
          transaction_id: string;
          user_id?: string;
        };
        Update: {
          exceptional?: boolean;
          transaction_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'guru_marks_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'debt_status';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'guru_marks_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
        ];
      };
      guru_settings: {
        Row: {
          disabled: string[];
          enabled: boolean;
          frequency: string;
          lessons: NonNullable<Json>;
          reserve: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          disabled?: string[];
          enabled?: boolean;
          frequency?: string;
          lessons?: NonNullable<Json>;
          reserve?: number | null;
          user_id: string;
        };
        Update: {
          disabled?: string[];
          enabled?: boolean;
          frequency?: string;
          lessons?: NonNullable<Json>;
          reserve?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      guru_tasks: {
        Row: {
          baseline: number | null;
          category_id: string | null;
          created_at: string;
          evaluated_at: string | null;
          from_on: string;
          id: string;
          kind: string;
          result: number | null;
          status: string;
          step: string;
          target: number | null;
          tip: string;
          title: string;
          to_on: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          baseline?: number | null;
          category_id?: string | null;
          created_at?: string;
          evaluated_at?: string | null;
          from_on?: string;
          id?: string;
          kind: string;
          result?: number | null;
          status?: string;
          step?: string;
          target?: number | null;
          tip: string;
          title: string;
          to_on: string;
          user_id?: string;
        };
        Update: {
          baseline?: number | null;
          category_id?: string | null;
          created_at?: string;
          evaluated_at?: string | null;
          from_on?: string;
          id?: string;
          kind?: string;
          result?: number | null;
          status?: string;
          step?: string;
          target?: number | null;
          tip?: string;
          title?: string;
          to_on?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'guru_tasks_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      home_tiles: {
        Row: {
          category_ids: string[];
          color: string;
          created_at: string;
          household_id: string;
          icon: string;
          id: string;
          is_rest: boolean;
          monthly_plan: number | null;
          name: string;
          position: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_ids?: string[];
          color?: string;
          created_at?: string;
          household_id: string;
          icon?: string;
          id?: string;
          is_rest?: boolean;
          monthly_plan?: number | null;
          name: string;
          position?: number;
          updated_at?: string;
        };
        Update: {
          category_ids?: string[];
          color?: string;
          created_at?: string;
          household_id?: string;
          icon?: string;
          id?: string;
          is_rest?: boolean;
          monthly_plan?: number | null;
          name?: string;
          position?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'home_tiles_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      household_members: {
        Row: {
          household_id: string;
          joined_at: string;
          role: Database['public']['Enums']['member_role'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          household_id: string;
          joined_at?: string;
          role?: Database['public']['Enums']['member_role'];
          user_id: string;
        };
        Update: {
          household_id?: string;
          joined_at?: string;
          role?: Database['public']['Enums']['member_role'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'household_members_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      households: {
        Row: {
          cover_path: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          household_id: string;
          id: string;
          invited_by: string | null;
          revoked_at: string | null;
          role: Database['public']['Enums']['member_role'];
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          household_id: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role?: Database['public']['Enums']['member_role'];
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          household_id?: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role?: Database['public']['Enums']['member_role'];
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      items: {
        Row: {
          allowed_user_ids: string[];
          bought_on: string | null;
          category: string;
          condition: string;
          created_at: string;
          estimated_value: number | null;
          gone_on: string | null;
          household_id: string | null;
          id: string;
          note: string;
          owner_id: string | null;
          place: string;
          price: number | null;
          sold_price: number | null;
          status: string;
          title: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[];
          bought_on?: string | null;
          category?: string;
          condition?: string;
          created_at?: string;
          estimated_value?: number | null;
          gone_on?: string | null;
          household_id?: string | null;
          id?: string;
          note?: string;
          owner_id?: string | null;
          place?: string;
          price?: number | null;
          sold_price?: number | null;
          status?: string;
          title: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          allowed_user_ids?: string[];
          bought_on?: string | null;
          category?: string;
          condition?: string;
          created_at?: string;
          estimated_value?: number | null;
          gone_on?: string | null;
          household_id?: string | null;
          id?: string;
          note?: string;
          owner_id?: string | null;
          place?: string;
          price?: number | null;
          sold_price?: number | null;
          status?: string;
          title?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'items_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      message_reactions: {
        Row: {
          emoji: string;
          message_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          emoji: string;
          message_id: string;
          user_id?: string;
        };
        Update: {
          emoji?: string;
          message_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'message_reactions_message_id_fkey';
            columns: ['message_id'];
            isOneToOne: false;
            referencedRelation: 'messages';
            referencedColumns: ['id'];
          },
        ];
      };
      messages: {
        Row: {
          author_id: string | null;
          body: string;
          conversation_id: string;
          created_at: string;
          deleted_at: string | null;
          edited_at: string | null;
          files: number;
          id: string;
          link: string | null;
          link_title: string | null;
          pinned_at: string | null;
          pinned_by: string | null;
          reply_to: string | null;
          search: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body?: string;
          conversation_id: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          files?: number;
          id?: string;
          link?: string | null;
          link_title?: string | null;
          pinned_at?: string | null;
          pinned_by?: string | null;
          reply_to?: string | null;
          search?: never;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          conversation_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          files?: number;
          id?: string;
          link?: string | null;
          link_title?: string | null;
          pinned_at?: string | null;
          pinned_by?: string | null;
          reply_to?: string | null;
          search?: never;
        };
        Relationships: [
          {
            foreignKeyName: 'messages_conversation_id_fkey';
            columns: ['conversation_id'];
            isOneToOne: false;
            referencedRelation: 'conversations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_reply_to_fkey';
            columns: ['reply_to'];
            isOneToOne: false;
            referencedRelation: 'messages';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_settings: {
        Row: {
          disabled: string[];
          lead_days: number;
          quiet_from: string | null;
          quiet_to: string | null;
          repeat_days: number;
          sound: boolean;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          disabled?: string[];
          lead_days?: number;
          quiet_from?: string | null;
          quiet_to?: string | null;
          repeat_days?: number;
          sound?: boolean;
          user_id: string;
        };
        Update: {
          disabled?: string[];
          lead_days?: number;
          quiet_from?: string | null;
          quiet_to?: string | null;
          repeat_days?: number;
          sound?: boolean;
          user_id?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          key: string;
          link: string;
          pushed_at: string | null;
          read_at: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string;
          created_at?: string;
          id?: string;
          key?: string;
          link?: string;
          pushed_at?: string | null;
          read_at?: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          key?: string;
          link?: string;
          pushed_at?: string | null;
          read_at?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      product_prints: {
        Row: {
          created_at: string;
          created_by: string | null;
          household_id: string;
          id: string;
          name: string;
          print: number[];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          household_id?: string;
          id?: string;
          name: string;
          print: number[];
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          household_id?: string;
          id?: string;
          name?: string;
          print?: number[];
        };
        Relationships: [
          {
            foreignKeyName: 'product_prints_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      profile_details: {
        Row: {
          bio: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          bio?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          bio?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profile_sharing: {
        Row: {
          allowed_user_ids: string[];
          section: string;
          updated_at: string;
          user_id: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[];
          section: string;
          updated_at?: string;
          user_id: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          allowed_user_ids?: string[];
          section?: string;
          updated_at?: string;
          user_id?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          accent: string;
          avatar_path: string | null;
          created_at: string;
          first_name: string;
          id: string;
          last_name: string;
          nickname: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accent?: string;
          avatar_path?: string | null;
          created_at?: string;
          first_name?: string;
          id: string;
          last_name?: string;
          nickname?: string;
          updated_at?: string;
        };
        Update: {
          accent?: string;
          avatar_path?: string | null;
          created_at?: string;
          first_name?: string;
          id?: string;
          last_name?: string;
          nickname?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      purchase_items: {
        Row: {
          added_by: string | null;
          bought: boolean;
          created_at: string;
          for_user_id: string | null;
          id: string;
          name: string;
          name_key: string | null;
          price: number | null;
          purchase_id: string;
          quantity: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          bought?: boolean;
          created_at?: string;
          for_user_id?: string | null;
          id?: string;
          name: string;
          name_key?: never;
          price?: number | null;
          purchase_id: string;
          quantity?: string;
        };
        Update: {
          added_by?: string | null;
          bought?: boolean;
          created_at?: string;
          for_user_id?: string | null;
          id?: string;
          name?: string;
          name_key?: never;
          price?: number | null;
          purchase_id?: string;
          quantity?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'purchase_items_purchase_id_fkey';
            columns: ['purchase_id'];
            isOneToOne: false;
            referencedRelation: 'purchases';
            referencedColumns: ['id'];
          },
        ];
      };
      purchases: {
        Row: {
          allowed_user_ids: string[];
          bought_by: string | null;
          bought_on: string | null;
          created_at: string;
          household_id: string | null;
          id: string;
          note: string;
          owner_id: string | null;
          shop: string;
          status: string;
          title: string;
          total: number | null;
          transaction_id: string | null;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[];
          bought_by?: string | null;
          bought_on?: string | null;
          created_at?: string;
          household_id?: string | null;
          id?: string;
          note?: string;
          owner_id?: string | null;
          shop?: string;
          status?: string;
          title?: string;
          total?: number | null;
          transaction_id?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          allowed_user_ids?: string[];
          bought_by?: string | null;
          bought_on?: string | null;
          created_at?: string;
          household_id?: string | null;
          id?: string;
          note?: string;
          owner_id?: string | null;
          shop?: string;
          status?: string;
          title?: string;
          total?: number | null;
          transaction_id?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'purchases_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchases_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'debt_status';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'purchases_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          device: string;
          endpoint: string;
          id: string;
          p256dh: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          device?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          user_id?: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          device?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      recurring_payments: {
        Row: {
          account_id: string | null;
          active_from: string;
          allowed_user_ids: string[];
          amount: number;
          category_id: string | null;
          created_at: string;
          currency: string;
          end_on: string | null;
          every: number;
          household_id: string | null;
          id: string;
          note: string;
          owner_id: string | null;
          proposal: Json | null;
          round: number;
          shares: NonNullable<Json>;
          start_on: string;
          status: string;
          title: string;
          type: Database['public']['Enums']['transaction_type'];
          unit: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          active_from?: string;
          allowed_user_ids?: string[];
          amount: number;
          category_id?: string | null;
          created_at?: string;
          currency?: string;
          end_on?: string | null;
          every?: number;
          household_id?: string | null;
          id?: string;
          note?: string;
          owner_id?: string | null;
          proposal?: Json | null;
          round?: number;
          shares?: NonNullable<Json>;
          start_on: string;
          status?: string;
          title: string;
          type?: Database['public']['Enums']['transaction_type'];
          unit?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          account_id?: string | null;
          active_from?: string;
          allowed_user_ids?: string[];
          amount?: number;
          category_id?: string | null;
          created_at?: string;
          currency?: string;
          end_on?: string | null;
          every?: number;
          household_id?: string | null;
          id?: string;
          note?: string;
          owner_id?: string | null;
          proposal?: Json | null;
          round?: number;
          shares?: NonNullable<Json>;
          start_on?: string;
          status?: string;
          title?: string;
          type?: Database['public']['Enums']['transaction_type'];
          unit?: string;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'recurring_payments_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recurring_payments_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recurring_payments_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      recurring_votes: {
        Row: {
          at: string;
          decision: string;
          note: string;
          payment_id: string;
          round: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          decision: string;
          note?: string;
          payment_id: string;
          round: number;
          user_id: string;
        };
        Update: {
          at?: string;
          decision?: string;
          note?: string;
          payment_id?: string;
          round?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recurring_votes_payment_id_fkey';
            columns: ['payment_id'];
            isOneToOne: false;
            referencedRelation: 'recurring_payments';
            referencedColumns: ['id'];
          },
        ];
      };
      repairs: {
        Row: {
          allowed_user_ids: string[];
          cost: number | null;
          created_at: string;
          done_on: string | null;
          household_id: string | null;
          id: string;
          item_id: string | null;
          material: string;
          note: string;
          owner_id: string | null;
          place: string;
          planned_on: string | null;
          responsible_id: string | null;
          status: string;
          title: string;
          transaction_id: string | null;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[];
          cost?: number | null;
          created_at?: string;
          done_on?: string | null;
          household_id?: string | null;
          id?: string;
          item_id?: string | null;
          material?: string;
          note?: string;
          owner_id?: string | null;
          place?: string;
          planned_on?: string | null;
          responsible_id?: string | null;
          status?: string;
          title: string;
          transaction_id?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          allowed_user_ids?: string[];
          cost?: number | null;
          created_at?: string;
          done_on?: string | null;
          household_id?: string | null;
          id?: string;
          item_id?: string | null;
          material?: string;
          note?: string;
          owner_id?: string | null;
          place?: string;
          planned_on?: string | null;
          responsible_id?: string | null;
          status?: string;
          title?: string;
          transaction_id?: string | null;
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'repairs_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'repairs_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'repairs_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'debt_status';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'repairs_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
        ];
      };
      transaction_shares: {
        Row: {
          amount: number;
          transaction_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          transaction_id: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          transaction_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'transaction_shares_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'debt_status';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transaction_shares_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
        ];
      };
      transactions: {
        Row: {
          account_id: string | null;
          allowed_user_ids: string[];
          amount: number;
          auto_cover: boolean;
          bucket: string | null;
          cancel_reason: string | null;
          category_id: string | null;
          counterparty: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          day: string | null;
          direction: number;
          due_on: string | null;
          household_id: string | null;
          id: string;
          note: string;
          occurred_on: string | null;
          owner_id: string | null;
          paid_by: string | null;
          parent_id: string | null;
          period: string | null;
          recurring_id: string | null;
          status: Database['public']['Enums']['transaction_status'];
          title: string;
          to_account_id: string | null;
          type: Database['public']['Enums']['transaction_type'];
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          allowed_user_ids?: string[];
          amount: number;
          auto_cover?: boolean;
          bucket?: never;
          cancel_reason?: string | null;
          category_id?: string | null;
          counterparty?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          day?: never;
          direction?: number;
          due_on?: string | null;
          household_id?: string | null;
          id?: string;
          note?: string;
          occurred_on?: string | null;
          owner_id?: string | null;
          paid_by?: string | null;
          parent_id?: string | null;
          period?: never;
          recurring_id?: string | null;
          status?: Database['public']['Enums']['transaction_status'];
          title: string;
          to_account_id?: string | null;
          type: Database['public']['Enums']['transaction_type'];
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Update: {
          account_id?: string | null;
          allowed_user_ids?: string[];
          amount?: number;
          auto_cover?: boolean;
          bucket?: never;
          cancel_reason?: string | null;
          category_id?: string | null;
          counterparty?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          day?: never;
          direction?: number;
          due_on?: string | null;
          household_id?: string | null;
          id?: string;
          note?: string;
          occurred_on?: string | null;
          owner_id?: string | null;
          paid_by?: string | null;
          parent_id?: string | null;
          period?: never;
          recurring_id?: string | null;
          status?: Database['public']['Enums']['transaction_status'];
          title?: string;
          to_account_id?: string | null;
          type?: Database['public']['Enums']['transaction_type'];
          updated_at?: string;
          visibility?: Database['public']['Enums']['visibility'];
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_account_id_fkey';
            columns: ['account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'debt_status';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_recurring_id_fkey';
            columns: ['recurring_id'];
            isOneToOne: false;
            referencedRelation: 'recurring_payments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_to_account_id_fkey';
            columns: ['to_account_id'];
            isOneToOne: false;
            referencedRelation: 'accounts';
            referencedColumns: ['id'];
          },
        ];
      };
      user_settings: {
        Row: {
          calendar_hidden: string[];
          language: string;
          shopping_photo: boolean;
          shopping_voice: boolean;
          theme: string;
          timezone: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          calendar_hidden?: string[];
          language?: string;
          shopping_photo?: boolean;
          shopping_voice?: boolean;
          theme?: string;
          timezone?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          calendar_hidden?: string[];
          language?: string;
          shopping_photo?: boolean;
          shopping_voice?: boolean;
          theme?: string;
          timezone?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      debt_status: {
        Row: {
          amount: number;
          counterparty: string;
          currency: string;
          due_on: string | null;
          id: string;
          occurred_on: string | null;
          owner_id: string | null;
          repaid: number;
          status: Database['public']['Enums']['transaction_status'];
          title: string;
          type: Database['public']['Enums']['transaction_type'];
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          amount?: number | null;
          counterparty?: string | null;
          currency?: string | null;
          due_on?: string | null;
          id?: string | null;
          occurred_on?: string | null;
          owner_id?: string | null;
          repaid?: never;
          status?: Database['public']['Enums']['transaction_status'] | null;
          title?: string | null;
          type?: Database['public']['Enums']['transaction_type'] | null;
          visibility?: Database['public']['Enums']['visibility'] | null;
        };
        Update: {
          amount?: number | null;
          counterparty?: string | null;
          currency?: string | null;
          due_on?: string | null;
          id?: string | null;
          occurred_on?: string | null;
          owner_id?: string | null;
          repaid?: never;
          status?: Database['public']['Enums']['transaction_status'] | null;
          title?: string | null;
          type?: Database['public']['Enums']['transaction_type'] | null;
          visibility?: Database['public']['Enums']['visibility'] | null;
        };
        Relationships: [];
      };
      goal_status: {
        Row: {
          allowed_user_ids: string[];
          created_at: string;
          deadline: string | null;
          household_id: string | null;
          id: string;
          note: string;
          owner_id: string | null;
          saved: number;
          status: string;
          target: number;
          title: string;
          updated_at: string;
          visibility: Database['public']['Enums']['visibility'];
        };
        ComputedFields: never;
        Insert: {
          allowed_user_ids?: string[] | null;
          created_at?: string | null;
          deadline?: string | null;
          household_id?: string | null;
          id?: string | null;
          note?: string | null;
          owner_id?: string | null;
          saved?: never;
          status?: string | null;
          target?: number | null;
          title?: string | null;
          updated_at?: string | null;
          visibility?: Database['public']['Enums']['visibility'] | null;
        };
        Update: {
          allowed_user_ids?: string[] | null;
          created_at?: string | null;
          deadline?: string | null;
          household_id?: string | null;
          id?: string | null;
          note?: string | null;
          owner_id?: string | null;
          saved?: never;
          status?: string | null;
          target?: number | null;
          title?: string | null;
          updated_at?: string | null;
          visibility?: Database['public']['Enums']['visibility'] | null;
        };
        Relationships: [
          {
            foreignKeyName: 'goals_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      share_status: {
        Row: {
          amount: number;
          bill_status: Database['public']['Enums']['transaction_status'];
          category_id: string | null;
          currency: string;
          due_on: string | null;
          household_id: string | null;
          paid: number;
          paid_by: string | null;
          period: string | null;
          status: string | null;
          title: string;
          transaction_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'transaction_shares_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'debt_status';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transaction_shares_transaction_id_fkey';
            columns: ['transaction_id'];
            isOneToOne: false;
            referencedRelation: 'transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      accept_invitation: { Args: { p_token: string }; Returns: string };
      account_balances: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_id: string;
          balance: number;
        }[];
      };
      add_contribution: { Args: { p_account?: string; p_amount: number; p_id: string; p_on: string; p_user?: string }; Returns: string };
      balance_series: {
        Args: { p_from: string; p_step: string; p_to: string };
        Returns: {
          balance: number;
          day: string;
        }[];
      };
      calendar_items: {
        Args: { p_from: string; p_to: string };
        Returns: {
          amount: number;
          day: string;
          done: boolean;
          end_day: string;
          end_time: string;
          id: string;
          kind: string;
          owner_id: string;
          repeats: boolean;
          source: string;
          start_time: string;
          title: string;
          visibility: Database['public']['Enums']['visibility'];
        }[];
      };
      cancel_purchase: { Args: { p_id: string; p_reason: string }; Returns: undefined };
      cancel_transaction: { Args: { p_id: string; p_reason?: string }; Returns: undefined };
      change_event: { Args: { p_day: string; p_event?: Json; p_id: string; p_scope: string }; Returns: string };
      chat_overview: { Args: Record<PropertyKey, never>; Returns: Json };
      claim_push: { Args: { p_secret: string }; Returns: Json };
      create_group: { Args: { p_members: string[]; p_title: string }; Returns: string };
      create_household: { Args: { p_name: string }; Returns: string };
      create_invitation: { Args: { p_email: string; p_role?: Database['public']['Enums']['member_role'] }; Returns: string };
      ensure_planned: { Args: Record<PropertyKey, never>; Returns: undefined };
      ensure_reminders: { Args: Record<PropertyKey, never>; Returns: undefined };
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json };
      find_records: {
        Args: { p_query?: string };
        Returns: {
          amount: number;
          day: string;
          id: string;
          link: string;
          title: string;
          type: string;
        }[];
      };
      finish_purchase: {
        Args: {
          p_account?: string;
          p_category?: string;
          p_id: string;
          p_note?: string;
          p_on: string;
          p_paid?: Json;
          p_shares?: Json;
          p_shop?: string;
          p_total: number;
        };
        Returns: string;
      };
      finish_push: { Args: { p_gone: string[]; p_retry: string[]; p_secret: string }; Returns: undefined };
      guru: { Args: { p_scope: string }; Returns: Json };
      guru_compare: { Args: { p_before_from: string; p_before_to: string; p_from: string; p_to: string }; Returns: Json };
      guru_plan: { Args: Record<PropertyKey, never>; Returns: Json };
      leave_group: { Args: { p_id: string }; Returns: undefined };
      member_report: { Args: { p_from: string; p_member: string; p_step: string; p_to: string }; Returns: Json };
      open_list: { Args: { p_shared: boolean }; Returns: string };
      pay_shared_expense: {
        Args: { p_account?: string; p_cover_own_share?: boolean; p_id: string; p_paid_on: string };
        Returns: undefined;
      };
      pin_message: { Args: { p_id: string; p_on: boolean }; Returns: undefined };
      propose_recurring: {
        Args: {
          p_allowed?: string[];
          p_amount: number;
          p_category?: string;
          p_end_on?: string;
          p_every?: number;
          p_id?: string;
          p_note?: string;
          p_shares: Json;
          p_start_on: string;
          p_title: string;
          p_unit?: string;
          p_visibility?: Database['public']['Enums']['visibility'];
        };
        Returns: string;
      };
      push_key: { Args: Record<PropertyKey, never>; Returns: string };
      read_conversation: { Args: { p_id: string }; Returns: undefined };
      refund_shared_expense: {
        Args: { p_account?: string; p_amount: number; p_id: string; p_note?: string; p_on: string };
        Returns: string;
      };
      report: {
        Args: { p_before_from: string; p_before_to: string; p_from: string; p_scope: string; p_step: string; p_to: string };
        Returns: Json;
      };
      report_records: {
        Args: {
          p_category?: string;
          p_from: string;
          p_limit?: number;
          p_member?: string;
          p_offset?: number;
          p_recurring?: string;
          p_refund?: boolean;
          p_regular?: boolean;
          p_scope: string;
          p_side?: string;
          p_status?: Database['public']['Enums']['transaction_status'];
          p_to: string;
        };
        Returns: Json;
      };
      report_series: { Args: { p_from: string; p_scope: string; p_step: string; p_to: string }; Returns: Json };
      revoke_invitation: { Args: { p_id: string }; Returns: undefined };
      save_push: { Args: { p_auth: string; p_device?: string; p_endpoint: string; p_p256dh: string }; Returns: undefined };
      save_shared_expense: {
        Args: {
          p_account?: string;
          p_allowed?: string[];
          p_amount: number;
          p_category?: string;
          p_counterparty?: string;
          p_due_on?: string;
          p_id?: string;
          p_note?: string;
          p_paid_on?: string;
          p_shares: Json;
          p_title: string;
          p_type?: Database['public']['Enums']['transaction_type'];
          p_visibility?: Database['public']['Enums']['visibility'];
        };
        Returns: string;
      };
      send_message: {
        Args: { p_body?: string; p_conversation: string; p_files?: Json; p_link?: string; p_link_title?: string; p_reply?: string };
        Returns: string;
      };
      set_push_keys: { Args: { p_private: string; p_public: string; p_secret: string }; Returns: undefined };
      set_recurring_status: { Args: { p_id: string; p_status: string }; Returns: undefined };
      settlement: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount: number;
          creditor: string;
          debtor: string;
        }[];
      };
      share_summary: {
        Args: { p_month: string };
        Returns: {
          overdue: number;
          paid: number;
          share: number;
          user_id: string;
        }[];
      };
      shopping_suggestions: {
        Args: { p_shared: boolean };
        Returns: {
          due: boolean;
          every_days: number;
          last_on: string;
          name: string;
          price: number;
          times: number;
        }[];
      };
      tile_summary: {
        Args: { p_month: string };
        Returns: {
          paid: number;
          plan: number;
          records: number;
          tile_id: string;
          waiting: number;
        }[];
      };
      unpay_shared_expense: { Args: { p_id: string }; Returns: undefined };
      update_group: { Args: { p_id: string; p_members: string[]; p_title: string }; Returns: undefined };
      visible_sections: { Args: { p_member: string }; Returns: string[] };
      vote_recurring: { Args: { p_decision: string; p_id: string; p_note?: string }; Returns: undefined };
    };
    Enums: {
      member_role: 'admin' | 'member';
      transaction_status: 'planned' | 'done' | 'cancelled';
      transaction_type:
        | 'income'
        | 'expense'
        | 'payment'
        | 'contribution'
        | 'refund'
        | 'loan'
        | 'installment'
        | 'receivable'
        | 'liability'
        | 'transfer'
        | 'purchase'
        | 'sale'
        | 'other';
      visibility: 'private' | 'selected' | 'shared';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      member_role: ['admin', 'member'],
      transaction_status: ['planned', 'done', 'cancelled'],
      transaction_type: [
        'income',
        'expense',
        'payment',
        'contribution',
        'refund',
        'loan',
        'installment',
        'receivable',
        'liability',
        'transfer',
        'purchase',
        'sale',
        'other',
      ],
      visibility: ['private', 'selected', 'shared'],
    },
  },
} as const;
