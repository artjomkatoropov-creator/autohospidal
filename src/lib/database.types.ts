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
      appointments: {
        Row: {
          assigned_to: string | null
          car_text: string | null
          company_id: string
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          ends_at: string
          id: string
          notes: string | null
          service_id: string | null
          source: string
          starts_at: string
          status: string
          title: string | null
          updated_at: string
          vehicle_id: string | null
          work_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          car_text?: string | null
          company_id: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          ends_at: string
          id?: string
          notes?: string | null
          service_id?: string | null
          source?: string
          starts_at: string
          status?: string
          title?: string | null
          updated_at?: string
          vehicle_id?: string | null
          work_order_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          car_text?: string | null
          company_id?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          ends_at?: string
          id?: string
          notes?: string | null
          service_id?: string | null
          source?: string
          starts_at?: string
          status?: string
          title?: string | null
          updated_at?: string
          vehicle_id?: string | null
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_assigned_to_company_id_fkey"
            columns: ["assigned_to", "company_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "appointments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "appointments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_vehicle_id_company_id_fkey"
            columns: ["vehicle_id", "company_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "appointments_work_order_id_company_id_fkey"
            columns: ["work_order_id", "company_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      booking_settings: {
        Row: {
          accounts_enabled: boolean
          capacity: number
          company_id: string
          created_at: string
          days_ahead: number
          enabled: boolean
          require_account: boolean
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accounts_enabled?: boolean
          capacity?: number
          company_id: string
          created_at?: string
          days_ahead?: number
          enabled?: boolean
          require_account?: boolean
          slug: string
          updated_at?: string
        }
        Update: {
          accounts_enabled?: boolean
          capacity?: number
          company_id?: string
          created_at?: string
          days_ahead?: number
          enabled?: boolean
          require_account?: boolean
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          reg_code: string | null
          updated_at: string
          vat_number: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          reg_code?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          reg_code?: string | null
          updated_at?: string
          vat_number?: string | null
        }
        Relationships: []
      }
      customer_accounts: {
        Row: {
          company_id: string
          created_at: string
          customer_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          customer_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          customer_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_accounts_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      customer_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          email: string
          expires_at: string
          id: string
          revoked_at: string | null
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          email: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          email?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_invitations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_invitations_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      customers: {
        Row: {
          company_id: string
          consent_at: string | null
          created_at: string
          email: string | null
          id: string
          kind: string
          language: string
          marketing_consent: boolean
          name: string
          notes: string | null
          phone: string | null
          reg_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          consent_at?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: string
          language?: string
          marketing_consent?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          reg_code?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          consent_at?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: string
          language?: string
          marketing_consent?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          reg_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      fleet_cars: {
        Row: {
          company_id: string
          created_at: string
          daily_price_cents: number
          deposit_cents: number
          description: string | null
          id: string
          is_active: boolean
          make: string
          model: string | null
          plate: string | null
          replacement_price_cents: number
          sort_order: number
          updated_at: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          daily_price_cents?: number
          deposit_cents?: number
          description?: string | null
          id?: string
          is_active?: boolean
          make: string
          model?: string | null
          plate?: string | null
          replacement_price_cents?: number
          sort_order?: number
          updated_at?: string
          year?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string
          daily_price_cents?: number
          deposit_cents?: number
          description?: string | null
          id?: string
          is_active?: boolean
          make?: string
          model?: string | null
          plate?: string | null
          replacement_price_cents?: number
          sort_order?: number
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fleet_cars_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          channel: string
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          error: string | null
          id: string
          language: string
          recipient: string
          sent_at: string | null
          status: string
          subject: string | null
          template: string
          updated_at: string
          work_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          channel: string
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          error?: string | null
          id?: string
          language?: string
          recipient: string
          sent_at?: string | null
          status: string
          subject?: string | null
          template?: string
          updated_at?: string
          work_order_id?: string | null
        }
        Update: {
          body?: string
          channel?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          error?: string | null
          id?: string
          language?: string
          recipient?: string
          sent_at?: string | null
          status?: string
          subject?: string | null
          template?: string
          updated_at?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "notifications_work_order_id_company_id_fkey"
            columns: ["work_order_id", "company_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          company_id: string
          created_at: string
          deactivated_at: string | null
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          deactivated_at?: string | null
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          role: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          deactivated_at?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      rentals: {
        Row: {
          car_id: string
          company_id: string
          conditions_confirmed: boolean
          created_at: string
          created_by: string | null
          customer_id: string | null
          daily_price_cents: number
          days: number
          deposit_cents: number
          deposit_status: string
          ends_at: string
          handed_over_at: string | null
          id: string
          kind: string
          mileage_in: number | null
          mileage_out: number | null
          notes: string | null
          returned_at: string | null
          starts_at: string
          status: string
          total_cents: number
          updated_at: string
          work_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          car_id: string
          company_id: string
          conditions_confirmed?: boolean
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          daily_price_cents: number
          days?: number
          deposit_cents?: number
          deposit_status?: string
          ends_at: string
          handed_over_at?: string | null
          id?: string
          kind?: string
          mileage_in?: number | null
          mileage_out?: number | null
          notes?: string | null
          returned_at?: string | null
          starts_at: string
          status?: string
          total_cents?: number
          updated_at?: string
          work_order_id?: string | null
        }
        Update: {
          car_id?: string
          company_id?: string
          conditions_confirmed?: boolean
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          daily_price_cents?: number
          days?: number
          deposit_cents?: number
          deposit_status?: string
          ends_at?: string
          handed_over_at?: string | null
          id?: string
          kind?: string
          mileage_in?: number | null
          mileage_out?: number | null
          notes?: string | null
          returned_at?: string | null
          starts_at?: string
          status?: string
          total_cents?: number
          updated_at?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rentals_car_id_company_id_fkey"
            columns: ["car_id", "company_id"]
            isOneToOne: false
            referencedRelation: "fleet_cars"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "rentals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "rentals_work_order_id_company_id_fkey"
            columns: ["work_order_id", "company_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      reviews: {
        Row: {
          approved_at: string | null
          comment: string | null
          company_id: string
          created_at: string
          customer_id: string
          id: string
          is_public: boolean
          mechanic_id: string | null
          mechanic_rating: number | null
          updated_at: string
          work_order_id: string
          workshop_rating: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          comment?: string | null
          company_id: string
          created_at?: string
          customer_id: string
          id?: string
          is_public?: boolean
          mechanic_id?: string | null
          mechanic_rating?: number | null
          updated_at?: string
          work_order_id: string
          workshop_rating: number
        }
        Update: {
          approved_at?: string | null
          comment?: string | null
          company_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          is_public?: boolean
          mechanic_id?: string | null
          mechanic_rating?: number | null
          updated_at?: string
          work_order_id?: string
          workshop_rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "reviews_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "reviews_mechanic_id_fkey"
            columns: ["mechanic_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: true
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      roadside_jobs: {
        Row: {
          assigned_to: string | null
          car_text: string | null
          company_id: string
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          distance_km: number | null
          done_at: string | null
          dropoff_address: string | null
          id: string
          kind: string
          min_charge_cents: number | null
          notes: string | null
          pickup_address: string | null
          price_cents: number
          scheduled_at: string | null
          status: string
          unit_price_cents: number
          updated_at: string
          vehicle_id: string | null
          work_order_id: string | null
          zone: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          car_text?: string | null
          company_id: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          distance_km?: number | null
          done_at?: string | null
          dropoff_address?: string | null
          id?: string
          kind: string
          min_charge_cents?: number | null
          notes?: string | null
          pickup_address?: string | null
          price_cents?: number
          scheduled_at?: string | null
          status?: string
          unit_price_cents: number
          updated_at?: string
          vehicle_id?: string | null
          work_order_id?: string | null
          zone?: string
        }
        Update: {
          assigned_to?: string | null
          car_text?: string | null
          company_id?: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          distance_km?: number | null
          done_at?: string | null
          dropoff_address?: string | null
          id?: string
          kind?: string
          min_charge_cents?: number | null
          notes?: string | null
          pickup_address?: string | null
          price_cents?: number
          scheduled_at?: string | null
          status?: string
          unit_price_cents?: number
          updated_at?: string
          vehicle_id?: string | null
          work_order_id?: string | null
          zone?: string
        }
        Relationships: [
          {
            foreignKeyName: "roadside_jobs_assigned_to_company_id_fkey"
            columns: ["assigned_to", "company_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "roadside_jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roadside_jobs_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "roadside_jobs_vehicle_id_company_id_fkey"
            columns: ["vehicle_id", "company_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "roadside_jobs_work_order_id_company_id_fkey"
            columns: ["work_order_id", "company_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      service_catalog: {
        Row: {
          bookable: boolean
          category: string
          company_id: string
          created_at: string
          description: string | null
          description_ru: string | null
          duration_min: number | null
          id: string
          is_active: boolean
          min_charge_cents: number | null
          name: string
          name_ru: string | null
          price_cents: number
          price_is_from: boolean
          sort_order: number
          unit: string
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          bookable?: boolean
          category?: string
          company_id: string
          created_at?: string
          description?: string | null
          description_ru?: string | null
          duration_min?: number | null
          id?: string
          is_active?: boolean
          min_charge_cents?: number | null
          name: string
          name_ru?: string | null
          price_cents: number
          price_is_from?: boolean
          sort_order?: number
          unit?: string
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          bookable?: boolean
          category?: string
          company_id?: string
          created_at?: string
          description?: string | null
          description_ru?: string | null
          duration_min?: number | null
          id?: string
          is_active?: boolean
          min_charge_cents?: number | null
          name?: string
          name_ru?: string | null
          price_cents?: number
          price_is_from?: boolean
          sort_order?: number
          unit?: string
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_catalog_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          company_id: string
          created_at: string
          created_by: string | null
          email: string
          expires_at: string
          full_name: string
          id: string
          revoked_at: string | null
          role: string
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          email: string
          expires_at?: string
          full_name: string
          id?: string
          revoked_at?: string | null
          role: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          email?: string
          expires_at?: string
          full_name?: string
          id?: string
          revoked_at?: string | null
          role?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_invitations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_pay_rates: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          hourly_rate_cents: number
          id: string
          updated_at: string
          user_id: string
          valid_from: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          hourly_rate_cents: number
          id?: string
          updated_at?: string
          user_id: string
          valid_from: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          hourly_rate_cents?: number
          id?: string
          updated_at?: string
          user_id?: string
          valid_from?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_pay_rates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_pay_rates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_pay_rates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tire_sets: {
        Row: {
          brand: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          location: string | null
          notes: string | null
          quantity: number
          reminded_at: string | null
          returned_at: string | null
          season: string
          size: string | null
          status: string
          stored_at: string | null
          tread_mm: number | null
          updated_at: string
          vehicle_id: string | null
          with_rims: boolean
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          location?: string | null
          notes?: string | null
          quantity?: number
          reminded_at?: string | null
          returned_at?: string | null
          season: string
          size?: string | null
          status?: string
          stored_at?: string | null
          tread_mm?: number | null
          updated_at?: string
          vehicle_id?: string | null
          with_rims?: boolean
        }
        Update: {
          brand?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          location?: string | null
          notes?: string | null
          quantity?: number
          reminded_at?: string | null
          returned_at?: string | null
          season?: string
          size?: string | null
          status?: string
          stored_at?: string | null
          tread_mm?: number | null
          updated_at?: string
          vehicle_id?: string | null
          with_rims?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tire_sets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tire_sets_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "tire_sets_vehicle_id_company_id_fkey"
            columns: ["vehicle_id", "company_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      vehicles: {
        Row: {
          company_id: string
          created_at: string
          customer_id: string
          id: string
          make: string | null
          mileage_km: number | null
          model: string | null
          notes: string | null
          plate: string
          updated_at: string
          vin: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          customer_id: string
          id?: string
          make?: string | null
          mileage_km?: number | null
          model?: string | null
          notes?: string | null
          plate: string
          updated_at?: string
          vin?: string | null
          year?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          make?: string | null
          mileage_km?: number | null
          model?: string | null
          notes?: string | null
          plate?: string
          updated_at?: string
          vin?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      work_order_items: {
        Row: {
          catalog_item_id: string | null
          company_id: string
          created_at: string
          id: string
          name: string
          quantity: number
          sort_order: number
          type: string
          unit: string
          unit_price_cents: number
          updated_at: string
          vat_rate: number
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          catalog_item_id?: string | null
          company_id: string
          created_at?: string
          id?: string
          name: string
          quantity: number
          sort_order?: number
          type: string
          unit?: string
          unit_price_cents: number
          updated_at?: string
          vat_rate?: number
          work_order_id: string
        }
        Update: {
          catalog_item_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          quantity?: number
          sort_order?: number
          type?: string
          unit?: string
          unit_price_cents?: number
          updated_at?: string
          vat_rate?: number
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_items_work_order_id_company_id_fkey"
            columns: ["work_order_id", "company_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      work_orders: {
        Row: {
          assigned_to: string | null
          company_id: string
          complaint: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          delivered_at: string | null
          due_date: string | null
          id: string
          mileage_km: number | null
          notes: string | null
          number: number
          number_year: number
          paid_at: string | null
          payment_method: string | null
          payment_note: string | null
          reminded_at: string | null
          return_old_parts: boolean
          status: string
          status_changed_at: string
          total_gross_cents: number
          total_net_cents: number
          total_vat_cents: number
          updated_at: string
          vehicle_id: string | null
          vehicle_label: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          company_id: string
          complaint?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          delivered_at?: string | null
          due_date?: string | null
          id?: string
          mileage_km?: number | null
          notes?: string | null
          number?: number
          number_year?: number
          paid_at?: string | null
          payment_method?: string | null
          payment_note?: string | null
          reminded_at?: string | null
          return_old_parts?: boolean
          status?: string
          status_changed_at?: string
          total_gross_cents?: number
          total_net_cents?: number
          total_vat_cents?: number
          updated_at?: string
          vehicle_id?: string | null
          vehicle_label?: string | null
        }
        Update: {
          assigned_to?: string | null
          company_id?: string
          complaint?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          delivered_at?: string | null
          due_date?: string | null
          id?: string
          mileage_km?: number | null
          notes?: string | null
          number?: number
          number_year?: number
          paid_at?: string | null
          payment_method?: string | null
          payment_note?: string | null
          reminded_at?: string | null
          return_old_parts?: boolean
          status?: string
          status_changed_at?: string
          total_gross_cents?: number
          total_net_cents?: number
          total_vat_cents?: number
          updated_at?: string
          vehicle_id?: string | null
          vehicle_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_assigned_to_company_id_fkey"
            columns: ["assigned_to", "company_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "work_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_customer_id_company_id_fkey"
            columns: ["customer_id", "company_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "company_id"]
          },
          {
            foreignKeyName: "work_orders_vehicle_id_company_id_fkey"
            columns: ["vehicle_id", "company_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      work_shifts: {
        Row: {
          company_id: string
          created_at: string
          edited_at: string | null
          edited_by: string | null
          ended_at: string | null
          id: string
          note: string | null
          started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          edited_at?: string | null
          edited_by?: string | null
          ended_at?: string | null
          id?: string
          note?: string | null
          started_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          edited_at?: string | null
          edited_by?: string | null
          ended_at?: string | null
          id?: string
          note?: string | null
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_shifts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_shifts_edited_by_fkey"
            columns: ["edited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_shifts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_customer_invitation: { Args: { p_token: string }; Returns: string }
      accept_staff_invitation: { Args: { p_token: string }; Returns: string }
      book_as_customer: {
        Args: {
          p_car?: string
          p_date: string
          p_note?: string
          p_service_id: string
          p_slug: string
          p_time: string
          p_vehicle_id?: string
        }
        Returns: Json
      }
      can_edit_work_order: { Args: { p_order_id: string }; Returns: boolean }
      can_view_work_order: { Args: { p_order_id: string }; Returns: boolean }
      cancel_my_appointment: { Args: { p_id: string }; Returns: undefined }
      company_customer_stats: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      company_payroll: { Args: { p_from: string; p_to: string }; Returns: Json }
      company_signup_open: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      company_staff: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          last_sign_in_at: string
          phone: string
          role: string
        }[]
      }
      company_stats: { Args: { p_from: string; p_to: string }; Returns: Json }
      create_company: {
        Args: {
          p_address?: string
          p_email?: string
          p_full_name: string
          p_name: string
          p_phone?: string
          p_reg_code?: string
          p_vat_number?: string
        }
        Returns: string
      }
      current_company_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_customer_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_user_role: { Args: Record<PropertyKey, never>; Returns: string }
      customer_invitation_info: { Args: { p_token: string }; Returns: Json }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_my_vehicle: { Args: { p_id: string }; Returns: undefined }
      delete_shift: { Args: { p_id: string }; Returns: undefined }
      hash_token: { Args: { p_token: string }; Returns: string }
      invite_customer: {
        Args: { p_customer_id: string; p_email: string }
        Returns: string
      }
      invite_staff: {
        Args: { p_email: string; p_full_name: string; p_role: string }
        Returns: string
      }
      is_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_appointments: { Args: Record<PropertyKey, never>; Returns: Json }
      my_customer_account: { Args: Record<PropertyKey, never>; Returns: Json }
      my_customer_or_fail: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          consent_at: string | null
          created_at: string
          email: string | null
          id: string
          kind: string
          language: string
          marketing_consent: boolean
          name: string
          notes: string | null
          phone: string | null
          reg_code: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "customers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      my_order: { Args: { p_id: string }; Returns: Json }
      my_order_review: { Args: { p_order: string }; Returns: Json }
      my_orders: { Args: Record<PropertyKey, never>; Returns: Json }
      my_tire_sets: { Args: Record<PropertyKey, never>; Returns: Json }
      my_unreviewed_orders: { Args: Record<PropertyKey, never>; Returns: Json }
      my_vehicles: { Args: Record<PropertyKey, never>; Returns: Json }
      public_book: {
        Args: {
          p_car: string
          p_consent: boolean
          p_date: string
          p_email: string
          p_name: string
          p_note: string
          p_phone: string
          p_service_id: string
          p_slug: string
          p_time: string
        }
        Returns: Json
      }
      public_booking_info: { Args: { p_slug: string }; Returns: Json }
      public_booking_slots: {
        Args: { p_date: string; p_service_id: string; p_slug: string }
        Returns: string[]
      }
      public_portal_info: { Args: { p_slug: string }; Returns: Json }
      public_site_info: { Args: { p_slug: string }; Returns: Json }
      rate_on: { Args: { p_day: string; p_user: string }; Returns: number }
      register_customer: {
        Args: {
          p_language: string
          p_marketing: boolean
          p_name: string
          p_phone: string
          p_slug: string
        }
        Returns: string
      }
      review_ratings: { Args: Record<PropertyKey, never>; Returns: Json }
      roadside_to_work_order: { Args: { p_job_id: string }; Returns: string }
      save_my_vehicle: {
        Args: {
          p_id?: string
          p_make?: string
          p_mileage?: number
          p_model?: string
          p_plate: string
          p_year?: number
        }
        Returns: string
      }
      save_shift: {
        Args: {
          p_ended_at: string
          p_id?: string
          p_note?: string
          p_started_at: string
          p_user: string
        }
        Returns: {
          company_id: string
          created_at: string
          edited_at: string | null
          edited_by: string | null
          ended_at: string | null
          id: string
          note: string | null
          started_at: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "work_shifts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_appointment_attendance: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      set_hourly_rate: {
        Args: { p_rate_cents: number; p_user: string; p_valid_from?: string }
        Returns: {
          company_id: string
          created_at: string
          created_by: string | null
          hourly_rate_cents: number
          id: string
          updated_at: string
          user_id: string
          valid_from: string
        }
        SetofOptions: {
          from: "*"
          to: "staff_pay_rates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_review_public: {
        Args: { p_id: string; p_public: boolean }
        Returns: undefined
      }
      staff_earnings: {
        Args: { p_from: string; p_to: string; p_user: string }
        Returns: Json
      }
      staff_invitation_info: { Args: { p_token: string }; Returns: Json }
      staff_results: {
        Args: { p_from: string; p_to: string; p_user: string }
        Returns: Json
      }
      start_shift: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          created_at: string
          edited_at: string | null
          edited_by: string | null
          ended_at: string | null
          id: string
          note: string | null
          started_at: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "work_shifts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_work_order_from_appointment: {
        Args: { p_appointment_id: string }
        Returns: string
      }
      stop_shift: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          created_at: string
          edited_at: string | null
          edited_by: string | null
          ended_at: string | null
          id: string
          note: string | null
          started_at: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "work_shifts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_review: {
        Args: {
          p_comment: string
          p_mechanic: number
          p_order: string
          p_workshop: number
        }
        Returns: string
      }
      take_work_order: { Args: { p_id: string }; Returns: undefined }
      update_my_profile: {
        Args: {
          p_language: string
          p_marketing: boolean
          p_name: string
          p_phone: string
        }
        Returns: undefined
      }
      update_staff_member: {
        Args: { p_active: boolean; p_role: string; p_user: string }
        Returns: undefined
      }
      work_orders_recalculate: {
        Args: { p_order_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
