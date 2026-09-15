--
-- PostgreSQL database dump
--

\restrict mYmxAO7EcN83MMmIcXkq52C3ccQBA6pzDAPLehQ1FN8ybrgbEV3mebEPQP5vyCS

-- Dumped from database version 18.0
-- Dumped by pg_dump version 18.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.vehicles DROP CONSTRAINT IF EXISTS vehicles_driver_id_fkey;
ALTER TABLE IF EXISTS ONLY public.ticket_responses DROP CONSTRAINT IF EXISTS ticket_responses_ticket_id_fkey;
ALTER TABLE IF EXISTS ONLY public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_assigned_to_id_fkey;
ALTER TABLE IF EXISTS ONLY public.sos_events DROP CONSTRAINT IF EXISTS sos_events_ride_id_fkey;
ALTER TABLE IF EXISTS ONLY public.role_permissions DROP CONSTRAINT IF EXISTS role_permissions_role_id_fkey;
ALTER TABLE IF EXISTS ONLY public.role_permissions DROP CONSTRAINT IF EXISTS role_permissions_permission_id_fkey;
ALTER TABLE IF EXISTS ONLY public.rides DROP CONSTRAINT IF EXISTS rides_driver_id_fkey;
ALTER TABLE IF EXISTS ONLY public.rides DROP CONSTRAINT IF EXISTS rides_customer_phone_fkey;
ALTER TABLE IF EXISTS ONLY public.refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_admin_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_created_by_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notification_recipients DROP CONSTRAINT IF EXISTS notification_recipients_notification_id_fkey;
ALTER TABLE IF EXISTS ONLY public.emergency_contacts DROP CONSTRAINT IF EXISTS emergency_contacts_customer_phone_fkey;
ALTER TABLE IF EXISTS ONLY public.driver_wallets DROP CONSTRAINT IF EXISTS driver_wallets_driver_id_fkey;
ALTER TABLE IF EXISTS ONLY public.driver_locations DROP CONSTRAINT IF EXISTS driver_locations_driver_id_fkey;
ALTER TABLE IF EXISTS ONLY public.driver_documents DROP CONSTRAINT IF EXISTS driver_documents_driver_id_fkey;
ALTER TABLE IF EXISTS ONLY public.coupon_redemptions DROP CONSTRAINT IF EXISTS coupon_redemptions_coupon_id_fkey;
ALTER TABLE IF EXISTS ONLY public.audit_logs DROP CONSTRAINT IF EXISTS audit_logs_admin_id_fkey;
ALTER TABLE IF EXISTS ONLY public.admins DROP CONSTRAINT IF EXISTS admins_role_id_fkey;
ALTER TABLE IF EXISTS ONLY public.admin_notification_reads DROP CONSTRAINT IF EXISTS admin_notification_reads_notification_id_fkey;
ALTER TABLE IF EXISTS ONLY public.admin_notification_reads DROP CONSTRAINT IF EXISTS admin_notification_reads_admin_id_fkey;
ALTER TABLE IF EXISTS ONLY public.admin_activity_logs DROP CONSTRAINT IF EXISTS admin_activity_logs_admin_id_fkey;
DROP TRIGGER IF EXISTS trg_torkk_payment_ledger ON public.rides;
DROP TRIGGER IF EXISTS trg_torkk_driver_wallet_ledger ON public.driver_wallets;
DROP TRIGGER IF EXISTS trg_torkk_admin_vehicles_notify ON public.vehicles;
DROP TRIGGER IF EXISTS trg_torkk_admin_users_notify ON public.users;
DROP TRIGGER IF EXISTS trg_torkk_admin_sos_events_notify ON public.sos_events;
DROP TRIGGER IF EXISTS trg_torkk_admin_rides_notify ON public.rides;
DROP TRIGGER IF EXISTS trg_torkk_admin_drivers_notify ON public.drivers;
DROP TRIGGER IF EXISTS trg_torkk_admin_driver_wallets_notify ON public.driver_wallets;
DROP TRIGGER IF EXISTS trg_torkk_admin_driver_locations_notify ON public.driver_locations;
DROP TRIGGER IF EXISTS trg_torkk_admin_driver_documents_notify ON public.driver_documents;
DROP TRIGGER IF EXISTS trg_torkk_admin_customer_wallets_notify ON public.customer_wallets;
DROP TRIGGER IF EXISTS trg_sync_payment_ledger ON public.rides;
DROP TRIGGER IF EXISTS trg_sync_driver_wallet_ledger ON public.driver_wallets;
DROP TRIGGER IF EXISTS trg_set_updated_at ON public.rides;
DROP TRIGGER IF EXISTS trg_set_updated_at ON public.payments;
DROP TRIGGER IF EXISTS trg_set_updated_at ON public.drivers;
DROP TRIGGER IF EXISTS trg_set_updated_at ON public.driver_wallets;
DROP TRIGGER IF EXISTS trg_set_updated_at ON public.customer_wallets;
DROP TRIGGER IF EXISTS trg_notify_vehicles ON public.vehicles;
DROP TRIGGER IF EXISTS trg_notify_users ON public.users;
DROP TRIGGER IF EXISTS trg_notify_sos_events ON public.sos_events;
DROP TRIGGER IF EXISTS trg_notify_rides ON public.rides;
DROP TRIGGER IF EXISTS trg_notify_drivers ON public.drivers;
DROP TRIGGER IF EXISTS trg_notify_driver_wallets ON public.driver_wallets;
DROP TRIGGER IF EXISTS trg_notify_driver_locations ON public.driver_locations;
DROP TRIGGER IF EXISTS trg_notify_driver_docs ON public.driver_documents;
DROP TRIGGER IF EXISTS trg_notify_customer_wallets ON public.customer_wallets;
DROP INDEX IF EXISTS public.vehicle_fares_region_vehicle_type_key;
DROP INDEX IF EXISTS public.toll_routes_region_idx;
DROP INDEX IF EXISTS public.toll_routes_region_from_city_to_city_key;
DROP INDEX IF EXISTS public.surge_zones_is_active_idx;
DROP INDEX IF EXISTS public.surge_zones_city_idx;
DROP INDEX IF EXISTS public.support_tickets_ticket_number_key;
DROP INDEX IF EXISTS public.roles_name_key;
DROP INDEX IF EXISTS public.role_permissions_role_id_permission_id_key;
DROP INDEX IF EXISTS public.ride_events_to_status_idx;
DROP INDEX IF EXISTS public.ride_events_ride_id_idx;
DROP INDEX IF EXISTS public.ride_events_created_at_idx;
DROP INDEX IF EXISTS public.region_fare_settings_region_key;
DROP INDEX IF EXISTS public.refresh_tokens_jti_key;
DROP INDEX IF EXISTS public.platform_settings_key_key;
DROP INDEX IF EXISTS public.platform_settings_category_idx;
DROP INDEX IF EXISTS public.permissions_name_key;
DROP INDEX IF EXISTS public.payments_transaction_id_key;
DROP INDEX IF EXISTS public.notification_logs_type_idx;
DROP INDEX IF EXISTS public.notification_logs_status_idx;
DROP INDEX IF EXISTS public.notification_logs_created_at_idx;
DROP INDEX IF EXISTS public.idx_vfares_region;
DROP INDEX IF EXISTS public.idx_vfares_active;
DROP INDEX IF EXISTS public.idx_vehicles_driver_id;
DROP INDEX IF EXISTS public.idx_vehicles_driver;
DROP INDEX IF EXISTS public.idx_users_phone;
DROP INDEX IF EXISTS public.idx_users_is_active;
DROP INDEX IF EXISTS public.idx_users_email;
DROP INDEX IF EXISTS public.idx_users_created_at;
DROP INDEX IF EXISTS public.idx_toll_routes_region;
DROP INDEX IF EXISTS public.idx_toll_routes_active;
DROP INDEX IF EXISTS public.idx_tickets_status;
DROP INDEX IF EXISTS public.idx_tickets_priority;
DROP INDEX IF EXISTS public.idx_tickets_created_at;
DROP INDEX IF EXISTS public.idx_tickets_assigned_to;
DROP INDEX IF EXISTS public.idx_ticket_resp_ticket;
DROP INDEX IF EXISTS public.idx_telemetry_ride;
DROP INDEX IF EXISTS public.idx_telemetry_driver_int;
DROP INDEX IF EXISTS public.idx_telemetry_driver;
DROP INDEX IF EXISTS public.idx_telemetry_created;
DROP INDEX IF EXISTS public.idx_surge_zones_is_active;
DROP INDEX IF EXISTS public.idx_surge_zones_city;
DROP INDEX IF EXISTS public.idx_sos_status;
DROP INDEX IF EXISTS public.idx_sos_ride_id;
DROP INDEX IF EXISTS public.idx_sos_ride;
DROP INDEX IF EXISTS public.idx_sos_customer;
DROP INDEX IF EXISTS public.idx_sos_created_at;
DROP INDEX IF EXISTS public.idx_rides_updated_at;
DROP INDEX IF EXISTS public.idx_rides_status;
DROP INDEX IF EXISTS public.idx_rides_payment_method;
DROP INDEX IF EXISTS public.idx_rides_driver_id;
DROP INDEX IF EXISTS public.idx_rides_driver;
DROP INDEX IF EXISTS public.idx_rides_customer_phone;
DROP INDEX IF EXISTS public.idx_rides_customer;
DROP INDEX IF EXISTS public.idx_rides_created_at;
DROP INDEX IF EXISTS public.idx_rides_created;
DROP INDEX IF EXISTS public.idx_rides_completed_fare;
DROP INDEX IF EXISTS public.idx_rides_active_status;
DROP INDEX IF EXISTS public.idx_ride_locations_ride_id;
DROP INDEX IF EXISTS public.idx_ride_locations_recorded;
DROP INDEX IF EXISTS public.idx_ride_events_to_status;
DROP INDEX IF EXISTS public.idx_ride_events_ride_id;
DROP INDEX IF EXISTS public.idx_ride_events_created_at;
DROP INDEX IF EXISTS public.idx_ride_events_cancel;
DROP INDEX IF EXISTS public.idx_region_fare_region;
DROP INDEX IF EXISTS public.idx_platform_settings_category;
DROP INDEX IF EXISTS public.idx_payments_type;
DROP INDEX IF EXISTS public.idx_payments_status;
DROP INDEX IF EXISTS public.idx_payments_ride_int;
DROP INDEX IF EXISTS public.idx_payments_ride_id;
DROP INDEX IF EXISTS public.idx_payments_driver;
DROP INDEX IF EXISTS public.idx_payments_customer_int;
DROP INDEX IF EXISTS public.idx_payments_customer;
DROP INDEX IF EXISTS public.idx_payments_created_at;
DROP INDEX IF EXISTS public.idx_notif_status;
DROP INDEX IF EXISTS public.idx_notif_rec_recip;
DROP INDEX IF EXISTS public.idx_notif_rec_notif_id;
DROP INDEX IF EXISTS public.idx_notif_log_type;
DROP INDEX IF EXISTS public.idx_notif_log_status;
DROP INDEX IF EXISTS public.idx_notif_log_created;
DROP INDEX IF EXISTS public.idx_notif_created_by;
DROP INDEX IF EXISTS public.idx_notif_created_at;
DROP INDEX IF EXISTS public.idx_fcm_tokens_phone;
DROP INDEX IF EXISTS public.idx_emergency_contacts_phone;
DROP INDEX IF EXISTS public.idx_emergency_contacts_customer;
DROP INDEX IF EXISTS public.idx_dwt_wallet_id;
DROP INDEX IF EXISTS public.idx_dwt_type;
DROP INDEX IF EXISTS public.idx_dwt_driver_int;
DROP INDEX IF EXISTS public.idx_dwt_driver_id;
DROP INDEX IF EXISTS public.idx_dwt_created_at;
DROP INDEX IF EXISTS public.idx_drivers_verified;
DROP INDEX IF EXISTS public.idx_drivers_phone;
DROP INDEX IF EXISTS public.idx_drivers_is_verified;
DROP INDEX IF EXISTS public.idx_drivers_is_online;
DROP INDEX IF EXISTS public.idx_drivers_is_active;
DROP INDEX IF EXISTS public.idx_drivers_created_at;
DROP INDEX IF EXISTS public.idx_drivers_active;
DROP INDEX IF EXISTS public.idx_driver_wallets_driver_id;
DROP INDEX IF EXISTS public.idx_driver_wallets_driver;
DROP INDEX IF EXISTS public.idx_driver_subs_status;
DROP INDEX IF EXISTS public.idx_driver_subs_expiry;
DROP INDEX IF EXISTS public.idx_driver_subs_driver_int;
DROP INDEX IF EXISTS public.idx_driver_subs_driver_id;
DROP INDEX IF EXISTS public.idx_driver_docs_status;
DROP INDEX IF EXISTS public.idx_driver_docs_driver_id;
DROP INDEX IF EXISTS public.idx_driver_docs_driver;
DROP INDEX IF EXISTS public.idx_dr_ratings_driver_int;
DROP INDEX IF EXISTS public.idx_dr_ratings_driver_id;
DROP INDEX IF EXISTS public.idx_dr_ratings_customer_id;
DROP INDEX IF EXISTS public.idx_dr_ratings_created_at;
DROP INDEX IF EXISTS public.idx_device_tokens_user;
DROP INDEX IF EXISTS public.idx_device_tokens_active;
DROP INDEX IF EXISTS public.idx_cwt_phone;
DROP INDEX IF EXISTS public.idx_cwt_created_at;
DROP INDEX IF EXISTS public.idx_customer_wallets_phone;
DROP INDEX IF EXISTS public.idx_cust_wallets_phone;
DROP INDEX IF EXISTS public.idx_coupons_valid_until;
DROP INDEX IF EXISTS public.idx_coupons_valid_from;
DROP INDEX IF EXISTS public.idx_coupons_status;
DROP INDEX IF EXISTS public.idx_coupon_red_cust_id;
DROP INDEX IF EXISTS public.idx_coupon_red_coupon_id;
DROP INDEX IF EXISTS public.idx_audit_logs_resource;
DROP INDEX IF EXISTS public.idx_audit_logs_created;
DROP INDEX IF EXISTS public.idx_audit_logs_admin;
DROP INDEX IF EXISTS public.idx_ar_settings_mandate_status;
DROP INDEX IF EXISTS public.idx_ar_settings_is_enabled;
DROP INDEX IF EXISTS public.idx_ar_settings_driver_int;
DROP INDEX IF EXISTS public.idx_anr_notif_id;
DROP INDEX IF EXISTS public.idx_anr_admin_id;
DROP INDEX IF EXISTS public.idx_admin_notif_type;
DROP INDEX IF EXISTS public.idx_admin_notif_is_read;
DROP INDEX IF EXISTS public.idx_admin_notif_created;
DROP INDEX IF EXISTS public.idx_admin_notif_admin_id;
DROP INDEX IF EXISTS public.idx_aal_resource;
DROP INDEX IF EXISTS public.idx_aal_created_at;
DROP INDEX IF EXISTS public.idx_aal_admin_id;
DROP INDEX IF EXISTS public.idx_aal_action;
DROP INDEX IF EXISTS public.driver_telemetry_ride_id_idx;
DROP INDEX IF EXISTS public.driver_telemetry_driver_id_idx;
DROP INDEX IF EXISTS public.driver_telemetry_created_at_idx;
DROP INDEX IF EXISTS public.driver_subscriptions_status_idx;
DROP INDEX IF EXISTS public.driver_subscriptions_expiry_date_idx;
DROP INDEX IF EXISTS public.driver_subscriptions_driver_id_idx;
DROP INDEX IF EXISTS public.driver_ratings_ride_id_key;
DROP INDEX IF EXISTS public.driver_ratings_driver_id_idx;
DROP INDEX IF EXISTS public.driver_ratings_customer_id_idx;
DROP INDEX IF EXISTS public.device_tokens_user_type_user_id_idx;
DROP INDEX IF EXISTS public.device_tokens_token_key;
DROP INDEX IF EXISTS public.device_tokens_is_active_idx;
DROP INDEX IF EXISTS public.coupons_code_key;
DROP INDEX IF EXISTS public.auto_recharge_settings_mandate_status_idx;
DROP INDEX IF EXISTS public.auto_recharge_settings_is_enabled_idx;
DROP INDEX IF EXISTS public.auto_recharge_settings_driver_id_key;
DROP INDEX IF EXISTS public.audit_logs_resource_idx;
DROP INDEX IF EXISTS public.audit_logs_created_at_idx;
DROP INDEX IF EXISTS public.audit_logs_admin_id_idx;
DROP INDEX IF EXISTS public.audit_logs_action_idx;
DROP INDEX IF EXISTS public.admins_email_key;
DROP INDEX IF EXISTS public.admin_notifications_type_idx;
DROP INDEX IF EXISTS public."admin_notifications_isRead_idx";
DROP INDEX IF EXISTS public.admin_notifications_created_at_idx;
DROP INDEX IF EXISTS public.admin_notifications_admin_id_idx;
DROP INDEX IF EXISTS public.admin_notification_reads_notification_id_idx;
DROP INDEX IF EXISTS public.admin_notification_reads_admin_id_notification_id_key;
DROP INDEX IF EXISTS public.admin_notification_reads_admin_id_idx;
DROP INDEX IF EXISTS public.admin_activity_logs_resource_idx;
DROP INDEX IF EXISTS public.admin_activity_logs_created_at_idx;
DROP INDEX IF EXISTS public.admin_activity_logs_admin_id_idx;
DROP INDEX IF EXISTS public.admin_activity_logs_action_idx;
ALTER TABLE IF EXISTS ONLY public.vehicles DROP CONSTRAINT IF EXISTS vehicles_plate_number_key;
ALTER TABLE IF EXISTS ONLY public.vehicles DROP CONSTRAINT IF EXISTS vehicles_pkey;
ALTER TABLE IF EXISTS ONLY public.vehicle_fares DROP CONSTRAINT IF EXISTS vehicle_fares_pkey;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_pkey;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_phone_key;
ALTER TABLE IF EXISTS ONLY public.toll_routes DROP CONSTRAINT IF EXISTS toll_routes_pkey;
ALTER TABLE IF EXISTS ONLY public.ticket_responses DROP CONSTRAINT IF EXISTS ticket_responses_pkey;
ALTER TABLE IF EXISTS ONLY public.surge_zones DROP CONSTRAINT IF EXISTS surge_zones_pkey;
ALTER TABLE IF EXISTS ONLY public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_pkey;
ALTER TABLE IF EXISTS ONLY public.sos_events DROP CONSTRAINT IF EXISTS sos_events_pkey;
ALTER TABLE IF EXISTS ONLY public.roles DROP CONSTRAINT IF EXISTS roles_pkey;
ALTER TABLE IF EXISTS ONLY public.role_permissions DROP CONSTRAINT IF EXISTS role_permissions_pkey;
ALTER TABLE IF EXISTS ONLY public.rides DROP CONSTRAINT IF EXISTS rides_pkey;
ALTER TABLE IF EXISTS ONLY public.ride_locations DROP CONSTRAINT IF EXISTS ride_locations_pkey;
ALTER TABLE IF EXISTS ONLY public.ride_events DROP CONSTRAINT IF EXISTS ride_events_pkey;
ALTER TABLE IF EXISTS ONLY public.region_fare_settings DROP CONSTRAINT IF EXISTS region_fare_settings_pkey;
ALTER TABLE IF EXISTS ONLY public.refresh_tokens DROP CONSTRAINT IF EXISTS refresh_tokens_pkey;
ALTER TABLE IF EXISTS ONLY public.platform_settings DROP CONSTRAINT IF EXISTS platform_settings_pkey;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS phone_unique;
ALTER TABLE IF EXISTS ONLY public.permissions DROP CONSTRAINT IF EXISTS permissions_pkey;
ALTER TABLE IF EXISTS ONLY public.payments DROP CONSTRAINT IF EXISTS payments_pkey;
ALTER TABLE IF EXISTS ONLY public.otp_storage DROP CONSTRAINT IF EXISTS otp_storage_pkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_pkey;
ALTER TABLE IF EXISTS ONLY public.notification_recipients DROP CONSTRAINT IF EXISTS notification_recipients_pkey;
ALTER TABLE IF EXISTS ONLY public.notification_logs DROP CONSTRAINT IF EXISTS notification_logs_pkey;
ALTER TABLE IF EXISTS ONLY public.fcm_tokens DROP CONSTRAINT IF EXISTS fcm_tokens_pkey;
ALTER TABLE IF EXISTS ONLY public.fcm_tokens DROP CONSTRAINT IF EXISTS fcm_tokens_phone_user_type_key;
ALTER TABLE IF EXISTS ONLY public.emergency_contacts DROP CONSTRAINT IF EXISTS emergency_contacts_pkey;
ALTER TABLE IF EXISTS ONLY public.emergency_contacts DROP CONSTRAINT IF EXISTS emergency_contacts_customer_phone_contact_phone_key;
ALTER TABLE IF EXISTS ONLY public.drivers DROP CONSTRAINT IF EXISTS drivers_rc_number_key;
ALTER TABLE IF EXISTS ONLY public.drivers DROP CONSTRAINT IF EXISTS drivers_pkey;
ALTER TABLE IF EXISTS ONLY public.drivers DROP CONSTRAINT IF EXISTS drivers_phone_key;
ALTER TABLE IF EXISTS ONLY public.drivers DROP CONSTRAINT IF EXISTS drivers_driving_licence_number_key;
ALTER TABLE IF EXISTS ONLY public.drivers DROP CONSTRAINT IF EXISTS drivers_aadhaar_number_key;
ALTER TABLE IF EXISTS ONLY public.driver_wallets DROP CONSTRAINT IF EXISTS driver_wallets_pkey;
ALTER TABLE IF EXISTS ONLY public.driver_wallets DROP CONSTRAINT IF EXISTS driver_wallets_driver_id_key;
ALTER TABLE IF EXISTS ONLY public.driver_wallet_transactions DROP CONSTRAINT IF EXISTS driver_wallet_transactions_pkey;
ALTER TABLE IF EXISTS ONLY public.driver_telemetry DROP CONSTRAINT IF EXISTS driver_telemetry_pkey;
ALTER TABLE IF EXISTS ONLY public.driver_subscriptions DROP CONSTRAINT IF EXISTS driver_subscriptions_pkey;
ALTER TABLE IF EXISTS ONLY public.driver_ratings DROP CONSTRAINT IF EXISTS driver_ratings_pkey;
ALTER TABLE IF EXISTS ONLY public.driver_locations DROP CONSTRAINT IF EXISTS driver_locations_pkey;
ALTER TABLE IF EXISTS ONLY public.driver_documents DROP CONSTRAINT IF EXISTS driver_documents_pkey;
ALTER TABLE IF EXISTS ONLY public.device_tokens DROP CONSTRAINT IF EXISTS device_tokens_pkey;
ALTER TABLE IF EXISTS ONLY public.customer_wallets DROP CONSTRAINT IF EXISTS customer_wallets_pkey;
ALTER TABLE IF EXISTS ONLY public.customer_wallets DROP CONSTRAINT IF EXISTS customer_wallets_customer_phone_key;
ALTER TABLE IF EXISTS ONLY public.customer_wallet_transactions DROP CONSTRAINT IF EXISTS customer_wallet_transactions_pkey;
ALTER TABLE IF EXISTS ONLY public.coupons DROP CONSTRAINT IF EXISTS coupons_pkey;
ALTER TABLE IF EXISTS ONLY public.coupon_redemptions DROP CONSTRAINT IF EXISTS coupon_redemptions_pkey;
ALTER TABLE IF EXISTS ONLY public.auto_recharge_settings DROP CONSTRAINT IF EXISTS auto_recharge_settings_pkey;
ALTER TABLE IF EXISTS ONLY public.audit_logs DROP CONSTRAINT IF EXISTS audit_logs_pkey;
ALTER TABLE IF EXISTS ONLY public.admins DROP CONSTRAINT IF EXISTS admins_pkey;
ALTER TABLE IF EXISTS ONLY public.admin_notifications DROP CONSTRAINT IF EXISTS admin_notifications_pkey;
ALTER TABLE IF EXISTS ONLY public.admin_notification_reads DROP CONSTRAINT IF EXISTS admin_notification_reads_pkey;
ALTER TABLE IF EXISTS ONLY public.admin_activity_logs DROP CONSTRAINT IF EXISTS admin_activity_logs_pkey;
ALTER TABLE IF EXISTS public.vehicles ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.users ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.sos_events ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.rides ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.fcm_tokens ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.emergency_contacts ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.drivers ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.driver_wallets ALTER COLUMN wallet_id DROP DEFAULT;
ALTER TABLE IF EXISTS public.driver_documents ALTER COLUMN doc_id DROP DEFAULT;
ALTER TABLE IF EXISTS public.customer_wallets ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.customer_wallet_transactions ALTER COLUMN id DROP DEFAULT;
DROP SEQUENCE IF EXISTS public.vehicles_id_seq;
DROP TABLE IF EXISTS public.vehicles;
DROP TABLE IF EXISTS public.vehicle_fares;
DROP SEQUENCE IF EXISTS public.users_id_seq;
DROP TABLE IF EXISTS public.users;
DROP TABLE IF EXISTS public.toll_routes;
DROP TABLE IF EXISTS public.ticket_responses;
DROP TABLE IF EXISTS public.surge_zones;
DROP TABLE IF EXISTS public.support_tickets;
DROP SEQUENCE IF EXISTS public.sos_events_id_seq;
DROP TABLE IF EXISTS public.sos_events;
DROP TABLE IF EXISTS public.roles;
DROP TABLE IF EXISTS public.role_permissions;
DROP SEQUENCE IF EXISTS public.rides_id_seq;
DROP TABLE IF EXISTS public.rides;
DROP TABLE IF EXISTS public.ride_locations;
DROP TABLE IF EXISTS public.ride_events;
DROP TABLE IF EXISTS public.region_fare_settings;
DROP TABLE IF EXISTS public.refresh_tokens;
DROP TABLE IF EXISTS public.platform_settings;
DROP TABLE IF EXISTS public.permissions;
DROP TABLE IF EXISTS public.payments;
DROP TABLE IF EXISTS public.otp_storage;
DROP TABLE IF EXISTS public.notifications;
DROP TABLE IF EXISTS public.notification_recipients;
DROP TABLE IF EXISTS public.notification_logs;
DROP SEQUENCE IF EXISTS public.fcm_tokens_id_seq;
DROP TABLE IF EXISTS public.fcm_tokens;
DROP SEQUENCE IF EXISTS public.emergency_contacts_id_seq;
DROP TABLE IF EXISTS public.emergency_contacts;
DROP SEQUENCE IF EXISTS public.drivers_id_seq;
DROP TABLE IF EXISTS public.drivers;
DROP SEQUENCE IF EXISTS public.driver_wallets_wallet_id_seq;
DROP TABLE IF EXISTS public.driver_wallets;
DROP TABLE IF EXISTS public.driver_wallet_transactions;
DROP TABLE IF EXISTS public.driver_telemetry;
DROP TABLE IF EXISTS public.driver_subscriptions;
DROP TABLE IF EXISTS public.driver_ratings;
DROP TABLE IF EXISTS public.driver_locations;
DROP SEQUENCE IF EXISTS public.driver_documents_doc_id_seq;
DROP TABLE IF EXISTS public.driver_documents;
DROP TABLE IF EXISTS public.device_tokens;
DROP SEQUENCE IF EXISTS public.customer_wallets_id_seq;
DROP TABLE IF EXISTS public.customer_wallets;
DROP SEQUENCE IF EXISTS public.customer_wallet_transactions_id_seq;
DROP TABLE IF EXISTS public.customer_wallet_transactions;
DROP TABLE IF EXISTS public.coupons;
DROP TABLE IF EXISTS public.coupon_redemptions;
DROP TABLE IF EXISTS public.auto_recharge_settings;
DROP TABLE IF EXISTS public.audit_logs;
DROP TABLE IF EXISTS public.admins;
DROP TABLE IF EXISTS public.admin_notifications;
DROP TABLE IF EXISTS public.admin_notification_reads;
DROP TABLE IF EXISTS public.admin_activity_logs;
DROP FUNCTION IF EXISTS public.sync_torkk_payment_ledger();
DROP FUNCTION IF EXISTS public.sync_torkk_driver_wallet_ledger();
DROP FUNCTION IF EXISTS public.set_updated_at();
DROP FUNCTION IF EXISTS public.notify_torkk_admin_event();
DROP FUNCTION IF EXISTS public.gen_cuid();
DROP EXTENSION IF EXISTS "uuid-ossp";
DROP EXTENSION IF EXISTS pgcrypto;
--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: gen_cuid(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.gen_cuid() RETURNS text
    LANGUAGE plpgsql
    AS $$
DECLARE
  ts    TEXT;
  rand  TEXT;
BEGIN
  -- Simple collision-resistant ID: 'c' + unix_ms_base36 + random_hex
  ts   := lpad(to_hex(extract(epoch FROM clock_timestamp())::bigint), 10, '0');
  rand := lpad(to_hex(abs(('x' || md5(random()::text))::bit(64)::bigint)), 16, '0');
  RETURN 'c' || ts || rand;
END;
$$;


ALTER FUNCTION public.gen_cuid() OWNER TO postgres;

--
-- Name: notify_torkk_admin_event(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.notify_torkk_admin_event() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  PERFORM pg_notify(
    'torkk_admin_events',
    json_build_object(
      'table', TG_TABLE_NAME,
      'op', TG_OP,
      'row', row_to_json(COALESCE(NEW, OLD))
    )::text
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION public.notify_torkk_admin_event() OWNER TO postgres;

--
-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.set_updated_at() OWNER TO postgres;

--
-- Name: sync_torkk_driver_wallet_ledger(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.sync_torkk_driver_wallet_ledger() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  earning_amount float8;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    earning_amount := COALESCE(NEW.total_earnings, 0) - COALESCE(OLD.total_earnings, 0);
    IF earning_amount > 0 THEN
      INSERT INTO driver_wallet_transactions (
        id, wallet_id, driver_id, type, amount, balance_after, method, status,
        reference, description, created_at
      ) VALUES (
        'app_earning_' || md5(clock_timestamp()::text || random()::text || NEW.driver_id::text),
        NEW.wallet_id::text,
        NEW.driver_id::text,
        'earning', earning_amount, COALESCE(NEW.balance, 0)::float8,
        'app', 'completed', 'wallet_' || NEW.wallet_id::text,
        'Synced from mobile app driver earnings', NOW()
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.sync_torkk_driver_wallet_ledger() OWNER TO postgres;

--
-- Name: sync_torkk_payment_ledger(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.sync_torkk_payment_ledger() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  customer_id_text text;
  transaction_id_text text;
  source_transaction_id_text text;
BEGIN
  IF NEW.status <> 'completed' THEN
    RETURN NEW;
  END IF;

  SELECT id::text INTO customer_id_text FROM users WHERE phone = NEW.customer_phone;
  source_transaction_id_text := COALESCE(NULLIF(NEW.transaction_id, ''), 'not-provided');
  -- App seed/test data can reuse transaction IDs. The admin ledger requires a
  -- unique ID, so use the ride ID as the stable ledger key and retain the app
  -- transaction reference in the description.
  transaction_id_text := 'app_ride_' || NEW.id::text;

  INSERT INTO payments (
    id, transaction_id, ride_id, customer_id, driver_id, type, amount, fee,
    net_amount, method, status, description, created_at, updated_at
  ) VALUES (
    'app_payment_' || NEW.id::text,
    transaction_id_text,
    NEW.id::text,
    customer_id_text,
    CASE WHEN NEW.driver_id IS NULL THEN NULL ELSE NEW.driver_id::text END,
    'ride_payment',
    COALESCE(NEW.estimated_fare, 0)::float8,
    0,
    COALESCE(NEW.estimated_fare, 0)::float8,
    COALESCE(NULLIF(NEW.upi_id, ''), 'app'),
    'completed',
    'Synced from mobile app ride; transaction ' || source_transaction_id_text,
    NOW(), NOW()
  ) ON CONFLICT (transaction_id) DO UPDATE SET
    ride_id = EXCLUDED.ride_id,
    customer_id = EXCLUDED.customer_id,
    driver_id = EXCLUDED.driver_id,
    amount = EXCLUDED.amount,
    net_amount = EXCLUDED.net_amount,
    method = EXCLUDED.method,
    status = EXCLUDED.status,
    updated_at = NOW();

  RETURN NEW;
END;
$$;


ALTER FUNCTION public.sync_torkk_payment_ledger() OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin_activity_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.admin_activity_logs (
    id text NOT NULL,
    admin_id text NOT NULL,
    action text NOT NULL,
    resource text NOT NULL,
    resource_id text,
    details text,
    ip_address text,
    user_agent text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.admin_activity_logs OWNER TO postgres;

--
-- Name: admin_notification_reads; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.admin_notification_reads (
    id text NOT NULL,
    admin_id text NOT NULL,
    notification_id text NOT NULL,
    read_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.admin_notification_reads OWNER TO postgres;

--
-- Name: admin_notifications; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.admin_notifications (
    id text NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    type text NOT NULL,
    icon text,
    priority text DEFAULT 'normal'::text NOT NULL,
    "isRead" boolean DEFAULT false NOT NULL,
    "targetUrl" text,
    admin_id text,
    "rideId" text,
    metadata jsonb,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.admin_notifications OWNER TO postgres;

--
-- Name: TABLE admin_notifications; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.admin_notifications IS 'Stores system alerts for all admins (sosAlerts, ride cancellations, driver suspensions). admin_id NULL = broadcast; non-null = targeted to specific admin.';


--
-- Name: admins; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.admins (
    id text NOT NULL,
    email text NOT NULL,
    password_hash text NOT NULL,
    name text NOT NULL,
    role_id text NOT NULL,
    phone text,
    avatar_url text,
    last_login_at timestamp(3) without time zone,
    last_login_ip text,
    is_active boolean DEFAULT true NOT NULL,
    theme text DEFAULT 'light'::text NOT NULL,
    email_notifications boolean DEFAULT true NOT NULL,
    push_notifications boolean DEFAULT true NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.admins OWNER TO postgres;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.audit_logs (
    id text NOT NULL,
    admin_id text,
    action text NOT NULL,
    resource text NOT NULL,
    resource_id text,
    old_values jsonb,
    new_values jsonb,
    ip_address text,
    user_agent text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.audit_logs OWNER TO postgres;

--
-- Name: auto_recharge_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.auto_recharge_settings (
    id text NOT NULL,
    driver_id text NOT NULL,
    is_enabled boolean DEFAULT false NOT NULL,
    threshold double precision DEFAULT 100 NOT NULL,
    recharge_amount double precision DEFAULT 500 NOT NULL,
    razorpay_customer_id text,
    razorpay_payment_method_id text,
    mandate_id text,
    mandate_status text DEFAULT 'inactive'::text,
    last_recharged_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.auto_recharge_settings OWNER TO postgres;

--
-- Name: coupon_redemptions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.coupon_redemptions (
    id text NOT NULL,
    coupon_id text NOT NULL,
    customer_id text,
    ride_id text,
    discount_amount double precision NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.coupon_redemptions OWNER TO postgres;

--
-- Name: coupons; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.coupons (
    id text NOT NULL,
    code text NOT NULL,
    description text NOT NULL,
    discount_type text NOT NULL,
    discount_value double precision NOT NULL,
    max_discount double precision,
    min_fare double precision,
    max_usage integer NOT NULL,
    current_usage integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    valid_from timestamp(3) without time zone NOT NULL,
    valid_until timestamp(3) without time zone NOT NULL,
    applicable_city text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.coupons OWNER TO postgres;

--
-- Name: customer_wallet_transactions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.customer_wallet_transactions (
    id integer NOT NULL,
    customer_phone character varying(20),
    type character varying(20),
    amount numeric(10,2),
    balance_after numeric(10,2),
    description text,
    razorpay_payment_id character varying(100),
    status character varying(20) DEFAULT 'completed'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.customer_wallet_transactions OWNER TO postgres;

--
-- Name: customer_wallet_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.customer_wallet_transactions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_wallet_transactions_id_seq OWNER TO postgres;

--
-- Name: customer_wallet_transactions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.customer_wallet_transactions_id_seq OWNED BY public.customer_wallet_transactions.id;


--
-- Name: customer_wallets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.customer_wallets (
    id integer NOT NULL,
    customer_phone character varying(20) NOT NULL,
    balance numeric(10,2) DEFAULT 0.00,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.customer_wallets OWNER TO postgres;

--
-- Name: customer_wallets_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.customer_wallets_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_wallets_id_seq OWNER TO postgres;

--
-- Name: customer_wallets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.customer_wallets_id_seq OWNED BY public.customer_wallets.id;


--
-- Name: device_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.device_tokens (
    id text NOT NULL,
    token text NOT NULL,
    user_type text NOT NULL,
    user_id text NOT NULL,
    platform text DEFAULT 'android'::text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    last_used_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.device_tokens OWNER TO postgres;

--
-- Name: TABLE device_tokens; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.device_tokens IS 'Admin-owned push token registry managed by Prisma. On token registration for drivers, trackingController also syncs to fcm_tokens and drivers.fcm_token for mobile push compatibility.';


--
-- Name: driver_documents; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.driver_documents (
    doc_id integer NOT NULL,
    driver_id integer,
    doc_type character varying(50),
    extracted_data jsonb,
    verification_status character varying(20) DEFAULT 'PENDING'::character varying,
    uploaded_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.driver_documents OWNER TO postgres;

--
-- Name: driver_documents_doc_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.driver_documents_doc_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.driver_documents_doc_id_seq OWNER TO postgres;

--
-- Name: driver_documents_doc_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.driver_documents_doc_id_seq OWNED BY public.driver_documents.doc_id;


--
-- Name: driver_locations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.driver_locations (
    driver_id integer NOT NULL,
    latitude numeric(10,8),
    longitude numeric(11,8),
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.driver_locations OWNER TO postgres;

--
-- Name: driver_ratings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.driver_ratings (
    id text NOT NULL,
    driver_id text NOT NULL,
    customer_id text,
    ride_id text,
    rating integer NOT NULL,
    feedback text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.driver_ratings OWNER TO postgres;

--
-- Name: TABLE driver_ratings; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.driver_ratings IS 'UNIQUE(ride_id) ensures one rating per ride. rideController RIDE_FROM joins: LEFT JOIN driver_ratings dr ON dr.ride_id = r.id::text';


--
-- Name: driver_subscriptions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.driver_subscriptions (
    id text NOT NULL,
    driver_id text NOT NULL,
    vehicle_type text NOT NULL,
    plan_type text NOT NULL,
    price double precision NOT NULL,
    start_date timestamp(3) without time zone NOT NULL,
    expiry_date timestamp(3) without time zone NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    payment_method text,
    auto_renew boolean DEFAULT false NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.driver_subscriptions OWNER TO postgres;

--
-- Name: driver_telemetry; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.driver_telemetry (
    id text NOT NULL,
    driver_id text NOT NULL,
    ride_id text,
    battery integer,
    speed double precision,
    gps_accuracy double precision,
    heading double precision,
    network_type text,
    signal_strength integer,
    lat double precision,
    lng double precision,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.driver_telemetry OWNER TO postgres;

--
-- Name: TABLE driver_telemetry; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.driver_telemetry IS 'High-frequency telemetry writes via prisma.driverTelemetry.create(). Consider partitioning by created_at for large deployments.';


--
-- Name: driver_wallet_transactions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.driver_wallet_transactions (
    id text NOT NULL,
    wallet_id text,
    driver_id text NOT NULL,
    type text NOT NULL,
    amount double precision NOT NULL,
    balance_after double precision NOT NULL,
    method text,
    status text DEFAULT 'completed'::text NOT NULL,
    reference text,
    description text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.driver_wallet_transactions OWNER TO postgres;

--
-- Name: TABLE driver_wallet_transactions; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.driver_wallet_transactions IS 'Earnings ledger written by dbListener trigger on driver_wallets UPDATE, and by autoRechargeScheduler. driver_id is TEXT (=drivers.id::text).';


--
-- Name: driver_wallets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.driver_wallets (
    wallet_id integer NOT NULL,
    driver_id integer,
    balance numeric(10,2) DEFAULT 0.00,
    total_earnings numeric(10,2) DEFAULT 0.00,
    last_settled_at timestamp without time zone
);


ALTER TABLE public.driver_wallets OWNER TO postgres;

--
-- Name: driver_wallets_wallet_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.driver_wallets_wallet_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.driver_wallets_wallet_id_seq OWNER TO postgres;

--
-- Name: driver_wallets_wallet_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.driver_wallets_wallet_id_seq OWNED BY public.driver_wallets.wallet_id;


--
-- Name: drivers; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.drivers (
    id integer NOT NULL,
    full_name character varying(100),
    phone character varying(20) NOT NULL,
    email character varying(100),
    gender character varying(20),
    dob character varying(50),
    aadhaar_number character varying(30),
    driving_licence_number character varying(50),
    rc_number character varying(50),
    profile_photo_url text,
    is_verified boolean DEFAULT false,
    rating numeric(2,1) DEFAULT 5.0,
    is_active boolean DEFAULT true,
    vehicle_type character varying(50),
    fcm_token text,
    is_online boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.drivers OWNER TO postgres;

--
-- Name: drivers_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.drivers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.drivers_id_seq OWNER TO postgres;

--
-- Name: drivers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.drivers_id_seq OWNED BY public.drivers.id;


--
-- Name: emergency_contacts; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.emergency_contacts (
    id integer NOT NULL,
    customer_phone character varying(20),
    contact_phone character varying(20),
    contact_name character varying(100),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.emergency_contacts OWNER TO postgres;

--
-- Name: emergency_contacts_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.emergency_contacts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.emergency_contacts_id_seq OWNER TO postgres;

--
-- Name: emergency_contacts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.emergency_contacts_id_seq OWNED BY public.emergency_contacts.id;


--
-- Name: fcm_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.fcm_tokens (
    id integer NOT NULL,
    phone character varying(20) NOT NULL,
    user_type character varying(20) DEFAULT 'driver'::character varying NOT NULL,
    fcm_token text NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.fcm_tokens OWNER TO postgres;

--
-- Name: fcm_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.fcm_tokens_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.fcm_tokens_id_seq OWNER TO postgres;

--
-- Name: fcm_tokens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.fcm_tokens_id_seq OWNED BY public.fcm_tokens.id;


--
-- Name: notification_logs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notification_logs (
    id text NOT NULL,
    type text NOT NULL,
    channel text NOT NULL,
    recipient_type text NOT NULL,
    recipient_id text,
    recipient_contact text,
    title text,
    body text,
    metadata jsonb,
    status text DEFAULT 'queued'::text NOT NULL,
    sent_at timestamp(3) without time zone,
    error text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.notification_logs OWNER TO postgres;

--
-- Name: notification_recipients; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notification_recipients (
    id text NOT NULL,
    notification_id text NOT NULL,
    recipient_type text NOT NULL,
    recipient_id text NOT NULL,
    status text DEFAULT 'sent'::text NOT NULL,
    sent_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    delivered_at timestamp(3) without time zone,
    opened_at timestamp(3) without time zone
);


ALTER TABLE public.notification_recipients OWNER TO postgres;

--
-- Name: notifications; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.notifications (
    id text NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    type text DEFAULT 'info'::text NOT NULL,
    channel text NOT NULL,
    target_audience text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    scheduled_at timestamp(3) without time zone,
    sent_at timestamp(3) without time zone,
    total_sent integer DEFAULT 0 NOT NULL,
    total_delivered integer DEFAULT 0 NOT NULL,
    total_opened integer DEFAULT 0 NOT NULL,
    total_failed integer DEFAULT 0 NOT NULL,
    created_by_id text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.notifications OWNER TO postgres;

--
-- Name: otp_storage; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.otp_storage (
    phone character varying(20) NOT NULL,
    otp character varying(10) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.otp_storage OWNER TO postgres;

--
-- Name: payments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.payments (
    id text NOT NULL,
    transaction_id text NOT NULL,
    ride_id text,
    customer_id text,
    driver_id text,
    type text NOT NULL,
    amount double precision NOT NULL,
    fee double precision DEFAULT 0 NOT NULL,
    net_amount double precision NOT NULL,
    method text NOT NULL,
    status text DEFAULT 'completed'::text NOT NULL,
    description text,
    metadata text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.payments OWNER TO postgres;

--
-- Name: TABLE payments; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.payments IS 'Admin-owned ledger. Written by: (1) dbListener trigger sync_torkk_payment_ledger (idempotent ON CONFLICT transaction_id), (2) rideController.completeRide via prisma.payment.create with unique TXN-... id, (3) paymentController.refund via Prisma. customer_id/driver_id/ride_id are TEXT soft refs (= integer PK::text).';


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.permissions (
    id text NOT NULL,
    name text NOT NULL,
    description text,
    module text NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.permissions OWNER TO postgres;

--
-- Name: platform_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.platform_settings (
    id text NOT NULL,
    key text NOT NULL,
    value text NOT NULL,
    category text NOT NULL,
    label text NOT NULL,
    description text,
    data_type text DEFAULT 'string'::text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.platform_settings OWNER TO postgres;

--
-- Name: TABLE platform_settings; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.platform_settings IS 'Dynamic key/value configuration. subscription_plans stored under key=subscription_plans, data_type=json, as a JSON array of plan objects managed by subscriptionController.';


--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.refresh_tokens (
    id text NOT NULL,
    jti text NOT NULL,
    admin_id text NOT NULL,
    ip text,
    user_agent text,
    expires_at timestamp(3) without time zone NOT NULL,
    revoked_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.refresh_tokens OWNER TO postgres;

--
-- Name: region_fare_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.region_fare_settings (
    id text NOT NULL,
    region text NOT NULL,
    waiting_charge double precision DEFAULT 1 NOT NULL,
    free_waiting_minutes integer DEFAULT 4 NOT NULL,
    night_charge_enabled boolean DEFAULT true NOT NULL,
    night_percentage double precision DEFAULT 10 NOT NULL,
    night_start_time text DEFAULT '23:00'::text NOT NULL,
    night_end_time text DEFAULT '05:00'::text NOT NULL,
    platform_fee_min double precision DEFAULT 21 NOT NULL,
    platform_fee_max double precision DEFAULT 23 NOT NULL,
    mcd_actual boolean DEFAULT true NOT NULL,
    toll_mode text DEFAULT 'fixed'::text NOT NULL,
    fixed_toll_amount double precision DEFAULT 100 NOT NULL,
    parking_actual boolean DEFAULT true NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    updated_by text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.region_fare_settings OWNER TO postgres;

--
-- Name: ride_events; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ride_events (
    id text NOT NULL,
    ride_id text NOT NULL,
    from_status text,
    to_status text NOT NULL,
    triggered_by text NOT NULL,
    triggered_by_id text,
    metadata jsonb,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.ride_events OWNER TO postgres;

--
-- Name: TABLE ride_events; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.ride_events IS 'ride_id is TEXT (= rides.id::text). Every ride state transition is logged here by rideController.recordRideEvent() via prisma.rideEvent.create().';


--
-- Name: ride_locations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ride_locations (
    id text NOT NULL,
    ride_id text NOT NULL,
    lat double precision NOT NULL,
    lng double precision NOT NULL,
    speed double precision,
    heading double precision,
    recorded_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.ride_locations OWNER TO postgres;

--
-- Name: TABLE ride_locations; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.ride_locations IS 'Bulk GPS breadcrumb writes via prisma.rideLocation.createMany(skipDuplicates:true). Consider time-based partitioning for large deployments.';


--
-- Name: rides; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.rides (
    id integer NOT NULL,
    customer_phone character varying(20),
    driver_id integer,
    pickup_lat numeric(10,8),
    pickup_lng numeric(11,8),
    pickup_address text,
    drop_lat numeric(10,8),
    drop_lng numeric(11,8),
    drop_address text,
    vehicle_type character varying(50),
    distance_km numeric(6,2),
    estimated_fare numeric(8,2),
    driver_earnings numeric(8,2),
    status character varying(50) DEFAULT 'requested'::character varying,
    transaction_id character varying(100),
    upi_id character varying(100),
    pickup_otp character varying(10),
    payment_method character varying(20),
    is_picked_up integer DEFAULT 0,
    is_dropped integer DEFAULT 0,
    male_passengers integer DEFAULT 0,
    female_passengers integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.rides OWNER TO postgres;

--
-- Name: TABLE rides; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.rides IS 'rideNumber is always derived: CONCAT(''RK-'', LPAD(id::text, 4, ''0'')). It is never stored. customer_phone FK links to users(phone) for mobile compat. Admin payment ledger and ride_events store ride_id as TEXT (id::text).';


--
-- Name: rides_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.rides_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.rides_id_seq OWNER TO postgres;

--
-- Name: rides_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.rides_id_seq OWNED BY public.rides.id;


--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.role_permissions (
    id text NOT NULL,
    role_id text NOT NULL,
    permission_id text NOT NULL
);


ALTER TABLE public.role_permissions OWNER TO postgres;

--
-- Name: roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.roles (
    id text NOT NULL,
    name text NOT NULL,
    description text,
    is_system boolean DEFAULT false NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.roles OWNER TO postgres;

--
-- Name: sos_events; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sos_events (
    id integer NOT NULL,
    ride_id integer,
    customer_phone character varying(20),
    lat numeric(10,8),
    lng numeric(11,8),
    status character varying(50) DEFAULT 'active'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.sos_events OWNER TO postgres;

--
-- Name: TABLE sos_events; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.sos_events IS 'ride_id is INTEGER FK (raw SQL join). driver is derived via rides.driver_id. reason/resolution/notes added for full admin triage lifecycle.';


--
-- Name: sos_events_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.sos_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sos_events_id_seq OWNER TO postgres;

--
-- Name: sos_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.sos_events_id_seq OWNED BY public.sos_events.id;


--
-- Name: support_tickets; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.support_tickets (
    id text NOT NULL,
    ticket_number text NOT NULL,
    subject text NOT NULL,
    description text NOT NULL,
    category text NOT NULL,
    priority text DEFAULT 'medium'::text NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    customer_type text NOT NULL,
    customer_id text,
    driver_id text,
    assigned_to_id text,
    ride_id text,
    resolved_at timestamp(3) without time zone,
    closed_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.support_tickets OWNER TO postgres;

--
-- Name: surge_zones; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.surge_zones (
    id text NOT NULL,
    name text NOT NULL,
    city text NOT NULL,
    multiplier double precision DEFAULT 1.0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    boundary jsonb NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.surge_zones OWNER TO postgres;

--
-- Name: ticket_responses; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.ticket_responses (
    id text NOT NULL,
    ticket_id text NOT NULL,
    sender_type text NOT NULL,
    sender_id text NOT NULL,
    message text NOT NULL,
    attachment_url text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.ticket_responses OWNER TO postgres;

--
-- Name: toll_routes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.toll_routes (
    id text NOT NULL,
    region text DEFAULT 'Delhi NCR'::text NOT NULL,
    from_city text NOT NULL,
    to_city text NOT NULL,
    toll_amount double precision DEFAULT 100 NOT NULL,
    is_toll_applicable boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    updated_by text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.toll_routes OWNER TO postgres;

--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    id integer NOT NULL,
    phone character varying(20) NOT NULL,
    full_name character varying(100),
    gender character varying(20),
    profile_photo_url text,
    dob character varying(50),
    aadhaar_number character varying(30),
    has_biometric boolean DEFAULT false,
    biometric_type character varying(20),
    email character varying(255),
    current_latitude numeric(10,8),
    current_longitude numeric(11,8),
    current_location_address text,
    current_location_updated_at timestamp without time zone,
    aadhaar_photo_base64 text,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Name: TABLE users; Type: COMMENT; Schema: public; Owner: postgres
--

COMMENT ON TABLE public.users IS 'Canonical customer/rider table shared with Go mobile backend. Admin panel queries this directly. Do NOT create a "customers" table or view — active code only references users.';


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO postgres;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: vehicle_fares; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.vehicle_fares (
    id text NOT NULL,
    region text NOT NULL,
    vehicle_type text NOT NULL,
    base_fare double precision NOT NULL,
    per_km double precision NOT NULL,
    special_rule_enabled boolean DEFAULT false NOT NULL,
    special_distance double precision,
    special_base_fare double precision,
    special_per_km double precision,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


ALTER TABLE public.vehicle_fares OWNER TO postgres;

--
-- Name: vehicles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.vehicles (
    id integer NOT NULL,
    driver_id integer,
    vehicle_type character varying(50) NOT NULL,
    plate_number character varying(30) NOT NULL,
    model character varying(100)
);


ALTER TABLE public.vehicles OWNER TO postgres;

--
-- Name: vehicles_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.vehicles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.vehicles_id_seq OWNER TO postgres;

--
-- Name: vehicles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.vehicles_id_seq OWNED BY public.vehicles.id;


--
-- Name: customer_wallet_transactions id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_wallet_transactions ALTER COLUMN id SET DEFAULT nextval('public.customer_wallet_transactions_id_seq'::regclass);


--
-- Name: customer_wallets id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_wallets ALTER COLUMN id SET DEFAULT nextval('public.customer_wallets_id_seq'::regclass);


--
-- Name: driver_documents doc_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_documents ALTER COLUMN doc_id SET DEFAULT nextval('public.driver_documents_doc_id_seq'::regclass);


--
-- Name: driver_wallets wallet_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_wallets ALTER COLUMN wallet_id SET DEFAULT nextval('public.driver_wallets_wallet_id_seq'::regclass);


--
-- Name: drivers id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.drivers ALTER COLUMN id SET DEFAULT nextval('public.drivers_id_seq'::regclass);


--
-- Name: emergency_contacts id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.emergency_contacts ALTER COLUMN id SET DEFAULT nextval('public.emergency_contacts_id_seq'::regclass);


--
-- Name: fcm_tokens id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fcm_tokens ALTER COLUMN id SET DEFAULT nextval('public.fcm_tokens_id_seq'::regclass);


--
-- Name: rides id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rides ALTER COLUMN id SET DEFAULT nextval('public.rides_id_seq'::regclass);


--
-- Name: sos_events id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sos_events ALTER COLUMN id SET DEFAULT nextval('public.sos_events_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: vehicles id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.vehicles ALTER COLUMN id SET DEFAULT nextval('public.vehicles_id_seq'::regclass);


--
-- Data for Name: admin_activity_logs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.admin_activity_logs (id, admin_id, action, resource, resource_id, details, ip_address, user_agent, created_at) FROM stdin;
cmtt4q8s8000zmcfmx3kif7aj	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-08 20:35:59.864
cmtt5qsba000z6lq0wyybwwmi	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT; Windows NT 10.0; en-IN) WindowsPowerShell/5.1.26100.9278	2026-09-08 21:04:24.791
cmtt5wwlg00136lq09c88h17g	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-08 21:09:10.277
cmtt5zfna00156lq0jvgv0mms	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-08 21:11:08.278
cmtt607ov00196lq0i98za4fx	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-08 21:11:44.623
cmtu2t15s000z10sm43r9ua92	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-09 12:29:56.896
cmtu7cqeo000zlegr7abv6p1r	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-09 14:37:14.544
cmtubjigo0015legr9slfcd9v	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-09 16:34:29.304
cmtubjrl10017legrh2kv135x	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-09 16:34:41.126
cmtv5gw4i000z123z0n4ztnug	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-10 06:32:15.522
cmtvh60xh000zm8rd70xhqrij	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-10 11:59:43.926
cmtvnl6o80019m8rd5v86ej54	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-10 14:59:28.904
cmtvnx2fl001bm8rdgumqat8d	cmtt45i5h0053jgsiqehqdjjb	update	profile	cmtt45i5h0053jgsiqehqdjjb	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-10 15:08:43.281
cmtvo9b4d001fm8rd26b9a7ye	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-10 15:18:14.414
cmtvoi9r5001jm8rd7b1ii2pw	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-10 15:25:12.546
cmtvphvgw000zl5fa9fbcg1e3	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-10 15:52:53.649
cmtwhb4z8000zi46f8oix1uq0	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 04:51:28.628
cmtwhewge0011i46fq6t27ia0	cmtt45i5h0053jgsiqehqdjjb	update	profile	cmtt45i5h0053jgsiqehqdjjb	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 04:54:24.207
cmtwhic220013i46fjn6f9ow9	cmtt45i5h0053jgsiqehqdjjb	sos_acknowledge	sos_events	2	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 04:57:04.394
cmtwl3p2z000zhaujl9o2fg2j	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 06:37:39.9
cmtwpr7fw000zsf2spmf2veep	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 08:47:55.244
cmtwtddw50015sf2s7dl6bv9l	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 10:29:08.886
cmtwvgvx1000zrzr7tjuq6ayv	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:27:51.445
cmtwviu2e0011rzr72pwc9vjp	cmtt45i5h0053jgsiqehqdjjb	view	rides	45	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:29:22.358
cmtwvwsj0000x11iwjmmyup88	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:40:13.548
cmtwvwvzb000z11iw4qo5s34j	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:40:18.023
cmtwvx1ep001111iwtjt2y83p	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:40:25.058
cmtwvx8fm001311iwu44ex6t5	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:40:34.162
cmtwvxplh001511iw1q6lhgwg	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:40:56.406
cmtwvxr79001711iwjyif09lm	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:40:58.485
cmtwvxsx5001911iwf96z0e3a	cmtt45i5h0053jgsiqehqdjjb	view	rides	22	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:41:00.714
cmtww85i0001f11iw1kvwddk1	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:49:03.577
cmtww86z3001h11iwtrkajo6f	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:49:05.487
cmtww8b50001j11iwoufj7bly	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:49:10.884
cmtww8c9d001l11iwtw3vy84p	cmtt45i5h0053jgsiqehqdjjb	view	rides	10	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:49:12.337
cmtww8nnp001n11iwlxijlrfo	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:49:27.109
cmtwwa9tu001p11iw7rwk29uo	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:50:42.499
cmtwwdlsw001r11iw9e09s4k6	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:53:17.985
cmtwwdm6l001t11iwrz86vch4	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:53:18.477
cmtwwdroq001v11iw496qjb08	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:53:25.611
cmtwwf58n001x11iwqxru509f	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:54:29.831
cmtwwg8db001z11iwjkg6it7a	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:55:20.544
cmtwwg9ro002111iwfayi69eg	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:55:22.356
cmtwwgfbz002311iw5x5ca5q4	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:55:29.567
cmtwwhd0k002511iw3291501e	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 11:56:13.22
cmtwx0721000zh35oq72hdvuh	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:10:51.962
cmtwx0ckf0011h35os39vx8ds	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:10:59.103
cmtwx0diw0013h35os3rtq5b8	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:00.344
cmtwx0ezr0015h35ooxps37gx	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:02.247
cmtwx0fg70017h35ofhf7b6s8	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:02.84
cmtwx0guv0019h35ou7u5db70	cmtt45i5h0053jgsiqehqdjjb	view	rides	10	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:04.663
cmtwx0iug001bh35ohsgsl83t	cmtt45i5h0053jgsiqehqdjjb	view	rides	47	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:07.24
cmtwx0kl5001dh35o6m9nurbw	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:09.498
cmtwx0mgw001fh35ox0gji7ct	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:11.936
cmtwx0no0001hh35ot9tuc8o9	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:13.488
cmtwx0oi7001jh35ou69pjaf9	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:11:14.575
cmtwx99en001lh35opqu39bxn	cmtt45i5h0053jgsiqehqdjjb	update	profile	cmtt45i5h0053jgsiqehqdjjb	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:17:54.911
cmtwxm3yg000zaothr7jdp3au	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 12:27:54.377
cmtwxqekp0012aothiqn8wa8j	cmtt45i5h0053jgsiqehqdjjb	update	subscriptions	plan_cab	\N	::1	axios/1.18.1	2026-09-11 12:31:14.761
cmtwxqem90015aothg1z4gpvh	cmtt45i5h0053jgsiqehqdjjb	update	subscriptions	plan_cab	\N	::1	axios/1.18.1	2026-09-11 12:31:14.817
cmtx0609b000z9lwb7nlgldfr	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 13:39:21.935
cmtx079ap00139lwby6i5uafl	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 13:40:20.306
cmtx0fpy8000xoyyyezaye76u	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 13:46:55.137
cmtx0g1bh0011oyyymdkhpu2f	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-11 13:47:09.869
cmtxwwx4c000z10t41u9vdv3o	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 04:56:05.293
cmty01aix000xb7g21988358i	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 06:23:28.138
cmty01wph0011b7g2yfx2re5k	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 06:23:56.886
cmty0lxxp000zjv1b6sw9sqdh	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 06:39:31.597
cmty0lzgy0011jv1bk7hrimes	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 06:39:33.587
cmty0ncu70013jv1b2ey3s9h0	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 06:40:37.567
cmty0nj2u0015jv1bkfk69jds	cmtt45i5h0053jgsiqehqdjjb	sos_resolve	sos_events	4	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 06:40:45.654
cmty1ipzs001bjv1bw7rauhtw	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 07:05:00.953
cmty1kpul001fjv1bc2jsjmk7	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	\N	2026-09-12 07:06:34.077
cmty2ihyq000zhquz7eubisie	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 07:32:50.162
cmty2m4f20011hquz3md89yu7	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 07:35:39.231
cmty2miqv0015hquz9i34px1u	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 07:35:57.8
cmty2otf60017hquza5l7gaeq	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 07:37:44.946
cmty2p5uj001bhquzaa2xap7a	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 07:38:01.051
cmty5dq5s000z4zug050ips9p	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::ffff:127.0.0.1	node	2026-09-12 08:53:06.352
cmty5dsvz00134zugj3g8ztvn	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::ffff:127.0.0.1	node	2026-09-12 08:53:09.887
cmty5f7ye00174zug4l9bvvjp	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::ffff:127.0.0.1	node	2026-09-12 08:54:16.07
cmty5fk61001b4zugifpc5e96	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::ffff:127.0.0.1	node	2026-09-12 08:54:31.898
cmty5i5vh001f4zuguw5uva64	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::ffff:127.0.0.1	node	2026-09-12 08:56:33.342
cmty5k9fq000zha7e36getgcb	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 08:58:11.27
cmty5lt6f0013ha7evww9c8ju	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 08:59:23.512
cmty6wqbb000z3hn1z4iuxdq1	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 09:35:52.631
cmty86fwo000zw5ym0gaqmng5	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 10:11:25.32
cmty87b6g0015w5ymtmonq686	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 10:12:05.848
cmty89cd30019w5ymh3u3nvde	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 10:13:40.696
cmty8a21v001dw5ymqheiw31r	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 10:14:13.987
cmty8aypv001hw5ym05t14r3e	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 10:14:56.324
cmty8bwll001lw5ym3aprwsmk	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 10:15:40.234
cmty8diq0001pw5ymnmlmpp7s	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	node	2026-09-12 10:16:55.56
cmty96f76000xrtogujnbinpw	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 10:39:24.019
cmtyai5ix0015rtog70sa3uyn	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 11:16:30.969
cmtyaiabl0017rtog8diga235	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 11:16:37.185
cmtyaic6n0019rtogqc872613	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 11:16:39.6
cmtyaidgp001brtoguxqvhso6	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 11:16:41.257
cmtyaieml001drtogdomznomf	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 11:16:42.765
cmtyau1o2001frtog7i5qu8ze	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 11:25:45.843
cmtyauuex001hrtogg0qjs401	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 11:26:23.097
cmtyd2ia80012cntgmt8cd7g4	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::ffff:127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:28:19.856
cmtyd36y50014cntgc32ndwxf	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:28:51.821
cmtyd3lsy001acntgr4659xfj	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	\N	2026-09-12 12:29:11.074
cmtyd6ma5001ycntgx2t6cqaj	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:31:31.661
cmtyd76iq0020cntg3mpbpdau	cmtt45i5h0053jgsiqehqdjjb	view	rides	35	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:31:57.891
cmtyddohl0026cntgk4ou2xug	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	\N	2026-09-12 12:37:01.113
cmtyddojg002ccntg9khjz0hz	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	\N	2026-09-12 12:37:01.181
cmtyddok6002icntg47tsg7k7	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	\N	2026-09-12 12:37:01.207
cmtyddokx002ocntg548dnhq2	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	\N	2026-09-12 12:37:01.234
cmtyddolo002ucntgl4z3gzw5	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	\N	2026-09-12 12:37:01.26
cmtydfn6i003icntgjkxse1p1	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:38:32.73
cmtydi6t10010f3hqp3h32yao	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:40:31.477
cmtydijlb0014f3hqf6hddb0z	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:40:48.047
cmtydr082001maxnjyl34lv25	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:47:22.851
cmtydvhng002aaxnj7pj3e516	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:50:52.06
cmtydvvpn002caxnjv8kdoqi3	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:51:10.284
cmtydxyl10030axnjl3z1th85	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:52:47.317
cmtye6bdq001m16jhz6g68inr	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 12:59:17.15
cmtyfs8wi001m7h9lkyvpo4sl	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 13:44:19.986
cmtygefeo0010mkn77h6yptuz	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:01:34.848
cmtygse51001qmkn7olr7fir3	cmtt45i5h0053jgsiqehqdjjb	update	settings	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:12:26.389
cmtygstc2001smkn7o7rw8yrq	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:12:46.083
cmtygt5fz001umkn76ot2h6lm	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:13:01.775
cmtygxpow001wmkn7nkx7krvv	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:16:34.641
cmtyh18j0001ymkn7ckblk0d8	cmtt45i5h0053jgsiqehqdjjb	logout	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:19:19.02
cmtyh1o1t0022mkn71r3s1uce	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:19:39.137
cmtyh2j050024mkn76w7h7pok	cmtt45i5h0053jgsiqehqdjjb	view	rides	8	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:20:19.253
cmtyh31ox0028mkn7vaiaaoh7	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:20:43.473
cmtyh3pcv002amkn75e1udo5d	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:21:14.143
cmtyh3wpy002cmkn7vnpp8l92	cmtt45i5h0053jgsiqehqdjjb	view	rides	10	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:21:23.686
cmtyh41ku002emkn7urc06mwd	cmtt45i5h0053jgsiqehqdjjb	view	rides	35	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:21:29.982
cmtyh4kce002gmkn78hb4fxlv	cmtt45i5h0053jgsiqehqdjjb	view	rides	21	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:21:54.303
cmtyh6trz002imkn79hrpuz99	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:23:39.84
cmtyh856w002kmkn7ynmpwghb	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:24:41.289
cmtyh886n002mmkn7lct1seuf	cmtt45i5h0053jgsiqehqdjjb	view	rides	10	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:24:45.168
cmtyh8cam002omkn7uz7r4cnj	cmtt45i5h0053jgsiqehqdjjb	view	rides	47	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:24:50.495
cmtyh8lnp002qmkn7utud3bu7	cmtt45i5h0053jgsiqehqdjjb	view	rides	20	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:25:02.63
cmtyhoj9r00121q5nupdvpf2g	cmtt45i5h0053jgsiqehqdjjb	view	rides	20	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:37:26.032
cmtyhq72200141q5njen3ulht	cmtt45i5h0053jgsiqehqdjjb	view	rides	20	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:38:43.514
cmtyhqefr00161q5n7ip1oheg	cmtt45i5h0053jgsiqehqdjjb	view	rides	32	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:38:53.079
cmtyhqokh00181q5nist83uqv	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:39:06.209
cmtyhqwib0010n2l3hyvvutye	cmtt45i5h0053jgsiqehqdjjb	view	rides	10	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:39:16.499
cmtyhryq50012n2l3m1j6up67	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:40:06.03
cmtyhs8bs0014n2l39bscl6vp	cmtt45i5h0053jgsiqehqdjjb	view	rides	9	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-12 14:40:18.473
cmtzgllnz0012td861bnjpb1a	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 06:54:55.727
cmtzgmldh0014td86oz0e0po8	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 06:55:42.005
cmtzgqh0p0016td86j8hhh2ou	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 06:58:42.986
cmtzgqvye0018td86pumz07fw	cmtt45i5h0053jgsiqehqdjjb	view	rides	34	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 06:59:02.342
cmtzj5lb80010qc97ajf4y5yw	cmtt45i5h0053jgsiqehqdjjb	view	rides	47	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 08:06:27.62
cmtzj5php0012qc97snu9mq8n	cmtt45i5h0053jgsiqehqdjjb	view	rides	35	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 08:06:33.037
cmtzjt3m90012sfegkgac0zz6	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 08:24:44.433
cmtzjt42m0016sfegrxul3ch7	cmtt45i5h0053jgsiqehqdjjb	login	auth	\N	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 08:24:45.022
cmtzk14zr0018sfegkw951vrw	cmtt45i5h0053jgsiqehqdjjb	view	rides	46	\N	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-13 08:30:59.463
\.


--
-- Data for Name: admin_notification_reads; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.admin_notification_reads (id, admin_id, notification_id, read_at) FROM stdin;
\.


--
-- Data for Name: admin_notifications; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.admin_notifications (id, title, message, type, icon, priority, "isRead", "targetUrl", admin_id, "rideId", metadata, created_at, updated_at) FROM stdin;
cmtwvy2rp001b11iwmgu9gill	Ride Cancelled	Ride undefined cancelled: Admin cancelled	ride_cancelled	cancel	high	f	/ride-history/22	cmtt45i5h0053jgsiqehqdjjb	22	{"targetId": "22"}	2026-09-11 11:41:13.477	2026-09-11 11:41:13.477
cmtyh2wbd0026mkn7vajzyygk	Ride Cancelled	Ride undefined cancelled: Operations supervisor cancelled	ride_cancelled	cancel	high	f	/ride-history/8	cmtt45i5h0053jgsiqehqdjjb	8	{"targetId": "8"}	2026-09-12 14:20:36.505	2026-09-12 14:20:36.505
\.


--
-- Data for Name: admins; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.admins (id, email, password_hash, name, role_id, phone, avatar_url, last_login_at, last_login_ip, is_active, theme, email_notifications, push_notifications, created_at, updated_at) FROM stdin;
cmtt45i5h0053jgsiqehqdjjb	torkk@admin.in	$2b$12$psAKXr19BXNvALv4uFJvXOAP2gVZE/rVvpZz8YF7rApqnnf6G0ou2	Shivaneesh Kumar	cmtt45hr2001jjgsigt5ws7e8		\N	2026-09-13 08:24:45.017	::1	t	light	t	t	2026-09-08 20:19:52.229	2026-09-13 08:24:45.019
\.


--
-- Data for Name: audit_logs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.audit_logs (id, admin_id, action, resource, resource_id, old_values, new_values, ip_address, user_agent, created_at) FROM stdin;
\.


--
-- Data for Name: auto_recharge_settings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.auto_recharge_settings (id, driver_id, is_enabled, threshold, recharge_amount, razorpay_customer_id, razorpay_payment_method_id, mandate_id, mandate_status, last_recharged_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: coupon_redemptions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.coupon_redemptions (id, coupon_id, customer_id, ride_id, discount_amount, created_at) FROM stdin;
\.


--
-- Data for Name: coupons; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.coupons (id, code, description, discount_type, discount_value, max_discount, min_fare, max_usage, current_usage, status, valid_from, valid_until, applicable_city, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: customer_wallet_transactions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.customer_wallet_transactions (id, customer_phone, type, amount, balance_after, description, razorpay_payment_id, status, created_at) FROM stdin;
1	8310501036	credit	500.00	500.00	Added ₹500 via Razorpay	pay_mock001	completed	2026-08-30 01:47:03.579198
2	9876543210	credit	250.00	250.00	Added ₹250 via Razorpay	pay_mock002	completed	2026-09-01 01:47:03.579198
3	9743446504	credit	1000.00	1000.00	Added ₹1000 via Razorpay	pay_mock003	completed	2026-09-04 01:47:03.579198
4	8765432109	credit	75.00	75.00	Added ₹75 via Razorpay	pay_mock004	completed	2026-09-06 01:47:03.579198
5	9876545896	credit	320.00	320.00	Added ₹320 via Razorpay	pay_mock005	completed	2026-09-08 01:47:03.579198
6	8310501036	credit	500.00	500.00	Added ₹500 via Razorpay	pay_mock001	completed	2026-08-30 01:47:33.017309
7	9876543210	credit	250.00	250.00	Added ₹250 via Razorpay	pay_mock002	completed	2026-09-01 01:47:33.017309
8	9743446504	credit	1000.00	1000.00	Added ₹1000 via Razorpay	pay_mock003	completed	2026-09-04 01:47:33.017309
9	8765432109	credit	75.00	75.00	Added ₹75 via Razorpay	pay_mock004	completed	2026-09-06 01:47:33.017309
10	9876545896	credit	320.00	320.00	Added ₹320 via Razorpay	pay_mock005	completed	2026-09-08 01:47:33.017309
11	8310501036	credit	500.00	500.00	Added ₹500 via Razorpay	pay_mock001	completed	2026-08-30 01:47:46.867553
12	9876543210	credit	250.00	250.00	Added ₹250 via Razorpay	pay_mock002	completed	2026-09-01 01:47:46.867553
13	9743446504	credit	1000.00	1000.00	Added ₹1000 via Razorpay	pay_mock003	completed	2026-09-04 01:47:46.867553
14	8765432109	credit	75.00	75.00	Added ₹75 via Razorpay	pay_mock004	completed	2026-09-06 01:47:46.867553
15	9876545896	credit	320.00	320.00	Added ₹320 via Razorpay	pay_mock005	completed	2026-09-08 01:47:46.867553
16	8310501036	credit	500.00	500.00	Added ₹500 via Razorpay	pay_mock001	completed	2026-08-30 01:47:57.333309
17	9876543210	credit	250.00	250.00	Added ₹250 via Razorpay	pay_mock002	completed	2026-09-01 01:47:57.333309
18	9743446504	credit	1000.00	1000.00	Added ₹1000 via Razorpay	pay_mock003	completed	2026-09-04 01:47:57.333309
19	8765432109	credit	75.00	75.00	Added ₹75 via Razorpay	pay_mock004	completed	2026-09-06 01:47:57.333309
20	9876545896	credit	320.00	320.00	Added ₹320 via Razorpay	pay_mock005	completed	2026-09-08 01:47:57.333309
\.


--
-- Data for Name: customer_wallets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.customer_wallets (id, customer_phone, balance, updated_at, created_at) FROM stdin;
1	8310501036	500.00	2026-09-09 01:47:03.579198	2026-09-09 01:47:03.579198
2	9876543210	250.00	2026-09-09 01:47:03.579198	2026-09-09 01:47:03.579198
3	9743446504	1000.00	2026-09-09 01:47:03.579198	2026-09-09 01:47:03.579198
4	8765432109	75.00	2026-09-09 01:47:03.579198	2026-09-09 01:47:03.579198
5	9876545896	320.00	2026-09-09 01:47:03.579198	2026-09-09 01:47:03.579198
\.


--
-- Data for Name: device_tokens; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.device_tokens (id, token, user_type, user_id, platform, is_active, last_used_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: driver_documents; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.driver_documents (doc_id, driver_id, doc_type, extracted_data, verification_status, uploaded_at) FROM stdin;
1	1	AADHAAR	{"name": "Rajesh Kumar", "aadhaar": "123456789012"}	APPROVED	2026-05-22 01:47:03.579198
2	1	DRIVING_LICENCE	{"dl_number": "DL1234567890"}	APPROVED	2026-05-22 01:47:03.579198
3	2	AADHAAR	{"name": "Amit Patel", "aadhaar": "123456789013"}	APPROVED	2026-06-01 01:47:03.579198
4	2	DRIVING_LICENCE	{"dl_number": "DL1234567891"}	APPROVED	2026-06-01 01:47:03.579198
5	3	AADHAAR	{"name": "Sunita Devi", "aadhaar": "123456789014"}	APPROVED	2026-06-11 01:47:03.579198
6	3	DRIVING_LICENCE	{"dl_number": "DL1234567892"}	APPROVED	2026-06-11 01:47:03.579198
9	7	AADHAAR	{"name": "Neha Joshi", "aadhaar": "123456789018"}	PENDING	2026-09-05 01:47:03.579198
10	1	AADHAAR	{"name": "Rajesh Kumar", "aadhaar": "123456789012"}	APPROVED	2026-05-22 01:47:33.017309
11	1	DRIVING_LICENCE	{"dl_number": "DL1234567890"}	APPROVED	2026-05-22 01:47:33.017309
12	2	AADHAAR	{"name": "Amit Patel", "aadhaar": "123456789013"}	APPROVED	2026-06-01 01:47:33.017309
13	2	DRIVING_LICENCE	{"dl_number": "DL1234567891"}	APPROVED	2026-06-01 01:47:33.017309
14	3	AADHAAR	{"name": "Sunita Devi", "aadhaar": "123456789014"}	APPROVED	2026-06-11 01:47:33.017309
15	3	DRIVING_LICENCE	{"dl_number": "DL1234567892"}	APPROVED	2026-06-11 01:47:33.017309
18	7	AADHAAR	{"name": "Neha Joshi", "aadhaar": "123456789018"}	PENDING	2026-09-05 01:47:33.017309
19	1	AADHAAR	{"name": "Rajesh Kumar", "aadhaar": "123456789012"}	APPROVED	2026-05-22 01:47:46.867553
20	1	DRIVING_LICENCE	{"dl_number": "DL1234567890"}	APPROVED	2026-05-22 01:47:46.867553
21	2	AADHAAR	{"name": "Amit Patel", "aadhaar": "123456789013"}	APPROVED	2026-06-01 01:47:46.867553
22	2	DRIVING_LICENCE	{"dl_number": "DL1234567891"}	APPROVED	2026-06-01 01:47:46.867553
23	3	AADHAAR	{"name": "Sunita Devi", "aadhaar": "123456789014"}	APPROVED	2026-06-11 01:47:46.867553
24	3	DRIVING_LICENCE	{"dl_number": "DL1234567892"}	APPROVED	2026-06-11 01:47:46.867553
27	7	AADHAAR	{"name": "Neha Joshi", "aadhaar": "123456789018"}	PENDING	2026-09-05 01:47:46.867553
28	1	AADHAAR	{"name": "Rajesh Kumar", "aadhaar": "123456789012"}	APPROVED	2026-05-22 01:47:57.333309
29	1	DRIVING_LICENCE	{"dl_number": "DL1234567890"}	APPROVED	2026-05-22 01:47:57.333309
30	2	AADHAAR	{"name": "Amit Patel", "aadhaar": "123456789013"}	APPROVED	2026-06-01 01:47:57.333309
31	2	DRIVING_LICENCE	{"dl_number": "DL1234567891"}	APPROVED	2026-06-01 01:47:57.333309
32	3	AADHAAR	{"name": "Sunita Devi", "aadhaar": "123456789014"}	APPROVED	2026-06-11 01:47:57.333309
33	3	DRIVING_LICENCE	{"dl_number": "DL1234567892"}	APPROVED	2026-06-11 01:47:57.333309
36	7	AADHAAR	{"name": "Neha Joshi", "aadhaar": "123456789018"}	PENDING	2026-09-05 01:47:57.333309
7	6	AADHAAR	{"name": "Karan Verma", "aadhaar": "123456789017"}	APPROVED	2026-09-09 18:20:46.764502
8	6	DRIVING_LICENCE	{"dl_number": "DL1234567895"}	APPROVED	2026-09-09 18:20:46.764502
16	6	AADHAAR	{"name": "Karan Verma", "aadhaar": "123456789017"}	APPROVED	2026-09-09 18:20:46.764502
17	6	DRIVING_LICENCE	{"dl_number": "DL1234567895"}	APPROVED	2026-09-09 18:20:46.764502
25	6	AADHAAR	{"name": "Karan Verma", "aadhaar": "123456789017"}	APPROVED	2026-09-09 18:20:46.764502
26	6	DRIVING_LICENCE	{"dl_number": "DL1234567895"}	APPROVED	2026-09-09 18:20:46.764502
34	6	AADHAAR	{"name": "Karan Verma", "aadhaar": "123456789017"}	APPROVED	2026-09-09 18:20:46.764502
35	6	DRIVING_LICENCE	{"dl_number": "DL1234567895"}	APPROVED	2026-09-09 18:20:46.764502
\.


--
-- Data for Name: driver_locations; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.driver_locations (driver_id, latitude, longitude, updated_at) FROM stdin;
1	14.46330000	75.92370000	2026-09-09 01:45:57.333309
2	14.46730000	75.92870000	2026-09-09 01:46:57.333309
3	14.46930000	75.93070000	2026-09-09 01:44:57.333309
4	14.47130000	75.93270000	2026-09-09 01:37:57.333309
5	14.46530000	75.92570000	2026-09-09 01:32:57.333309
\.


--
-- Data for Name: driver_ratings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.driver_ratings (id, driver_id, customer_id, ride_id, rating, feedback, created_at) FROM stdin;
\.


--
-- Data for Name: driver_subscriptions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.driver_subscriptions (id, driver_id, vehicle_type, plan_type, price, start_date, expiry_date, status, payment_method, auto_renew, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: driver_telemetry; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.driver_telemetry (id, driver_id, ride_id, battery, speed, gps_accuracy, heading, network_type, signal_strength, lat, lng, created_at) FROM stdin;
\.


--
-- Data for Name: driver_wallet_transactions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.driver_wallet_transactions (id, wallet_id, driver_id, type, amount, balance_after, method, status, reference, description, created_at) FROM stdin;
app_wallet_opening_1	1	1	earning	15000	2500	app	completed	wallet_1	Synced opening balance from mobile app	2026-09-09 01:49:56.452
app_wallet_opening_2	2	2	earning	22000	3200	app	completed	wallet_2	Synced opening balance from mobile app	2026-09-09 01:49:56.452
app_wallet_opening_3	3	3	earning	8500	1800	app	completed	wallet_3	Synced opening balance from mobile app	2026-09-09 01:49:56.452
app_wallet_opening_4	4	4	earning	18000	2900	app	completed	wallet_4	Synced opening balance from mobile app	2026-09-09 01:49:56.452
app_wallet_opening_5	5	5	earning	12000	2100	app	completed	wallet_5	Synced opening balance from mobile app	2026-09-09 01:49:56.452
\.


--
-- Data for Name: driver_wallets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.driver_wallets (wallet_id, driver_id, balance, total_earnings, last_settled_at) FROM stdin;
1	1	2500.00	15000.00	2026-09-02 01:47:03.579198
2	2	3200.00	22000.00	2026-09-02 01:47:03.579198
3	3	1800.00	8500.00	2026-09-02 01:47:03.579198
4	4	2900.00	18000.00	2026-09-02 01:47:03.579198
5	5	2100.00	12000.00	2026-09-02 01:47:03.579198
6	6	0.00	0.00	\N
\.


--
-- Data for Name: drivers; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.drivers (id, full_name, phone, email, gender, dob, aadhaar_number, driving_licence_number, rc_number, profile_photo_url, is_verified, rating, is_active, vehicle_type, fcm_token, is_online, created_at) FROM stdin;
1	Rajesh Kumar	9876543211	rajesh.driver@torkk.com	Male	1990-05-15	123456789012	DL1234567890	RC1234567890	https://api.dicebear.com/7.x/avataaars/svg?seed=Rajesh	t	4.8	t	cab	\N	t	2026-05-12 01:47:03.579198
2	Amit Patel	9876543212	amit.driver@torkk.com	Male	1988-08-22	123456789013	DL1234567891	RC1234567891	https://api.dicebear.com/7.x/avataaars/svg?seed=Amit	t	4.9	t	cab	\N	t	2026-05-22 01:47:03.579198
3	Sunita Devi	9876543213	sunita.driver@torkk.com	Female	1992-03-10	123456789014	DL1234567892	RC1234567892	https://api.dicebear.com/7.x/avataaars/svg?seed=Sunita	t	5.0	t	auto	\N	t	2026-06-01 01:47:03.579198
4	Mohammed Ali	9876543214	ali.driver@torkk.com	Male	1985-12-05	123456789015	DL1234567893	RC1234567893	https://api.dicebear.com/7.x/avataaars/svg?seed=Ali	t	4.7	t	auto	\N	f	2026-06-11 01:47:03.579198
5	Lakshmi Naidu	9876543215	lakshmi.driver@torkk.com	Female	1995-07-18	123456789016	DL1234567894	RC1234567894	https://api.dicebear.com/7.x/avataaars/svg?seed=Lakshmi	t	4.9	t	bike	\N	f	2026-06-21 01:47:03.579198
7	Neha Joshi	9876543217	neha.driver@torkk.com	Female	1996-02-14	123456789018	DL1234567896	RC1234567896	https://api.dicebear.com/7.x/avataaars/svg?seed=Neha	f	4.0	t	bike	\N	f	2026-09-04 01:47:03.579198
6	Karan Verma	9876543216	karan.driver@torkk.com	Male	1991-09-09	123456789017	DL1234567895	RC1234567895	https://api.dicebear.com/7.x/avataaars/svg?seed=Karan	t	4.0	t	cab	\N	f	2026-08-30 01:47:03.579198
\.


--
-- Data for Name: emergency_contacts; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.emergency_contacts (id, customer_phone, contact_phone, contact_name, created_at) FROM stdin;
1	8310501036	9876543220	Ramesh Kochar (Father)	2026-09-09 01:47:03.579198
2	8310501036	9876543221	Sunita Kochar (Mother)	2026-09-09 01:47:03.579198
3	9876543210	9876543222	Rajesh Sharma (Husband)	2026-09-09 01:47:03.579198
4	9743446504	9876543223	Kavita Kumar (Sister)	2026-09-09 01:47:03.579198
\.


--
-- Data for Name: fcm_tokens; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.fcm_tokens (id, phone, user_type, fcm_token, updated_at) FROM stdin;
\.


--
-- Data for Name: notification_logs; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notification_logs (id, type, channel, recipient_type, recipient_id, recipient_contact, title, body, metadata, status, sent_at, error, created_at) FROM stdin;
cmtu3jtmd001210sm2t84b22e	verification_approved	in_app	driver	6	\N	Account Verified	Your account has been fully verified. You can now go online and accept rides.	\N	sent	2026-09-09 12:50:46.836	\N	2026-09-09 12:50:46.837
\.


--
-- Data for Name: notification_recipients; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notification_recipients (id, notification_id, recipient_type, recipient_id, status, sent_at, delivered_at, opened_at) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.notifications (id, title, message, type, channel, target_audience, status, scheduled_at, sent_at, total_sent, total_delivered, total_opened, total_failed, created_by_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: otp_storage; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.otp_storage (phone, otp, created_at) FROM stdin;
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.payments (id, transaction_id, ride_id, customer_id, driver_id, type, amount, fee, net_amount, method, status, description, metadata, created_at, updated_at) FROM stdin;
app_payment_1	app_ride_1	1	1	1	ride_payment	120	0	120	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10001	\N	2026-09-09 01:47:03.579	2026-09-13 13:52:54.778
app_payment_13	app_ride_13	13	1	1	ride_payment	120	0	120	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10001	\N	2026-09-09 01:47:33.017	2026-09-13 13:52:54.778
app_payment_2	app_ride_2	2	2	2	ride_payment	45	0	45	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10002	\N	2026-09-09 01:47:03.579	2026-09-13 13:52:54.778
app_payment_14	app_ride_14	14	2	2	ride_payment	45	0	45	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10002	\N	2026-09-09 01:47:33.017	2026-09-13 13:52:54.778
app_payment_3	app_ride_3	3	3	3	ride_payment	55	0	55	cash	completed	Synced from existing mobile app ride; transaction TXN10003	\N	2026-09-09 01:47:03.579	2026-09-13 13:52:54.778
app_payment_15	app_ride_15	15	3	3	ride_payment	55	0	55	cash	completed	Synced from existing mobile app ride; transaction TXN10003	\N	2026-09-09 01:47:33.017	2026-09-13 13:52:54.778
app_payment_4	app_ride_4	4	4	4	ride_payment	150	0	150	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10004	\N	2026-09-09 01:47:03.579	2026-09-13 13:52:54.778
app_payment_16	app_ride_16	16	4	4	ride_payment	150	0	150	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10004	\N	2026-09-09 01:47:33.017	2026-09-13 13:52:54.778
app_payment_5	app_ride_5	5	5	5	ride_payment	80	0	80	cash	completed	Synced from existing mobile app ride; transaction TXN10005	\N	2026-09-09 01:47:03.579	2026-09-13 13:52:54.778
app_payment_17	app_ride_17	17	5	5	ride_payment	80	0	80	cash	completed	Synced from existing mobile app ride; transaction TXN10005	\N	2026-09-09 01:47:33.017	2026-09-13 13:52:54.778
app_payment_6	app_ride_6	6	1	1	ride_payment	95	0	95	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10006	\N	2026-09-09 01:47:03.579	2026-09-13 13:52:54.778
app_payment_7	app_ride_7	7	2	2	ride_payment	40	0	40	cash	completed	Synced from existing mobile app ride; transaction TXN10007	\N	2026-09-09 01:47:03.579	2026-09-13 13:52:54.778
app_payment_43	app_ride_43	43	2	2	ride_payment	40	0	40	cash	completed	Synced from existing mobile app ride; transaction TXN10007	\N	2026-09-09 01:47:57.333	2026-09-13 13:52:54.778
app_payment_25	app_ride_25	25	1	1	ride_payment	120	0	120	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10001	\N	2026-09-09 01:47:46.868	2026-09-13 13:52:54.778
app_payment_37	app_ride_37	37	1	1	ride_payment	120	0	120	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10001	\N	2026-09-09 01:47:57.333	2026-09-13 13:52:54.778
app_payment_26	app_ride_26	26	2	2	ride_payment	45	0	45	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10002	\N	2026-09-09 01:47:46.868	2026-09-13 13:52:54.778
app_payment_38	app_ride_38	38	2	2	ride_payment	45	0	45	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10002	\N	2026-09-09 01:47:57.333	2026-09-13 13:52:54.778
app_payment_27	app_ride_27	27	3	3	ride_payment	55	0	55	cash	completed	Synced from existing mobile app ride; transaction TXN10003	\N	2026-09-09 01:47:46.868	2026-09-13 13:52:54.778
app_payment_28	app_ride_28	28	4	4	ride_payment	150	0	150	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10004	\N	2026-09-09 01:47:46.868	2026-09-13 13:52:54.778
app_payment_29	app_ride_29	29	5	5	ride_payment	80	0	80	cash	completed	Synced from existing mobile app ride; transaction TXN10005	\N	2026-09-09 01:47:46.868	2026-09-13 13:52:54.778
app_payment_18	app_ride_18	18	1	1	ride_payment	95	0	95	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10006	\N	2026-09-09 01:47:33.017	2026-09-13 13:52:54.778
app_payment_30	app_ride_30	30	1	1	ride_payment	95	0	95	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10006	\N	2026-09-09 01:47:46.868	2026-09-13 13:52:54.778
app_payment_19	app_ride_19	19	2	2	ride_payment	40	0	40	cash	completed	Synced from existing mobile app ride; transaction TXN10007	\N	2026-09-09 01:47:33.017	2026-09-13 13:52:54.778
app_payment_31	app_ride_31	31	2	2	ride_payment	40	0	40	cash	completed	Synced from existing mobile app ride; transaction TXN10007	\N	2026-09-09 01:47:46.868	2026-09-13 13:52:54.778
app_payment_39	app_ride_39	39	3	3	ride_payment	55	0	55	cash	completed	Synced from existing mobile app ride; transaction TXN10003	\N	2026-09-09 01:47:57.333	2026-09-13 13:52:54.778
app_payment_40	app_ride_40	40	4	4	ride_payment	150	0	150	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10004	\N	2026-09-09 01:47:57.333	2026-09-13 13:52:54.778
app_payment_41	app_ride_41	41	5	5	ride_payment	80	0	80	cash	completed	Synced from existing mobile app ride; transaction TXN10005	\N	2026-09-09 01:47:57.333	2026-09-13 13:52:54.778
app_payment_42	app_ride_42	42	1	1	ride_payment	95	0	95	upi://pay	completed	Synced from existing mobile app ride; transaction TXN10006	\N	2026-09-09 01:47:57.333	2026-09-13 13:52:54.778
\.


--
-- Data for Name: permissions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.permissions (id, name, description, module, created_at) FROM stdin;
cmtt45hm80000jgsi0m9yu0ur	auth.login	auth.login	auth	2026-09-08 20:19:51.536
cmtt45hmr0001jgsidxa5bic2	customers.read	customers.read	customers	2026-09-08 20:19:51.555
cmtt45hmu0002jgsis44dje1b	customers.update	customers.update	customers	2026-09-08 20:19:51.559
cmtt45hmx0003jgsiqegygdn6	customers.delete	customers.delete	customers	2026-09-08 20:19:51.561
cmtt45hn00004jgsirwnv992t	customers.suspend	customers.suspend	customers	2026-09-08 20:19:51.565
cmtt45hn40005jgsi5tx5rejx	drivers.read	drivers.read	drivers	2026-09-08 20:19:51.568
cmtt45hn80006jgsiquogw2at	drivers.create	drivers.create	drivers	2026-09-08 20:19:51.572
cmtt45hnb0007jgsiw4ib3pul	drivers.update	drivers.update	drivers	2026-09-08 20:19:51.575
cmtt45hnd0008jgsioxc03ecj	drivers.delete	drivers.delete	drivers	2026-09-08 20:19:51.578
cmtt45hng0009jgsijawg534d	drivers.suspend	drivers.suspend	drivers	2026-09-08 20:19:51.58
cmtt45hni000ajgsi5gofr4cm	kyc.read	kyc.read	kyc	2026-09-08 20:19:51.582
cmtt45hnm000bjgsid990l60a	kyc.verify	kyc.verify	kyc	2026-09-08 20:19:51.586
cmtt45hnp000cjgsi9a2bod4v	kyc.reject	kyc.reject	kyc	2026-09-08 20:19:51.589
cmtt45hnr000djgsiazu5xp35	rides.read	rides.read	rides	2026-09-08 20:19:51.592
cmtt45hnt000ejgsi21r7b3yr	rides.create	rides.create	rides	2026-09-08 20:19:51.594
cmtt45hnv000fjgsie9kchlg1	rides.update	rides.update	rides	2026-09-08 20:19:51.596
cmtt45hnx000gjgsint9w1yg4	rides.cancel	rides.cancel	rides	2026-09-08 20:19:51.598
cmtt45ho0000hjgsi3tj0ppdo	payments.read	payments.read	payments	2026-09-08 20:19:51.6
cmtt45ho3000ijgsihyab60e4	payments.refund	payments.refund	payments	2026-09-08 20:19:51.604
cmtt45ho6000jjgsi2hmtidaj	wallet.read	wallet.read	wallet	2026-09-08 20:19:51.607
cmtt45ho9000kjgsimxbwxnct	wallet.topup	wallet.topup	wallet	2026-09-08 20:19:51.609
cmtt45hob000ljgsi7ssh9coj	wallet.withdraw	wallet.withdraw	wallet	2026-09-08 20:19:51.612
cmtt45hod000mjgsit3t98a22	coupons.read	coupons.read	coupons	2026-09-08 20:19:51.614
cmtt45hof000njgsi6qvpvo11	coupons.create	coupons.create	coupons	2026-09-08 20:19:51.616
cmtt45hoj000ojgsi0725obyy	coupons.update	coupons.update	coupons	2026-09-08 20:19:51.62
cmtt45hom000pjgsi3vioohgv	coupons.delete	coupons.delete	coupons	2026-09-08 20:19:51.623
cmtt45hoo000qjgsinv79sxc7	notifications.read	notifications.read	notifications	2026-09-08 20:19:51.625
cmtt45hor000rjgsijh9zl4zi	notifications.create	notifications.create	notifications	2026-09-08 20:19:51.628
cmtt45hou000sjgsik3637ckm	notifications.update	notifications.update	notifications	2026-09-08 20:19:51.631
cmtt45hoy000tjgsijikvydfy	notifications.delete	notifications.delete	notifications	2026-09-08 20:19:51.635
cmtt45hp1000ujgsibhd9ovhc	notifications.send	notifications.send	notifications	2026-09-08 20:19:51.638
cmtt45hp4000vjgsinuba5wel	analytics.read	analytics.read	analytics	2026-09-08 20:19:51.641
cmtt45hp7000wjgsi9p55b7do	support.read	support.read	support	2026-09-08 20:19:51.643
cmtt45hp9000xjgsie9zw2lf2	support.create	support.create	support	2026-09-08 20:19:51.645
cmtt45hpb000yjgsim63bqac1	support.update	support.update	support	2026-09-08 20:19:51.647
cmtt45hpd000zjgsi1fppracp	support.reply	support.reply	support	2026-09-08 20:19:51.649
cmtt45hpg0010jgsi8d5h3tls	support.close	support.close	support	2026-09-08 20:19:51.653
cmtt45hpj0011jgsibceum0vb	tracking.read	tracking.read	tracking	2026-09-08 20:19:51.656
cmtt45hpm0012jgsizpybv8vi	tracking.simulate	tracking.simulate	tracking	2026-09-08 20:19:51.659
cmtt45hpp0013jgsipin9p9m9	admins.read	admins.read	admins	2026-09-08 20:19:51.661
cmtt45hpr0014jgsin16u8d09	admins.create	admins.create	admins	2026-09-08 20:19:51.664
cmtt45hpv0015jgsicr5rsfr6	admins.update	admins.update	admins	2026-09-08 20:19:51.667
cmtt45hpz0016jgsihpjewb3p	admins.delete	admins.delete	admins	2026-09-08 20:19:51.671
cmtt45hq20017jgsivkgyvms4	roles.read	roles.read	roles	2026-09-08 20:19:51.674
cmtt45hq40018jgsiowyiku2f	roles.manage	roles.manage	roles	2026-09-08 20:19:51.677
cmtt45hq70019jgsi0g5bhl3e	logs.read	logs.read	logs	2026-09-08 20:19:51.679
cmtt45hq9001ajgsivsgxayyf	fare.read	fare.read	fare	2026-09-08 20:19:51.681
cmtt45hqc001bjgsikwjrtspi	fare.update	fare.update	fare	2026-09-08 20:19:51.685
cmtt45hqg001cjgsiwh72n0lg	settings.read	settings.read	settings	2026-09-08 20:19:51.688
cmtt45hqj001djgsi2s9kkww2	settings.update	settings.update	settings	2026-09-08 20:19:51.691
cmtt45hql001ejgsioip1e28o	subscriptions.read	subscriptions.read	subscriptions	2026-09-08 20:19:51.693
cmtt45hqn001fjgsi0ml1u8ke	subscriptions.create	subscriptions.create	subscriptions	2026-09-08 20:19:51.696
cmtt45hqq001gjgsik4w1ko02	subscriptions.update	subscriptions.update	subscriptions	2026-09-08 20:19:51.698
cmtt45hqt001hjgsilcv9mz9o	sos.trigger	sos.trigger	sos	2026-09-08 20:19:51.702
cmtt45hqw001ijgsieasspmdk	sos.manage	sos.manage	sos	2026-09-08 20:19:51.705
\.


--
-- Data for Name: platform_settings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.platform_settings (id, key, value, category, label, description, data_type, is_active, created_at, updated_at) FROM stdin;
cmtt45i82005sjgsi7j39sv21	surge_pricing_enabled	false	rides	Surge Pricing	Enable dynamic pricing during peak hours	boolean	t	2026-09-08 20:19:52.322	2026-09-12 14:12:26.333
cmtt45i7n005njgsiwr6u2bfn	date_format	dd/mm/yyyy	general	Date Format	Default date display format for the admin panel	string	t	2026-09-08 20:19:52.307	2026-09-12 14:12:26.336
cmtyct1cc000i115o06dfjb88	platform_address	Connaught Place, Central Delhi, New Delhi	general	Base Operational Address	Headquarters or central dispatch operations address	string	t	2026-09-12 12:20:57.996	2026-09-12 14:12:26.338
cmtt45i7h005ljgsiaon2euj2	platform_city	Delhi NCR	general	Primary City	Default city for operations	string	t	2026-09-08 20:19:52.301	2026-09-12 14:12:26.34
cmtt45i7a005jjgsiriovbd83	platform_email	support@torkk.com	general	Support Email	Public support contact email	string	t	2026-09-08 20:19:52.295	2026-09-12 14:12:26.342
cmtyct1ci000j115oyq66exl8	platform_latitude	28.6139	general	Operational Center Latitude	Default map center latitude for operations and Live Rides fallback	number	t	2026-09-12 12:20:58.003	2026-09-12 14:12:26.345
cmtyct1cl000k115o1ryl80sd	platform_longitude	77.209	general	Operational Center Longitude	Default map center longitude for operations and Live Rides fallback	number	t	2026-09-12 12:20:58.006	2026-09-12 14:12:26.348
cmtwxkhpm0000g4gowe8b4scc	subscription_plans	[{"vehicleType":"bike","planType":"daily","price":35,"label":"Bike - Daily","status":"active","updatedAt":"2026-09-11T12:26:38.887Z"},{"vehicleType":"bike","planType":"weekly","price":99,"label":"Bike - Weekly","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"bike","planType":"monthly","price":249,"label":"Bike - Monthly","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"auto","planType":"daily","price":49,"label":"Auto - Daily","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"auto","planType":"weekly","price":149,"label":"Auto - Weekly","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"auto","planType":"monthly","price":329,"label":"Auto - Monthly","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"cab_ev","planType":"daily","price":89,"label":"Cab EV - Daily","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"cab_ev","planType":"weekly","price":249,"label":"Cab EV - Weekly","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"cab_ev","planType":"monthly","price":579,"label":"Cab EV - Monthly","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"cab","planType":"daily","price":129,"label":"Cab - Daily","status":"active","updatedAt":"2026-09-11T12:31:14.811Z"},{"vehicleType":"cab","planType":"weekly","price":329,"label":"Cab - Weekly","status":"active","updatedAt":"2026-09-11T12:31:14.811Z"},{"vehicleType":"cab","planType":"monthly","price":749,"label":"Cab - Monthly","status":"active","updatedAt":"2026-09-11T12:31:14.811Z"},{"vehicleType":"cab_xl","planType":"daily","price":149,"label":"XL - Daily","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"cab_xl","planType":"weekly","price":499,"label":"XL - Weekly","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"},{"vehicleType":"cab_xl","planType":"monthly","price":999,"label":"XL - Monthly","status":"active","updatedAt":"2026-09-11T12:26:38.888Z"}]	subscriptions	Subscription Plans	\N	json	t	2026-09-11 12:26:38.89	2026-09-12 14:12:26.38
cmtt45i71005ijgsiicovci2z	platform_name	Torkk	general	Platform Name	Display name of the platform	string	t	2026-09-08 20:19:52.285	2026-09-12 14:12:26.354
cmtt45i7d005kjgsii1shvt7m	platform_phone	+91 80 4567 8900	general	Support Phone	Public support contact phone	string	t	2026-09-08 20:19:52.297	2026-09-12 14:12:26.356
cmtt45i7k005mjgsiakvo2rbo	time_format	12h	general	Time Format	Default time display format for the admin panel	string	t	2026-09-08 20:19:52.304	2026-09-12 14:12:26.358
cmtt45i8n005zjgsi29xm98u6	driver_approval_required	true	system	Driver Approval Required	New drivers need admin approval before going online	boolean	t	2026-09-08 20:19:52.344	2026-09-12 14:12:26.361
cmtt45i8l005yjgsijbx2l9lc	force_update_version		system	Force Update Version	Minimum app version required (empty = disabled)	string	t	2026-09-08 20:19:52.341	2026-09-12 14:12:26.364
cmtt45i8i005xjgsisi5o9753	maintenance_message	We are currently undergoing scheduled maintenance. Please try again later.	system	Maintenance Message	Message shown to users during maintenance	string	t	2026-09-08 20:19:52.338	2026-09-12 14:12:26.367
cmtt45i7z005rjgsijepd94kh	auto_assign_drivers	true	rides	Auto-Assign Drivers	Automatically assign nearest driver to ride requests	boolean	t	2026-09-08 20:19:52.319	2026-09-12 14:12:26.321
cmtt45i7v005qjgsipfdwhu2p	max_ride_distance_km	100	rides	Max Ride Distance (km)	Maximum allowed ride distance	number	t	2026-09-08 20:19:52.315	2026-09-12 14:12:26.325
cmtt45i7s005pjgsipvo1j629	min_fare	50	rides	Minimum Fare (₹)	Minimum ride fare charged to customers	number	t	2026-09-08 20:19:52.312	2026-09-12 14:12:26.328
cmtt45i7q005ojgsi8qq6192j	platform_fee_percent	20	rides	Platform Fee (%)	Percentage commission on each ride	number	t	2026-09-08 20:19:52.31	2026-09-12 14:12:26.33
cmtt45i8e005wjgsijbzeoe0m	maintenance_mode	false	system	Maintenance Mode	Pause all ride operations for maintenance	boolean	t	2026-09-08 20:19:52.334	2026-09-12 14:12:26.37
cmtt45i8a005vjgsi6rjzwrc9	driver_payout_schedule	weekly	wallet	Driver Payout Schedule	How often driver earnings are paid out	string	t	2026-09-08 20:19:52.331	2026-09-12 14:12:26.372
cmtt45i85005tjgsikwbytgir	driver_withdrawal_min	500	wallet	Min Driver Withdrawal (₹)	Minimum amount a driver can withdraw	number	t	2026-09-08 20:19:52.325	2026-09-12 14:12:26.375
cmtt45i88005ujgsibsth2ptf	wallet_topup_max	10000	wallet	Max Wallet Top-Up (₹)	Maximum single wallet top-up amount	number	t	2026-09-08 20:19:52.328	2026-09-12 14:12:26.377
\.


--
-- Data for Name: refresh_tokens; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.refresh_tokens (id, jti, admin_id, ip, user_agent, expires_at, revoked_at, created_at) FROM stdin;
cmtt4q8rt000xmcfmzd49ez5q	be2c3aba-27d3-44bf-bc82-e4031e436ead	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-15 20:35:59.847	\N	2026-09-08 20:35:59.848
cmtt5qsb2000x6lq0ogex7dqo	8d685ca4-b229-42ae-a0e9-5ba2057172be	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT; Windows NT 10.0; en-IN) WindowsPowerShell/5.1.26100.9278	2026-09-15 21:04:24.781	\N	2026-09-08 21:04:24.782
cmtt5wwl900116lq0ncjmz8n3	01bd590a-d7a3-4167-bdd9-acedd61e003b	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-15 21:09:10.268	2026-09-08 21:11:08.255	2026-09-08 21:09:10.269
cmtt607oo00176lq0lg9ssam1	a8f30507-6c02-4f33-846f-56fc9150a0b2	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-15 21:11:44.615	\N	2026-09-08 21:11:44.616
cmtu2t154000x10smj0qjpddb	a50577c6-a5d3-4475-99d5-feaec9ab3395	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 12:29:56.871	2026-09-09 12:45:16.789	2026-09-09 12:29:56.872
cmtu3cqyv001110sm0cltdv46	4cb6e2d0-ab48-4f79-9207-04cb138bf0fb	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 12:45:16.806	2026-09-09 14:01:21.852	2026-09-09 12:45:16.807
cmtu62lfn001410smfhkt2vyn	e17db289-6378-4adc-820e-6c1b48488c4b	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 14:01:21.92	2026-09-09 14:01:22.384	2026-09-09 14:01:21.924
cmtu62lt0001610smxl5su05w	21536625-6a21-43de-9735-149c9d664f7d	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 14:01:22.403	2026-09-09 14:16:22.586	2026-09-09 14:01:22.405
cmtu6lwek001810smp2spy13k	9716af27-b7d6-447a-afe2-97ffbff4bd62	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 14:16:22.602	2026-09-09 14:32:06.074	2026-09-09 14:16:22.604
cmtu764ej000xty366ea75ybc	b68dd9b3-b430-4e12-9124-1986f07cffe6	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 14:32:06.09	\N	2026-09-09 14:32:06.091
cmtu7cqeg000xlegrn79neytt	be97e92b-8c8b-41c0-9e7e-1824c491592f	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 14:37:14.535	2026-09-09 15:20:45.851	2026-09-09 14:37:14.537
cmtu8wpcf0011legr5r83wgo2	a6c2a920-d385-4f7b-b48b-0eb2783f54d8	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 15:20:45.901	\N	2026-09-09 15:20:45.903
cmtubjig10013legrsw5zudch	52887823-ca47-4eec-a447-8fa024f50f26	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-16 16:34:29.28	2026-09-09 16:34:41.116	2026-09-09 16:34:29.281
cmtv5gw40000x123zuu7j6pd8	b949d981-58d0-4f0c-ba2e-f5e519d39761	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 06:32:15.502	2026-09-10 07:02:10.092	2026-09-10 06:32:15.504
cmtv6jcut0011123zsc7ljm1d	f45e20d8-000c-4949-907e-86085096ea31	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 07:02:10.132	\N	2026-09-10 07:02:10.134
cmtvh60xa000xm8rd700ipcqc	6d6abf17-a2c2-41f9-859a-5448fae362c2	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 11:59:43.917	2026-09-10 12:14:53.733	2026-09-10 11:59:43.918
cmtvhpiyq0011m8rde50lxlri	be334313-adb8-4daa-abbe-4c98f09ae3fb	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 12:14:53.762	2026-09-10 12:29:53.699	2026-09-10 12:14:53.763
cmtvi8tda0013m8rd8dxwibnh	78b8c163-98d4-4d34-b5fd-69787da4e1b7	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 12:29:53.71	2026-09-10 12:58:34.725	2026-09-10 12:29:53.711
cmtvj9pcm0015m8rdpb5m53mx	661caf1a-b875-4be9-921b-130458a0c459	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 12:58:34.773	\N	2026-09-10 12:58:34.774
cmtvnl6ny0017m8rdrn1rli5a	cbc5a1c9-ac89-4e7e-97f9-4a753b6c8835	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 14:59:28.892	2026-09-10 15:14:41.355	2026-09-10 14:59:28.894
cmtvo4qql001dm8rdhrr9lbxx	22e06287-8576-4b9e-99ec-f2038e08260f	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 15:14:41.379	2026-09-10 15:18:14.392	2026-09-10 15:14:41.374
cmtvoi9qv001hm8rdtrlt2x41	d8db29bc-396d-4334-b054-9d871514692f	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 15:25:12.534	\N	2026-09-10 15:25:12.535
cmtvphvga000xl5fasggoe5n5	e9f23220-7aa9-4613-9a8a-df049f693112	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 15:52:53.625	2026-09-10 17:05:47.262	2026-09-10 15:52:53.626
cmtvs3m7h0011l5faqj4jetgc	cd58e917-c6a9-4518-a333-9bf5fe3df7a8	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-17 17:05:47.306	\N	2026-09-10 17:05:47.31
cmtwhb4yc000xi46f6849mn5s	585e78f6-aef6-4c65-b1b3-4422bd457ec2	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 04:51:28.595	2026-09-11 05:06:54.385	2026-09-11 04:51:28.596
cmtwhuzbm0015i46f8pu23l4q	118a9058-49e5-4ab4-b76c-a9382a96439d	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 05:06:54.417	2026-09-11 05:22:23.95	2026-09-11 05:06:54.419
cmtwiex900017i46fgerarkrk	397e74a2-4177-432c-bb1f-96ea3f5a598e	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 05:22:24.847	2026-09-11 05:38:23.927	2026-09-11 05:22:24.852
cmtwizhas0019i46flemr0qyu	34984eb2-950c-4f29-b945-3d4db4df52c9	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 05:38:23.954	2026-09-11 06:27:37.245	2026-09-11 05:38:23.956
cmtwkqs4b001bi46f8pq3a3yy	b0884f79-a3a5-4a76-93f2-f5232f926fe9	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 06:27:37.305	\N	2026-09-11 06:27:37.307
cmtwl3p2o000xhaujytk52107	f8f04b38-9e57-4370-9f0f-619fece5cf32	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 06:37:39.887	2026-09-11 06:53:35.926	2026-09-11 06:37:39.889
cmty1kptz001djv1blowgqjvm	a7968845-a396-40db-a360-8852aca0dfaa	cmtt45i5h0053jgsiqehqdjjb	::1	\N	2026-09-19 07:06:34.053	\N	2026-09-12 07:06:34.056
cmty8bwlh001jw5ym0osznruu	66e12b7d-067a-47f8-8775-6885e1e36fda	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 10:15:40.229	\N	2026-09-12 10:15:40.23
cmty8dipf001nw5ym0n59rmuk	703847dc-0a7d-42ac-bc75-69d325abc86a	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 10:16:55.538	\N	2026-09-12 10:16:55.539
cmtwlo6rz0011hauj3sm98vrj	fb7f8379-2682-43eb-8fd0-4751668819e4	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 06:53:35.951	2026-09-11 07:10:29.128	2026-09-11 06:53:35.952
cmtwm9wkj0013hauj9isfcrmj	f73334e3-41eb-4f4d-852d-5ce7c774744b	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 07:10:29.154	\N	2026-09-11 07:10:29.156
cmtwpr7ew000xsf2skoat3l4l	2529c4f9-8419-4ea1-a728-268f56a1c71f	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 08:47:55.205	2026-09-11 10:25:09.78	2026-09-11 08:47:55.208
cmtwt89ff0011sf2ssbcrt1e7	3e932a92-5bce-496a-9c5f-40a539ef4901	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 10:25:09.818	\N	2026-09-11 10:25:09.819
cmtwtddvl0013sf2sutwxqnjx	335e7d55-4194-4345-a6da-d0acd16dc456	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 10:29:08.864	2026-09-11 10:44:11.999	2026-09-11 10:29:08.865
cmtwtwqro0017sf2snlhdhzgc	ca2ed1bc-079d-434c-ba81-6ac3ee4f4742	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 10:44:12.034	\N	2026-09-11 10:44:12.036
cmtwvgvwk000xrzr7fi421s1k	35e4949d-46dc-45e6-98ce-3395b93496e6	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 11:27:51.426	2026-09-11 11:43:09.993	2026-09-11 11:27:51.428
cmtww0kp9001d11iwu0g62s3m	394cbb67-e670-49e1-a41a-e2fbdf9854b7	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 11:43:10.028	2026-09-11 11:58:55.865	2026-09-11 11:43:10.03
cmtwwkujj000xujue26e26cn4	9337c21a-965a-42df-aa4b-ee304308d393	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 11:58:55.902	\N	2026-09-11 11:58:55.903
cmtwx071g000xh35o4m1s5ylj	dbf5a297-c376-41c9-8a74-a8e88fee945d	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 12:10:51.938	\N	2026-09-11 12:10:51.94
cmtwxm3xu000xaothdcse074v	a099f27c-eb8b-40a0-a7dd-9b2e265565e9	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 12:27:54.353	2026-09-11 12:57:57.664	2026-09-11 12:27:54.354
cmtwyorf70017aoth0jwirbho	eeebea22-0b76-4cb4-8ab8-68dfa3b5fecc	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 12:57:57.714	2026-09-11 13:12:59.664	2026-09-11 12:57:57.715
cmtwz83e2000x4wuhs2fxxhoe	a66ea3fe-148a-44f6-97ce-6b4bb6ca8583	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 13:12:59.689	2026-09-11 13:27:59.73	2026-09-11 13:12:59.69
cmtwzrdwa000x9lwbidm9fq6i	34edc66d-6f26-4ca1-8d28-5c3f07cd0b60	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 13:27:59.768	2026-09-11 13:39:21.922	2026-09-11 13:27:59.77
cmtx0799v00119lwbn1knuxem	0fd3f26d-60f9-4840-b4a7-12420b080ba0	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 13:40:20.274	2026-09-11 13:46:55.113	2026-09-11 13:40:20.275
cmtx0g1ax000zoyyyzbkhjqx7	66dc37fb-4028-4128-aade-f5e32c72a34e	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 13:47:09.847	2026-09-11 14:02:47.737	2026-09-11 13:47:09.849
cmtx104zy0013oyyyzicq53ck	edde7178-e7ff-4c89-9185-f4ae076d2c5c	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 14:02:47.757	2026-09-11 14:17:47.8	2026-09-11 14:02:47.758
cmtx1jfi10015oyyykxdzwia3	843512fd-757e-41bc-a4c3-409771ea7763	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 14:17:47.831	2026-09-11 14:32:47.837	2026-09-11 14:17:47.833
cmtx22pyz0017oyyy63snwep2	c78d1451-2fa9-4bf2-a08b-b02b9cb2bbd7	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 14:32:47.866	2026-09-11 14:47:47.869	2026-09-11 14:32:47.867
cmtx2m0fy0019oyyyppdywn71	cfcf4786-6c00-42ee-8c38-c923d6e896ee	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 14:47:47.901	2026-09-11 15:02:47.89	2026-09-11 14:47:47.902
cmtx35awg001boyyynzn5yqou	ea31dbee-7197-47b5-a40b-166a544fc28a	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 15:02:47.919	2026-09-11 15:17:47.909	2026-09-11 15:02:47.92
cmtx3old6001doyyyl8jhjghy	a5d087c5-c6c1-40cb-b74d-19142eb4b438	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 15:17:47.945	2026-09-11 17:04:14.854	2026-09-11 15:17:47.946
cmtx7hhkc001foyyynt8u5mbi	e3d23125-ca6a-4476-81c0-8254667b97bf	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-18 17:04:14.891	\N	2026-09-11 17:04:14.893
cmtxwwx3b000x10t4p73ysr0j	97c991ed-c5d1-46eb-8350-99cbb4b7ed9a	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 04:56:05.253	2026-09-12 05:54:42.172	2026-09-12 04:56:05.254
cmtxz0at0000x6ehb0zo18je5	94c73907-4a3a-4264-837d-deab6353e4d4	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 05:54:42.226	2026-09-12 06:22:21.525	2026-09-12 05:54:42.228
cmtxzzv5d000xsa65juoaf9v1	0d913fc3-35d7-45ba-a969-d36585f5bb09	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 06:22:21.552	2026-09-12 06:23:28.123	2026-09-12 06:22:21.554
cmty01woy000zb7g2l3n01y6o	910761a8-2483-438c-a7ba-48b282f828cc	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 06:23:56.865	2026-09-12 06:38:58.703	2026-09-12 06:23:56.867
cmty0l8kt000xjv1bf8foj18q	8912464e-e6f0-49ed-b9f2-ca0cf72315fa	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 06:38:58.732	2026-09-12 06:54:09.317	2026-09-12 06:38:58.734
cmty14r7s0017jv1btjtd5kfn	cd350281-7eb7-4ba6-b12d-3fe3d246a37f	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 06:54:09.351	\N	2026-09-12 06:54:09.353
cmty1ipzj0019jv1b90trs6ga	ae329914-5bb7-4d76-828e-1b4f4385cd2d	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 07:05:00.941	2026-09-12 07:20:04.34	2026-09-12 07:05:00.943
cmty2232x000xh2hpvndj31uj	ee7735ae-49c1-4194-b87e-0e659d1a2780	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 07:20:04.376	\N	2026-09-12 07:20:04.378
cmty2ihy6000xhquz7g0sc09j	c572313f-0ddd-40c8-9548-a2db1d28f76c	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 07:32:50.141	2026-09-12 07:35:39.206	2026-09-12 07:32:50.143
cmty2miqf0013hquz60oq8k45	f6061a37-d1ff-4f34-ab4b-ba38563100bc	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 07:35:57.783	2026-09-12 07:37:44.925	2026-09-12 07:35:57.784
cmty2p5ty0019hquzw952pa5v	e3998ae8-306c-4ee5-8f74-f41f3f1338e8	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 07:38:01.029	2026-09-12 07:53:01.095	2026-09-12 07:38:01.031
cmty38gc8001dhquzbkfw7tiu	e38f7f7e-10d2-4181-ada6-af4bfdc760f2	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 07:53:01.111	2026-09-12 08:32:33.831	2026-09-12 07:53:01.112
cmty4nb7h001fhquzw3qirzy9	d90a8880-1521-432a-be86-c1e5258bd53a	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 08:32:33.916	2026-09-12 08:32:34.346	2026-09-12 08:32:33.917
cmty4nbke001hhquzlkalmjq1	6dedb632-cd56-407d-8bcb-65e17a3077c1	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 08:32:34.381	2026-09-12 08:47:41.113	2026-09-12 08:32:34.382
cmty5dq5a000x4zug9foh5ipq	cd923f60-9328-4122-8d0a-2ed44850290c	cmtt45i5h0053jgsiqehqdjjb	::ffff:127.0.0.1	node	2026-09-19 08:53:06.332	\N	2026-09-12 08:53:06.334
cmty5dsvu00114zug4dts41em	00032d7b-829a-46a6-ac8d-51ff70ed3adf	cmtt45i5h0053jgsiqehqdjjb	::ffff:127.0.0.1	node	2026-09-19 08:53:09.881	\N	2026-09-12 08:53:09.883
cmty5f7xo00154zugj7oazudq	8aa1aa46-cb1e-4970-bd72-9de3881c1046	cmtt45i5h0053jgsiqehqdjjb	::ffff:127.0.0.1	node	2026-09-19 08:54:16.043	\N	2026-09-12 08:54:16.044
cmty5fk5v00194zugarn9izzb	a3981fbb-bb20-46e4-a50b-acd8d02c5122	cmtt45i5h0053jgsiqehqdjjb	::ffff:127.0.0.1	node	2026-09-19 08:54:31.889	\N	2026-09-12 08:54:31.891
cmty5i5uy001d4zugd7jyizw2	083f3d8d-9541-49df-a86a-34dd25336d23	cmtt45i5h0053jgsiqehqdjjb	::ffff:127.0.0.1	node	2026-09-19 08:56:33.32	\N	2026-09-12 08:56:33.322
cmty5k9ey000xha7eluffu8x3	0a0df858-34aa-4018-8737-530f58d8203f	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 08:58:11.241	\N	2026-09-12 08:58:11.243
cmty5lt670011ha7e29vomdbw	5a87e991-75a5-450e-8684-79ad75149f1e	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 08:59:23.502	\N	2026-09-12 08:59:23.503
cmty56r7v000xnghvf65c6qyg	0490ec9f-ee56-4852-bc0e-fce483e96fcf	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 08:47:41.131	2026-09-12 09:02:48.856	2026-09-12 08:47:41.132
cmty5q7n90015ha7eiq7m5xoz	118daf06-4247-404c-84cb-2dabea7ca914	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 09:02:48.883	2026-09-12 09:26:22.853	2026-09-12 09:02:48.885
cmty6wqam000x3hn1y3nk3q8k	94282210-ac5f-485d-8486-e28e771c3fa7	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 09:35:52.605	\N	2026-09-12 09:35:52.607
cmty6kip60017ha7e9vx6mjmv	4744d10b-1893-4e95-9c2c-1a68a1143be6	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 09:26:22.889	2026-09-12 09:41:32.843	2026-09-12 09:26:22.891
cmty740uj00113hn1aa7rwk47	f5592ee2-1ee0-4c87-b08e-1d431dde65fa	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 09:41:32.875	2026-09-12 09:56:34.95	2026-09-12 09:41:32.876
cmty86fw2000xw5ymccu70zr5	339f19f2-e4b8-4192-a2a8-291a88d990f3	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 10:11:25.297	\N	2026-09-12 10:11:25.299
cmty7ncwl00133hn1vjrj80e0	0ad011a6-15d0-4f27-b1cc-0f279e477833	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 09:56:34.964	2026-09-12 10:11:45.22	2026-09-12 09:56:34.965
cmty87b660013w5ymduru2x3t	ed005081-adf0-41a4-b308-2d4d14944f7c	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 10:12:05.838	\N	2026-09-12 10:12:05.839
cmty89ccn0017w5yma40z6wu0	00d71f9f-4998-4ee9-9a72-7ca6b0c8c3d5	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 10:13:40.678	\N	2026-09-12 10:13:40.68
cmty8a21e001bw5ymfmndxeno	ac267493-1f58-4a82-97c9-369475319f30	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 10:14:13.968	\N	2026-09-12 10:14:13.97
cmty8ayps001fw5ymbf5hoakg	3785a6b8-f432-471c-bb2d-adfa4475b32a	cmtt45i5h0053jgsiqehqdjjb	::1	node	2026-09-19 10:14:56.319	\N	2026-09-12 10:14:56.32
cmty86v9y0011w5ymzchgfc9e	effc09e8-7ade-4423-bd09-f7c76addddde	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 10:11:45.237	2026-09-12 10:26:45.543	2026-09-12 10:11:45.238
cmty8q5yz001rw5ymbw0s3qfs	bc5f8b92-a6e8-433b-b372-9df2fe8c4d7a	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 10:26:45.562	2026-09-12 10:41:52.24	2026-09-12 10:26:45.563
cmty99llt000zrtog63fcrhoy	a029a1cc-7382-4566-af69-57edfca27b3b	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 10:41:52.287	2026-09-12 10:56:53.803	2026-09-12 10:41:52.289
cmty9sx8h0011rtogmv68h13j	4ea653c7-94e1-4866-82dd-a80a2caf7168	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 10:56:53.824	2026-09-12 11:12:17.854	2026-09-12 10:56:53.825
cmtyacq8t0013rtog603m0fm0	78183757-fcba-4d79-bd43-3ca147034c57	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 11:12:17.884	2026-09-12 11:27:17.81	2026-09-12 11:12:17.885
cmtyaw0nk001jrtog079zd8j1	2b3d8226-0314-4a11-a578-0e0681122c0e	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 11:27:17.839	2026-09-12 11:42:17.859	2026-09-12 11:27:17.841
cmtybfb4j001lrtogbrypwkpq	2327e150-05e4-4e2b-8cbc-72727b007b35	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 11:42:17.874	2026-09-12 11:57:17.872	2026-09-12 11:42:17.876
cmtybylkt001nrtogoj29hxco	38e59c48-9666-44b3-9d84-abe88916f476	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 11:57:17.884	2026-09-12 12:12:17.484	2026-09-12 11:57:17.885
cmtychvqp001prtoguotoaffe	b83cba73-ea8c-4dd5-bafc-db9f20af2afb	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 12:12:17.52	2026-09-12 12:27:28.069	2026-09-12 12:12:17.522
cmtyd1ecz0010hysrmuo58nd0	3d595c2d-b8d9-49fd-9e64-c25d58157b11	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 12:27:28.115	\N	2026-09-12 12:27:28.116
cmtyd2i9z0010cntgtz16fb5q	5c63e29c-db73-4cb8-af20-94f6adea22b9	cmtt45i5h0053jgsiqehqdjjb	::ffff:127.0.0.1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 12:28:19.847	2026-09-12 12:40:31.462	2026-09-12 12:28:19.848
cmtydijkj0012f3hqxpg7fhnq	af158e80-37c7-4e07-b50c-f58510554ff9	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 12:40:48.018	2026-09-12 12:56:17.925	2026-09-12 12:40:48.019
cmtye2h460032axnj82y211x9	792d89ae-a7ee-461c-9348-50d184f1717d	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 12:56:17.957	2026-09-12 13:11:17.852	2026-09-12 12:56:17.959
cmtyelri0001o16jhqmaiv9cu	a964652c-b718-4fd5-ac5f-431242286436	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 13:11:17.879	2026-09-12 13:26:23.794	2026-09-12 13:11:17.88
cmtyf56j0001q16jh4ns2zvq3	30ed93b3-c29c-4c7a-9847-28b46fdddc84	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 13:26:23.819	2026-09-12 13:42:08.665	2026-09-12 13:26:23.82
cmtyfpfl90010mo8tc8ln6iaj	8facc10d-55e6-4fc4-a3a5-7d7e161f8d01	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 13:42:08.684	2026-09-12 13:57:14.82	2026-09-12 13:42:08.686
cmtyg8us5001056fsu9ke99lo	f71ab045-6c24-4355-a630-109937a7852a	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 13:57:14.837	2026-09-12 14:12:16.356	2026-09-12 13:57:14.838
cmtygs6eu0012mkn7d0r64jtq	f8a8470f-e812-45c4-afdf-749d4a7e7733	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 14:12:16.374	2026-09-12 14:19:19.009	2026-09-12 14:12:16.375
cmtyh1o1j0020mkn7qi9f1lkv	2937323b-49c5-4578-ade6-1515b52301d1	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 14:19:39.128	2026-09-12 14:36:07.331	2026-09-12 14:19:39.127
cmtyhmukm00101q5n3ognlhcj	35716b84-644a-466c-ab8a-02ddfb60fc57	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 14:36:07.365	2026-09-12 14:51:15.683	2026-09-12 14:36:07.366
cmtyi6bhk0010n77l5fzlbckj	16a33453-aa42-4cc9-bd4d-cc46dd32fd3f	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 14:51:15.751	2026-09-12 15:06:17.624	2026-09-12 14:51:15.753
cmtyipnf60012n77lguah9qo4	17fce931-1725-4c3f-bb5e-0c083364c7d1	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-19 15:06:17.681	\N	2026-09-12 15:06:17.682
cmtzglln30010td86hlkfioqi	0f3c9720-adee-4ecb-8905-69f47127aee9	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 06:54:55.694	2026-09-13 07:09:55.823	2026-09-13 06:54:55.695
cmtzh4w7a001atd861tkn3puu	87d5f7c7-b44d-4480-98c2-0349583434f3	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 07:09:55.845	2026-09-13 07:25:01.373	2026-09-13 07:09:55.846
cmtzhoaxj001ctd86sgv7vptg	e7f41ea8-1402-44e8-89bd-4b64bd77f87c	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 07:25:01.398	2026-09-13 07:40:03.305	2026-09-13 07:25:01.399
cmtzi7mv500109lk4xs4f7je6	c44da8a0-b9bd-4d11-bfa9-7df7d3ddfb0b	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 07:40:03.328	2026-09-13 07:55:50.907	2026-09-13 07:40:03.329
cmtziry1j00101361s2yien1l	7761bc40-df28-4273-a43b-e627eecaa460	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 07:55:50.935	2026-09-13 08:10:50.913	2026-09-13 07:55:50.936
cmtzjb8hw0010z3ypb5xeh14h	6d8e1ab9-5196-4d25-9536-4167fbb6dc2f	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 08:10:50.947	\N	2026-09-13 08:10:50.949
cmtzjt3lm0010sfegicgkcmfe	7fd15138-ca4b-414b-af56-eeeb7fcd55ed	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 08:24:44.409	\N	2026-09-13 08:24:44.41
cmtzjt42g0014sfeg84aci7u3	bd9cef49-d3bd-474e-a7a3-37bb6627ee83	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 08:24:45.015	2026-09-13 08:39:55.734	2026-09-13 08:24:45.016
cmtzkcmth001asfegbss8x0p6	3d51c8cd-79aa-4746-a903-3c1427626b37	cmtt45i5h0053jgsiqehqdjjb	::1	Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	2026-09-20 08:39:55.78	\N	2026-09-13 08:39:55.781
\.


--
-- Data for Name: region_fare_settings; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.region_fare_settings (id, region, waiting_charge, free_waiting_minutes, night_charge_enabled, night_percentage, night_start_time, night_end_time, platform_fee_min, platform_fee_max, mcd_actual, toll_mode, fixed_toll_amount, parking_actual, is_active, updated_by, created_at, updated_at) FROM stdin;
cmtt45i690059jgsib6ns86u7	Delhi NCR	1	4	t	10	23:00	05:00	21	23	t	fixed	100	t	t	\N	2026-09-08 20:19:52.258	2026-09-13 08:22:50.506
c006aa4ebbd482f406a27cda285	Mumbai	1.5	3	t	10	23:00	05:00	18	22	f	actual	0	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd4e78b3a20a97d498	Bengaluru	1	4	t	10	23:00	05:00	18	22	f	fixed	50	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd13ecf3bf01fc9d72	Hyderabad	1	4	t	10	23:00	05:00	18	22	f	fixed	50	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd1f45ba1679337bf6	Pune	1	4	t	10	23:00	05:00	18	22	f	fixed	50	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd1bc7beca36682cec	Chennai	1	4	t	10	23:00	05:00	18	22	f	fixed	50	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd4a3ecd5a9b00a013	Kochi	1	5	t	10	23:00	05:00	15	20	f	fixed	30	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd5ddca332b9ec2c8a	Kolkata	1	4	t	10	23:00	05:00	18	22	f	fixed	50	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd464b4971837fece9	Jaipur	1	5	f	0	23:00	05:00	15	20	f	fixed	30	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd062272f7d3b0c714	Lucknow	1	5	f	0	23:00	05:00	15	20	f	fixed	30	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
c006aa4ebbd285033de4a69d30a	Davangere	1	4	f	0	23:00	05:00	15	20	f	fixed	30	t	t	\N	2026-09-12 11:35:48.885	2026-09-12 11:35:48.885
\.


--
-- Data for Name: ride_events; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ride_events (id, ride_id, from_status, to_status, triggered_by, triggered_by_id, metadata, created_at) FROM stdin;
cmtwvy2r9001a11iwkgk08m32	22	requested	cancelled	admin	cmtt45i5h0053jgsiqehqdjjb	{"reason": "Admin cancelled", "cancelledBy": "admin"}	2026-09-11 11:41:13.46
cmtyh2wad0025mkn7hnq96qs6	8	in_progress	cancelled	admin	cmtt45i5h0053jgsiqehqdjjb	{"reason": "Operations supervisor cancelled", "cancelledBy": "admin"}	2026-09-12 14:20:36.469
\.


--
-- Data for Name: ride_locations; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ride_locations (id, ride_id, lat, lng, speed, heading, recorded_at) FROM stdin;
\.


--
-- Data for Name: rides; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.rides (id, customer_phone, driver_id, pickup_lat, pickup_lng, pickup_address, drop_lat, drop_lng, drop_address, vehicle_type, distance_km, estimated_fare, driver_earnings, status, transaction_id, upi_id, pickup_otp, payment_method, is_picked_up, is_dropped, male_passengers, female_passengers, created_at, updated_at) FROM stdin;
1	8310501036	1	28.63150000	77.21670000	Connaught Place, New Delhi	28.49470000	77.08950000	DLF Cyber City, Gurugram	cab	28.50	120.00	96.00	completed	TXN10001	upi://pay	\N	upi	1	1	1	0	2026-09-08 23:47:03.579198	2026-09-12 19:42:40.562531
39	9743446504	3	28.55240000	77.05830000	Dwarka Sector 21, New Delhi	28.55620000	77.10000000	IGI Airport Terminal 3, New Delhi	auto	8.40	55.00	44.00	completed	TXN10003	cash	\N	cash	1	1	1	0	2026-09-09 00:47:57.333309	2026-09-12 19:42:40.562531
40	8765432109	4	28.71660000	77.11300000	Rohini Sector 10, Delhi	28.63150000	77.21670000	Connaught Place, New Delhi	auto	18.00	150.00	120.00	completed	TXN10004	upi://pay	\N	upi	1	1	2	1	2026-09-08 21:47:57.333309	2026-09-12 19:42:40.562531
41	9876545896	5	28.49470000	77.08950000	Cyber City DLF Phase 2, Gurugram	28.61290000	77.22950000	India Gate, New Delhi	bike	26.10	80.00	64.00	completed	TXN10005	cash	\N	cash	1	1	1	0	2026-09-09 01:17:57.333309	2026-09-12 19:42:40.562531
42	8310501036	1	28.52840000	77.21950000	Saket District Centre, New Delhi	28.57080000	77.32600000	Sector 18, Noida	cab	14.30	95.00	76.00	completed	TXN10006	upi://pay	\N	upi	1	1	0	2	2026-09-08 01:47:57.333309	2026-09-12 19:42:40.562531
43	9876543210	2	28.38880000	77.30600000	New Industrial Township, Faridabad	28.54820000	77.24250000	Greater Kailash, South Delhi	cab	22.40	40.00	32.00	completed	TXN10007	cash	\N	cash	1	1	1	1	2026-09-07 01:47:57.333309	2026-09-12 19:42:40.562531
44	8310501036	1	28.64290000	77.21950000	New Delhi Railway Station, Paharganj	28.66650000	77.23330000	Kashmiri Gate ISBT, Delhi	auto	5.20	50.00	\N	in_progress	\N	\N	4821	cash	1	0	1	0	2026-09-09 01:32:57.333309	2026-09-12 19:42:40.562531
45	9876543210	2	28.55350000	77.19440000	Hauz Khas Village, New Delhi	28.46820000	77.06320000	Sector 29 Market, Gurugram	cab	24.20	130.00	\N	accepted	\N	\N	7392	upi	0	0	2	1	2026-09-09 01:39:57.333309	2026-09-12 19:42:40.562531
46	9743446504	\N	28.65170000	77.19060000	Karol Bagh Market, New Delhi	28.63580000	77.37190000	Shipra Mall, Indirapuram, Ghaziabad	auto	21.00	48.00	\N	requested	\N	\N	\N	cash	0	0	1	0	2026-09-09 01:45:57.333309	2026-09-12 19:42:40.562531
22	9743446504	\N	28.65170000	77.19060000	Karol Bagh Market, New Delhi	28.63580000	77.37190000	Shipra Mall, Indirapuram, Ghaziabad	auto	21.00	48.00	\N	cancelled	\N	\N	\N	cash	0	0	1	0	2026-09-09 01:45:33.017309	2026-09-12 19:42:40.562531
47	8765432109	\N	28.46700000	77.51380000	Pari Chowk, Greater Noida	28.56450000	77.33430000	Botanical Garden, Noida	cab	25.00	175.00	\N	requested	\N	\N	\N	upi	0	0	1	1	2026-09-09 01:42:57.333309	2026-09-12 19:42:40.562531
48	9876545896	3	28.64920000	77.12280000	Rajouri Garden, West Delhi	28.49860000	77.08880000	DLF Cyber Hub, Gurugram	bike	22.00	40.00	\N	cancelled	\N	\N	\N	cash	0	0	1	0	2026-09-08 01:47:57.333309	2026-09-12 19:42:40.562531
13	8310501036	1	28.63150000	77.21670000	Connaught Place, New Delhi	28.49470000	77.08950000	DLF Cyber City, Gurugram	cab	28.50	120.00	96.00	completed	TXN10001	upi://pay	\N	upi	1	1	1	0	2026-09-08 23:47:33.017309	2026-09-12 19:42:40.562531
25	8310501036	1	28.63150000	77.21670000	Connaught Place, New Delhi	28.49470000	77.08950000	DLF Cyber City, Gurugram	cab	28.50	120.00	96.00	completed	TXN10001	upi://pay	\N	upi	1	1	1	0	2026-09-08 23:47:46.867553	2026-09-12 19:42:40.562531
37	8310501036	1	28.63150000	77.21670000	Connaught Place, New Delhi	28.49470000	77.08950000	DLF Cyber City, Gurugram	cab	28.50	120.00	96.00	completed	TXN10001	upi://pay	\N	upi	1	1	1	0	2026-09-08 23:47:57.333309	2026-09-12 19:42:40.562531
2	9876543210	2	28.57080000	77.32600000	Sector 18 Market, Noida	28.63150000	77.21670000	Connaught Place, New Delhi	cab	16.20	45.00	36.00	completed	TXN10002	upi://pay	\N	upi	1	1	0	1	2026-09-08 22:47:03.579198	2026-09-12 19:42:40.562531
14	9876543210	2	28.57080000	77.32600000	Sector 18 Market, Noida	28.63150000	77.21670000	Connaught Place, New Delhi	cab	16.20	45.00	36.00	completed	TXN10002	upi://pay	\N	upi	1	1	0	1	2026-09-08 22:47:33.017309	2026-09-12 19:42:40.562531
26	9876543210	2	28.57080000	77.32600000	Sector 18 Market, Noida	28.63150000	77.21670000	Connaught Place, New Delhi	cab	16.20	45.00	36.00	completed	TXN10002	upi://pay	\N	upi	1	1	0	1	2026-09-08 22:47:46.867553	2026-09-12 19:42:40.562531
38	9876543210	2	28.57080000	77.32600000	Sector 18 Market, Noida	28.63150000	77.21670000	Connaught Place, New Delhi	cab	16.20	45.00	36.00	completed	TXN10002	upi://pay	\N	upi	1	1	0	1	2026-09-08 22:47:57.333309	2026-09-12 19:42:40.562531
3	9743446504	3	28.55240000	77.05830000	Dwarka Sector 21, New Delhi	28.55620000	77.10000000	IGI Airport Terminal 3, New Delhi	auto	8.40	55.00	44.00	completed	TXN10003	cash	\N	cash	1	1	1	0	2026-09-09 00:47:03.579198	2026-09-12 19:42:40.562531
15	9743446504	3	28.55240000	77.05830000	Dwarka Sector 21, New Delhi	28.55620000	77.10000000	IGI Airport Terminal 3, New Delhi	auto	8.40	55.00	44.00	completed	TXN10003	cash	\N	cash	1	1	1	0	2026-09-09 00:47:33.017309	2026-09-12 19:42:40.562531
27	9743446504	3	28.55240000	77.05830000	Dwarka Sector 21, New Delhi	28.55620000	77.10000000	IGI Airport Terminal 3, New Delhi	auto	8.40	55.00	44.00	completed	TXN10003	cash	\N	cash	1	1	1	0	2026-09-09 00:47:46.867553	2026-09-12 19:42:40.562531
4	8765432109	4	28.71660000	77.11300000	Rohini Sector 10, Delhi	28.63150000	77.21670000	Connaught Place, New Delhi	auto	18.00	150.00	120.00	completed	TXN10004	upi://pay	\N	upi	1	1	2	1	2026-09-08 21:47:03.579198	2026-09-12 19:42:40.562531
16	8765432109	4	28.71660000	77.11300000	Rohini Sector 10, Delhi	28.63150000	77.21670000	Connaught Place, New Delhi	auto	18.00	150.00	120.00	completed	TXN10004	upi://pay	\N	upi	1	1	2	1	2026-09-08 21:47:33.017309	2026-09-12 19:42:40.562531
28	8765432109	4	28.71660000	77.11300000	Rohini Sector 10, Delhi	28.63150000	77.21670000	Connaught Place, New Delhi	auto	18.00	150.00	120.00	completed	TXN10004	upi://pay	\N	upi	1	1	2	1	2026-09-08 21:47:46.867553	2026-09-12 19:42:40.562531
5	9876545896	5	28.49470000	77.08950000	Cyber City DLF Phase 2, Gurugram	28.61290000	77.22950000	India Gate, New Delhi	bike	26.10	80.00	64.00	completed	TXN10005	cash	\N	cash	1	1	1	0	2026-09-09 01:17:03.579198	2026-09-12 19:42:40.562531
17	9876545896	5	28.49470000	77.08950000	Cyber City DLF Phase 2, Gurugram	28.61290000	77.22950000	India Gate, New Delhi	bike	26.10	80.00	64.00	completed	TXN10005	cash	\N	cash	1	1	1	0	2026-09-09 01:17:33.017309	2026-09-12 19:42:40.562531
29	9876545896	5	28.49470000	77.08950000	Cyber City DLF Phase 2, Gurugram	28.61290000	77.22950000	India Gate, New Delhi	bike	26.10	80.00	64.00	completed	TXN10005	cash	\N	cash	1	1	1	0	2026-09-09 01:17:46.867553	2026-09-12 19:42:40.562531
6	8310501036	1	28.52840000	77.21950000	Saket District Centre, New Delhi	28.57080000	77.32600000	Sector 18, Noida	cab	14.30	95.00	76.00	completed	TXN10006	upi://pay	\N	upi	1	1	0	2	2026-09-08 01:47:03.579198	2026-09-12 19:42:40.562531
18	8310501036	1	28.52840000	77.21950000	Saket District Centre, New Delhi	28.57080000	77.32600000	Sector 18, Noida	cab	14.30	95.00	76.00	completed	TXN10006	upi://pay	\N	upi	1	1	0	2	2026-09-08 01:47:33.017309	2026-09-12 19:42:40.562531
30	8310501036	1	28.52840000	77.21950000	Saket District Centre, New Delhi	28.57080000	77.32600000	Sector 18, Noida	cab	14.30	95.00	76.00	completed	TXN10006	upi://pay	\N	upi	1	1	0	2	2026-09-08 01:47:46.867553	2026-09-12 19:42:40.562531
7	9876543210	2	28.38880000	77.30600000	New Industrial Township, Faridabad	28.54820000	77.24250000	Greater Kailash, South Delhi	cab	22.40	40.00	32.00	completed	TXN10007	cash	\N	cash	1	1	1	1	2026-09-07 01:47:03.579198	2026-09-12 19:42:40.562531
19	9876543210	2	28.38880000	77.30600000	New Industrial Township, Faridabad	28.54820000	77.24250000	Greater Kailash, South Delhi	cab	22.40	40.00	32.00	completed	TXN10007	cash	\N	cash	1	1	1	1	2026-09-07 01:47:33.017309	2026-09-12 19:42:40.562531
31	9876543210	2	28.38880000	77.30600000	New Industrial Township, Faridabad	28.54820000	77.24250000	Greater Kailash, South Delhi	cab	22.40	40.00	32.00	completed	TXN10007	cash	\N	cash	1	1	1	1	2026-09-07 01:47:46.867553	2026-09-12 19:42:40.562531
20	8310501036	1	28.64290000	77.21950000	New Delhi Railway Station, Paharganj	28.66650000	77.23330000	Kashmiri Gate ISBT, Delhi	auto	5.20	50.00	\N	in_progress	\N	\N	4821	cash	1	0	1	0	2026-09-09 01:32:33.017309	2026-09-12 19:42:40.562531
32	8310501036	1	28.64290000	77.21950000	New Delhi Railway Station, Paharganj	28.66650000	77.23330000	Kashmiri Gate ISBT, Delhi	auto	5.20	50.00	\N	in_progress	\N	\N	4821	cash	1	0	1	0	2026-09-09 01:32:46.867553	2026-09-12 19:42:40.562531
9	9876543210	2	28.55350000	77.19440000	Hauz Khas Village, New Delhi	28.46820000	77.06320000	Sector 29 Market, Gurugram	cab	24.20	130.00	\N	accepted	\N	\N	7392	upi	0	0	2	1	2026-09-09 01:39:03.579198	2026-09-12 19:42:40.562531
21	9876543210	2	28.55350000	77.19440000	Hauz Khas Village, New Delhi	28.46820000	77.06320000	Sector 29 Market, Gurugram	cab	24.20	130.00	\N	accepted	\N	\N	7392	upi	0	0	2	1	2026-09-09 01:39:33.017309	2026-09-12 19:42:40.562531
33	9876543210	2	28.55350000	77.19440000	Hauz Khas Village, New Delhi	28.46820000	77.06320000	Sector 29 Market, Gurugram	cab	24.20	130.00	\N	accepted	\N	\N	7392	upi	0	0	2	1	2026-09-09 01:39:46.867553	2026-09-12 19:42:40.562531
10	9743446504	\N	28.65170000	77.19060000	Karol Bagh Market, New Delhi	28.63580000	77.37190000	Shipra Mall, Indirapuram, Ghaziabad	auto	21.00	48.00	\N	requested	\N	\N	\N	cash	0	0	1	0	2026-09-09 01:45:03.579198	2026-09-12 19:42:40.562531
34	9743446504	\N	28.65170000	77.19060000	Karol Bagh Market, New Delhi	28.63580000	77.37190000	Shipra Mall, Indirapuram, Ghaziabad	auto	21.00	48.00	\N	requested	\N	\N	\N	cash	0	0	1	0	2026-09-09 01:45:46.867553	2026-09-12 19:42:40.562531
11	8765432109	\N	28.46700000	77.51380000	Pari Chowk, Greater Noida	28.56450000	77.33430000	Botanical Garden, Noida	cab	25.00	175.00	\N	requested	\N	\N	\N	upi	0	0	1	1	2026-09-09 01:42:03.579198	2026-09-12 19:42:40.562531
23	8765432109	\N	28.46700000	77.51380000	Pari Chowk, Greater Noida	28.56450000	77.33430000	Botanical Garden, Noida	cab	25.00	175.00	\N	requested	\N	\N	\N	upi	0	0	1	1	2026-09-09 01:42:33.017309	2026-09-12 19:42:40.562531
35	8765432109	\N	28.46700000	77.51380000	Pari Chowk, Greater Noida	28.56450000	77.33430000	Botanical Garden, Noida	cab	25.00	175.00	\N	requested	\N	\N	\N	upi	0	0	1	1	2026-09-09 01:42:46.867553	2026-09-12 19:42:40.562531
12	9876545896	3	28.64920000	77.12280000	Rajouri Garden, West Delhi	28.49860000	77.08880000	DLF Cyber Hub, Gurugram	bike	22.00	40.00	\N	cancelled	\N	\N	\N	cash	0	0	1	0	2026-09-08 01:47:03.579198	2026-09-12 19:42:40.562531
24	9876545896	3	28.64920000	77.12280000	Rajouri Garden, West Delhi	28.49860000	77.08880000	DLF Cyber Hub, Gurugram	bike	22.00	40.00	\N	cancelled	\N	\N	\N	cash	0	0	1	0	2026-09-08 01:47:33.017309	2026-09-12 19:42:40.562531
36	9876545896	3	28.64920000	77.12280000	Rajouri Garden, West Delhi	28.49860000	77.08880000	DLF Cyber Hub, Gurugram	bike	22.00	40.00	\N	cancelled	\N	\N	\N	cash	0	0	1	0	2026-09-08 01:47:46.867553	2026-09-12 19:42:40.562531
8	8310501036	1	28.64290000	77.21950000	New Delhi Railway Station, Paharganj	28.66650000	77.23330000	Kashmiri Gate ISBT, Delhi	auto	5.20	50.00	\N	cancelled	\N	\N	4821	cash	1	0	1	0	2026-09-09 01:32:03.579198	2026-09-12 19:50:36.45523
\.


--
-- Data for Name: role_permissions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.role_permissions (id, role_id, permission_id) FROM stdin;
cmtt45hrb001kjgsiu0xvzbfe	cmtt45hr2001jjgsigt5ws7e8	cmtt45hm80000jgsi0m9yu0ur
cmtt45hrb001ljgsiydrarwd1	cmtt45hr2001jjgsigt5ws7e8	cmtt45hmr0001jgsidxa5bic2
cmtt45hrb001mjgsijbyqvwy1	cmtt45hr2001jjgsigt5ws7e8	cmtt45hmu0002jgsis44dje1b
cmtt45hrb001njgsib6is1fxc	cmtt45hr2001jjgsigt5ws7e8	cmtt45hmx0003jgsiqegygdn6
cmtt45hrb001ojgsiflvq9v3a	cmtt45hr2001jjgsigt5ws7e8	cmtt45hn00004jgsirwnv992t
cmtt45hrb001pjgsipq5fez6o	cmtt45hr2001jjgsigt5ws7e8	cmtt45hn40005jgsi5tx5rejx
cmtt45hrb001qjgsijrn7aoh0	cmtt45hr2001jjgsigt5ws7e8	cmtt45hn80006jgsiquogw2at
cmtt45hrb001rjgsiuuea4d82	cmtt45hr2001jjgsigt5ws7e8	cmtt45hnb0007jgsiw4ib3pul
cmtt45hrb001sjgsi3ibeu69u	cmtt45hr2001jjgsigt5ws7e8	cmtt45hnd0008jgsioxc03ecj
cmtt45hrb001tjgsikpdrhqq1	cmtt45hr2001jjgsigt5ws7e8	cmtt45hng0009jgsijawg534d
cmtt45hrb001ujgsiz22p1fgr	cmtt45hr2001jjgsigt5ws7e8	cmtt45hni000ajgsi5gofr4cm
cmtt45hrb001vjgsi8je8o2bl	cmtt45hr2001jjgsigt5ws7e8	cmtt45hnm000bjgsid990l60a
cmtt45hrb001wjgsiihqgxzj3	cmtt45hr2001jjgsigt5ws7e8	cmtt45hnp000cjgsi9a2bod4v
cmtt45hrb001xjgsid1tdakn6	cmtt45hr2001jjgsigt5ws7e8	cmtt45hnr000djgsiazu5xp35
cmtt45hrb001yjgsie10sp1id	cmtt45hr2001jjgsigt5ws7e8	cmtt45hnt000ejgsi21r7b3yr
cmtt45hrb001zjgsisk876r9l	cmtt45hr2001jjgsigt5ws7e8	cmtt45hnv000fjgsie9kchlg1
cmtt45hrb0020jgsihdkracrd	cmtt45hr2001jjgsigt5ws7e8	cmtt45hnx000gjgsint9w1yg4
cmtt45hrb0021jgsilwfq1665	cmtt45hr2001jjgsigt5ws7e8	cmtt45ho0000hjgsi3tj0ppdo
cmtt45hrb0022jgsiddfkafk4	cmtt45hr2001jjgsigt5ws7e8	cmtt45ho3000ijgsihyab60e4
cmtt45hrb0023jgsii2hfg6kk	cmtt45hr2001jjgsigt5ws7e8	cmtt45ho6000jjgsi2hmtidaj
cmtt45hrb0024jgsissjn24l2	cmtt45hr2001jjgsigt5ws7e8	cmtt45ho9000kjgsimxbwxnct
cmtt45hrb0025jgsipyx16wcf	cmtt45hr2001jjgsigt5ws7e8	cmtt45hob000ljgsi7ssh9coj
cmtt45hrb0026jgsiqgrnys83	cmtt45hr2001jjgsigt5ws7e8	cmtt45hod000mjgsit3t98a22
cmtt45hrb0027jgsiv28p807r	cmtt45hr2001jjgsigt5ws7e8	cmtt45hof000njgsi6qvpvo11
cmtt45hrb0028jgsiuh9r134y	cmtt45hr2001jjgsigt5ws7e8	cmtt45hoj000ojgsi0725obyy
cmtt45hrb0029jgsiz5su697j	cmtt45hr2001jjgsigt5ws7e8	cmtt45hom000pjgsi3vioohgv
cmtt45hrb002ajgsi4d2jiaxf	cmtt45hr2001jjgsigt5ws7e8	cmtt45hoo000qjgsinv79sxc7
cmtt45hrb002bjgsiepuhn8p3	cmtt45hr2001jjgsigt5ws7e8	cmtt45hor000rjgsijh9zl4zi
cmtt45hrb002cjgsir6370di2	cmtt45hr2001jjgsigt5ws7e8	cmtt45hou000sjgsik3637ckm
cmtt45hrb002djgsih6p4nwdx	cmtt45hr2001jjgsigt5ws7e8	cmtt45hoy000tjgsijikvydfy
cmtt45hrb002ejgsi7z885x4y	cmtt45hr2001jjgsigt5ws7e8	cmtt45hp1000ujgsibhd9ovhc
cmtt45hrb002fjgsifpbmkezs	cmtt45hr2001jjgsigt5ws7e8	cmtt45hp4000vjgsinuba5wel
cmtt45hrb002gjgsi16tioi86	cmtt45hr2001jjgsigt5ws7e8	cmtt45hp7000wjgsi9p55b7do
cmtt45hrb002hjgsi5q9nwtut	cmtt45hr2001jjgsigt5ws7e8	cmtt45hp9000xjgsie9zw2lf2
cmtt45hrb002ijgsi3d30uner	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpb000yjgsim63bqac1
cmtt45hrc002jjgsixwxu7dgw	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpd000zjgsi1fppracp
cmtt45hrc002kjgsiob5bcv3u	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpg0010jgsi8d5h3tls
cmtt45hrc002ljgsiq478lyjh	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpj0011jgsibceum0vb
cmtt45hrc002mjgsijmlwckdi	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpm0012jgsizpybv8vi
cmtt45hrc002njgsi5iunwtmi	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpp0013jgsipin9p9m9
cmtt45hrc002ojgsi5qjcor68	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpr0014jgsin16u8d09
cmtt45hrc002pjgsi4epei91a	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpv0015jgsicr5rsfr6
cmtt45hrc002qjgsiqx8ufl5a	cmtt45hr2001jjgsigt5ws7e8	cmtt45hpz0016jgsihpjewb3p
cmtt45hrc002rjgsi6v0c6ljy	cmtt45hr2001jjgsigt5ws7e8	cmtt45hq20017jgsivkgyvms4
cmtt45hrc002sjgsi2du6utjx	cmtt45hr2001jjgsigt5ws7e8	cmtt45hq40018jgsiowyiku2f
cmtt45hrc002tjgsi6er3587j	cmtt45hr2001jjgsigt5ws7e8	cmtt45hq70019jgsi0g5bhl3e
cmtt45hrc002ujgsijkgn87p2	cmtt45hr2001jjgsigt5ws7e8	cmtt45hq9001ajgsivsgxayyf
cmtt45hrc002vjgsisnp44bjd	cmtt45hr2001jjgsigt5ws7e8	cmtt45hqc001bjgsikwjrtspi
cmtt45hrc002wjgsiew9szwia	cmtt45hr2001jjgsigt5ws7e8	cmtt45hqg001cjgsiwh72n0lg
cmtt45hrc002xjgsi7719kvs9	cmtt45hr2001jjgsigt5ws7e8	cmtt45hqj001djgsi2s9kkww2
cmtt45hrc002yjgsixcgjy9ix	cmtt45hr2001jjgsigt5ws7e8	cmtt45hql001ejgsioip1e28o
cmtt45hrc002zjgsie96e9s3g	cmtt45hr2001jjgsigt5ws7e8	cmtt45hqn001fjgsi0ml1u8ke
cmtt45hrc0030jgsinmmqs3sk	cmtt45hr2001jjgsigt5ws7e8	cmtt45hqq001gjgsik4w1ko02
cmtt45hrc0031jgsiem4cymzg	cmtt45hr2001jjgsigt5ws7e8	cmtt45hqt001hjgsilcv9mz9o
cmtt45hrc0032jgsii0yet8m4	cmtt45hr2001jjgsigt5ws7e8	cmtt45hqw001ijgsieasspmdk
cmtt45hrk0034jgsiuzfelxit	cmtt45hri0033jgsi2vj8aexb	cmtt45hmr0001jgsidxa5bic2
cmtt45hrk0035jgsio8p6f3m2	cmtt45hri0033jgsi2vj8aexb	cmtt45hmu0002jgsis44dje1b
cmtt45hrk0036jgsi1t5mapgu	cmtt45hri0033jgsi2vj8aexb	cmtt45hn00004jgsirwnv992t
cmtt45hrk0037jgsihv84bgsu	cmtt45hri0033jgsi2vj8aexb	cmtt45hn40005jgsi5tx5rejx
cmtt45hrk0038jgsisc78rbbh	cmtt45hri0033jgsi2vj8aexb	cmtt45hn80006jgsiquogw2at
cmtt45hrk0039jgsimmwaqy8x	cmtt45hri0033jgsi2vj8aexb	cmtt45hnb0007jgsiw4ib3pul
cmtt45hrk003ajgsila3qf62o	cmtt45hri0033jgsi2vj8aexb	cmtt45hng0009jgsijawg534d
cmtt45hrk003bjgsij37nvhx6	cmtt45hri0033jgsi2vj8aexb	cmtt45hnr000djgsiazu5xp35
cmtt45hrk003cjgsiqzykqav6	cmtt45hri0033jgsi2vj8aexb	cmtt45hnt000ejgsi21r7b3yr
cmtt45hrk003djgsigq2gup30	cmtt45hri0033jgsi2vj8aexb	cmtt45hnv000fjgsie9kchlg1
cmtt45hrk003ejgsio0ugnksu	cmtt45hri0033jgsi2vj8aexb	cmtt45hnx000gjgsint9w1yg4
cmtt45hrk003fjgsifw3zt8q9	cmtt45hri0033jgsi2vj8aexb	cmtt45hni000ajgsi5gofr4cm
cmtt45hrk003gjgsijbwm74on	cmtt45hri0033jgsi2vj8aexb	cmtt45hpj0011jgsibceum0vb
cmtt45hrk003hjgsi449df1sv	cmtt45hri0033jgsi2vj8aexb	cmtt45hp7000wjgsi9p55b7do
cmtt45hrk003ijgsiuokl1uon	cmtt45hri0033jgsi2vj8aexb	cmtt45hp9000xjgsie9zw2lf2
cmtt45hrk003jjgsij9ypo94m	cmtt45hri0033jgsi2vj8aexb	cmtt45hpb000yjgsim63bqac1
cmtt45hrk003kjgsi10rznzcn	cmtt45hri0033jgsi2vj8aexb	cmtt45hpd000zjgsi1fppracp
cmtt45hrk003ljgsikipog34b	cmtt45hri0033jgsi2vj8aexb	cmtt45ho0000hjgsi3tj0ppdo
cmtt45hrk003mjgsi2kuvl89j	cmtt45hri0033jgsi2vj8aexb	cmtt45hoo000qjgsinv79sxc7
cmtt45hrk003njgsi8qgv9wa1	cmtt45hri0033jgsi2vj8aexb	cmtt45hor000rjgsijh9zl4zi
cmtt45hrl003ojgsirvkr37uy	cmtt45hri0033jgsi2vj8aexb	cmtt45hp1000ujgsibhd9ovhc
cmtt45hrl003pjgsi7w0n5nt3	cmtt45hri0033jgsi2vj8aexb	cmtt45hp4000vjgsinuba5wel
cmtt45hrl003qjgsita0lemox	cmtt45hri0033jgsi2vj8aexb	cmtt45hod000mjgsit3t98a22
cmtt45hrl003rjgsi9yetgoul	cmtt45hri0033jgsi2vj8aexb	cmtt45hq9001ajgsivsgxayyf
cmtt45hrl003sjgsi4supw3wq	cmtt45hri0033jgsi2vj8aexb	cmtt45hqc001bjgsikwjrtspi
cmtt45hrl003tjgsipjs3fpyn	cmtt45hri0033jgsi2vj8aexb	cmtt45hqw001ijgsieasspmdk
cmtt45hrl003ujgsitn1uvi91	cmtt45hri0033jgsi2vj8aexb	cmtt45hql001ejgsioip1e28o
cmtt45hrl003vjgsiaphrhdnp	cmtt45hri0033jgsi2vj8aexb	cmtt45hqn001fjgsi0ml1u8ke
cmtt45hrl003wjgsixb8ahyew	cmtt45hri0033jgsi2vj8aexb	cmtt45hqq001gjgsik4w1ko02
cmtt45hrt003yjgsiiwpxp4yw	cmtt45hrq003xjgsibph2atzx	cmtt45hmr0001jgsidxa5bic2
cmtt45hrt003zjgsix8y7lvw3	cmtt45hrq003xjgsibph2atzx	cmtt45hn40005jgsi5tx5rejx
cmtt45hrt0040jgsiccm7hffk	cmtt45hrq003xjgsibph2atzx	cmtt45hnr000djgsiazu5xp35
cmtt45hrt0041jgsito1dv4cu	cmtt45hrq003xjgsibph2atzx	cmtt45ho0000hjgsi3tj0ppdo
cmtt45hru0042jgsixx8r10kz	cmtt45hrq003xjgsibph2atzx	cmtt45hp7000wjgsi9p55b7do
cmtt45hru0043jgsiveqeesu7	cmtt45hrq003xjgsibph2atzx	cmtt45hp9000xjgsie9zw2lf2
cmtt45hru0044jgsig0br2hw1	cmtt45hrq003xjgsibph2atzx	cmtt45hpb000yjgsim63bqac1
cmtt45hru0045jgsig0xrmlnb	cmtt45hrq003xjgsibph2atzx	cmtt45hpd000zjgsi1fppracp
cmtt45hru0046jgsijf4cujdn	cmtt45hrq003xjgsibph2atzx	cmtt45hni000ajgsi5gofr4cm
cmtt45hrz0048jgsiecozwq0e	cmtt45hrx0047jgsifyn2lqms	cmtt45hn40005jgsi5tx5rejx
cmtt45hrz0049jgsi8zgig1g8	cmtt45hrx0047jgsifyn2lqms	cmtt45hni000ajgsi5gofr4cm
cmtt45hrz004ajgsiqi5ia42n	cmtt45hrx0047jgsifyn2lqms	cmtt45hnm000bjgsid990l60a
cmtt45hrz004bjgsifknb0yb7	cmtt45hrx0047jgsifyn2lqms	cmtt45hnp000cjgsi9a2bod4v
cmtt45hs6004djgsitc8lhe1t	cmtt45hs3004cjgsic6w37kfk	cmtt45ho0000hjgsi3tj0ppdo
cmtt45hs6004ejgsi3zka8krc	cmtt45hs3004cjgsic6w37kfk	cmtt45ho3000ijgsihyab60e4
cmtt45hs6004fjgsiwt58mfk3	cmtt45hs3004cjgsic6w37kfk	cmtt45ho6000jjgsi2hmtidaj
cmtt45hs6004gjgsi8slos6h5	cmtt45hs3004cjgsic6w37kfk	cmtt45ho9000kjgsimxbwxnct
cmtt45hs6004hjgsiw6fdem70	cmtt45hs3004cjgsic6w37kfk	cmtt45hob000ljgsi7ssh9coj
cmtt45hs6004ijgsind4ohf99	cmtt45hs3004cjgsic6w37kfk	cmtt45hod000mjgsit3t98a22
cmtt45hs6004jjgsitdyl7cuy	cmtt45hs3004cjgsic6w37kfk	cmtt45hof000njgsi6qvpvo11
cmtt45hs6004kjgsisp5azhrj	cmtt45hs3004cjgsic6w37kfk	cmtt45hoj000ojgsi0725obyy
cmtt45hs6004ljgsirys7kmhj	cmtt45hs3004cjgsic6w37kfk	cmtt45hp4000vjgsinuba5wel
cmtt45hs7004mjgsicdkrgjkw	cmtt45hs3004cjgsic6w37kfk	cmtt45hnr000djgsiazu5xp35
cmtt45hsd004ojgsizcg9p1nw	cmtt45hsb004njgsiy4etk93z	cmtt45hp4000vjgsinuba5wel
cmtt45hse004pjgsi0524tivg	cmtt45hsb004njgsiy4etk93z	cmtt45hq9001ajgsivsgxayyf
cmtt45hsj004rjgsixqku8yed	cmtt45hsg004qjgsiv260u2fy	cmtt45hnr000djgsiazu5xp35
cmtt45hsj004sjgsitw2pgftp	cmtt45hsg004qjgsiv260u2fy	cmtt45hpj0011jgsibceum0vb
cmtt45hsj004tjgsimqh6t6i8	cmtt45hsg004qjgsiv260u2fy	cmtt45hn40005jgsi5tx5rejx
cmtt45hsj004ujgsivtjhwsvo	cmtt45hsg004qjgsiv260u2fy	cmtt45hnb0007jgsiw4ib3pul
cmtt45hsj004vjgsiskwbuz4i	cmtt45hsg004qjgsiv260u2fy	cmtt45hmr0001jgsidxa5bic2
cmtt45hsj004wjgsi16fd5w6l	cmtt45hsg004qjgsiv260u2fy	cmtt45hqw001ijgsieasspmdk
cmtt45hsj004xjgsi07coexgt	cmtt45hsg004qjgsiv260u2fy	cmtt45hoo000qjgsinv79sxc7
cmtt45hsj004yjgsi04lun5xw	cmtt45hsg004qjgsiv260u2fy	cmtt45hp7000wjgsi9p55b7do
cmtt45hsj004zjgsigj29tgl3	cmtt45hsg004qjgsiv260u2fy	cmtt45hp9000xjgsie9zw2lf2
cmtt45hsj0050jgsi0wq528zu	cmtt45hsg004qjgsiv260u2fy	cmtt45hpb000yjgsim63bqac1
cmtt45hsj0051jgsiyuod46yr	cmtt45hsg004qjgsiv260u2fy	cmtt45hpd000zjgsi1fppracp
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.roles (id, name, description, is_system, created_at, updated_at) FROM stdin;
cmtt45hr2001jjgsigt5ws7e8	super_admin	Full access to everything. Can manage admins and system settings.	t	2026-09-08 20:19:51.711	2026-09-08 20:19:51.711
cmtt45hri0033jgsi2vj8aexb	operations_manager	Day-to-day operations. Manages rides, drivers, customers, and support.	t	2026-09-08 20:19:51.726	2026-09-08 20:19:51.726
cmtt45hrq003xjgsibph2atzx	support_executive	Handles customer and driver support. Can view and respond to tickets.	t	2026-09-08 20:19:51.735	2026-09-08 20:19:51.735
cmtt45hrx0047jgsifyn2lqms	kyc_verifier	Onboarding team. Reviews and verifies driver documents.	t	2026-09-08 20:19:51.742	2026-09-08 20:19:51.742
cmtt45hs3004cjgsic6w37kfk	finance	Manages payments, refunds, wallet, and coupons.	t	2026-09-08 20:19:51.748	2026-09-08 20:19:51.748
cmtt45hsb004njgsiy4etk93z	analytics_viewer	Read-only access to analytics and dashboards.	t	2026-09-08 20:19:51.755	2026-09-08 20:19:51.755
cmtt45hsg004qjgsiv260u2fy	safety_team	Focused access to SOS events, live tracking, and emergency actions.	t	2026-09-08 20:19:51.761	2026-09-08 20:19:51.761
\.


--
-- Data for Name: sos_events; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.sos_events (id, ride_id, customer_phone, lat, lng, status, created_at) FROM stdin;
1	\N	9876543210	28.57080000	77.32600000	resolved	2026-09-06 01:47:03.579198
3	\N	9876543210	28.57080000	77.32600000	resolved	2026-09-06 01:47:33.017309
5	\N	9876543210	28.57080000	77.32600000	resolved	2026-09-06 01:47:46.867553
6	8	8310501036	28.64290000	77.21950000	active	2026-09-09 01:46:46.867553
7	\N	9876543210	28.57080000	77.32600000	resolved	2026-09-06 01:47:57.333309
8	8	8310501036	28.64290000	77.21950000	active	2026-09-09 01:46:57.333309
2	8	8310501036	28.64290000	77.21950000	acknowledged	2026-09-09 01:46:03.579198
4	8	8310501036	28.64290000	77.21950000	resolved	2026-09-09 01:46:33.017309
\.


--
-- Data for Name: support_tickets; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.support_tickets (id, ticket_number, subject, description, category, priority, status, customer_type, customer_id, driver_id, assigned_to_id, ride_id, resolved_at, closed_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: surge_zones; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.surge_zones (id, name, city, multiplier, is_active, boundary, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: ticket_responses; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.ticket_responses (id, ticket_id, sender_type, sender_id, message, attachment_url, created_at) FROM stdin;
\.


--
-- Data for Name: toll_routes; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.toll_routes (id, region, from_city, to_city, toll_amount, is_toll_applicable, is_active, updated_by, created_at, updated_at) FROM stdin;
c006aa4ebbd37eb642cb66ca8e2	Delhi NCR	Delhi	Ghaziabad	30	t	t	\N	2026-09-12 11:35:48.894	2026-09-12 11:35:48.894
c006aa4ebbd73950de0b88d95bb	Delhi NCR	Noida	Delhi	0	f	t	\N	2026-09-12 11:35:48.894	2026-09-12 11:35:48.894
cmtt45i6g005ajgsi0mbhjnc0	Delhi NCR	Delhi	Gurgaon	100	t	t	\N	2026-09-08 20:19:52.264	2026-09-13 08:22:50.51
cmtt45i6o005bjgsi9unauv8k	Delhi NCR	Gurgaon	Delhi	100	t	t	\N	2026-09-08 20:19:52.272	2026-09-13 08:22:50.516
cmtt45i6q005cjgsiqj4co369	Delhi NCR	Delhi	Faridabad	100	t	t	\N	2026-09-08 20:19:52.274	2026-09-13 08:22:50.519
cmtt45i6r005djgsia9mr9icb	Delhi NCR	Faridabad	Delhi	100	t	t	\N	2026-09-08 20:19:52.276	2026-09-13 08:22:50.521
cmtt45i6t005ejgsijch0bdh5	Delhi NCR	Noida	Gurgaon	100	t	t	\N	2026-09-08 20:19:52.277	2026-09-13 08:22:50.524
cmtt45i6u005fjgsiztqwgdpj	Delhi NCR	Gurgaon	Noida	100	t	t	\N	2026-09-08 20:19:52.279	2026-09-13 08:22:50.526
cmtt45i6w005gjgsigd06q4pa	Delhi NCR	Faridabad	Gurgaon	100	t	t	\N	2026-09-08 20:19:52.28	2026-09-13 08:22:50.529
cmtt45i6y005hjgsi6pzv2xmq	Delhi NCR	Gurgaon	Faridabad	100	t	t	\N	2026-09-08 20:19:52.282	2026-09-13 08:22:50.534
c006aa4ebbd4596ea9e48c41a8c	Delhi NCR	Delhi	Noida	0	f	t	\N	2026-09-12 11:35:48.894	2026-09-12 11:35:48.894
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.users (id, phone, full_name, gender, profile_photo_url, dob, aadhaar_number, has_biometric, biometric_type, email, current_latitude, current_longitude, current_location_address, current_location_updated_at, aadhaar_photo_base64, is_active, created_at) FROM stdin;
1	8310501036	Arihant Kochar	Male	\N	1995-04-12	123412341234	t	fingerprint	arihant@example.com	28.63150000	77.21670000	Connaught Place, New Delhi	\N	\N	t	2026-06-11 01:47:03.579198
2	9876543210	Priya Sharma	Female	\N	1998-08-21	223344556677	t	face	priya@example.com	28.57080000	77.32600000	Sector 18 Market, Noida	\N	\N	t	2026-07-11 01:47:03.579198
3	9743446504	Rahul Kumar	Male	\N	1993-01-30	334455667788	f	\N	rahul@example.com	28.55240000	77.05830000	Dwarka Sector 21, New Delhi	\N	\N	t	2026-07-26 01:47:03.579198
4	8765432109	Sneha Patel	Female	\N	2000-11-05	445566778899	t	fingerprint	sneha@example.com	28.71660000	77.11300000	Rohini Sector 10, Delhi	\N	\N	t	2026-08-10 01:47:03.579198
5	9876545896	Vikram Singh	Male	\N	1990-06-17	556677889900	f	\N	vikram@example.com	28.52840000	77.21950000	Saket District Centre, New Delhi	\N	\N	t	2026-08-20 01:47:03.579198
\.


--
-- Data for Name: vehicle_fares; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.vehicle_fares (id, region, vehicle_type, base_fare, per_km, special_rule_enabled, special_distance, special_base_fare, special_per_km, is_active, created_at, updated_at) FROM stdin;
cmtt45i5o0054jgsizsg10ngp	Delhi NCR	Bike	15	11	t	3	9	7	t	2026-09-08 20:19:52.236	2026-09-13 08:22:50.49
cmtt45i5z0055jgsii50dp3e8	Delhi NCR	Auto	25	13	f	\N	\N	\N	t	2026-09-08 20:19:52.248	2026-09-13 08:22:50.495
cmtt45i620056jgsi6qlxezbe	Delhi NCR	Cab	35	20	f	\N	\N	\N	t	2026-09-08 20:19:52.25	2026-09-13 08:22:50.498
cmtt45i650057jgsi2q47e6r5	Delhi NCR	Cab XL	40	15	f	\N	\N	\N	t	2026-09-08 20:19:52.253	2026-09-13 08:22:50.501
cmtt45i670058jgsiyhrxdn3k	Delhi NCR	Cab XXL	75	24	f	\N	\N	\N	t	2026-09-08 20:19:52.255	2026-09-13 08:22:50.504
c006aa4ebbd3dfb5c6bf5709dd0	Delhi NCR	Cab EV	90	14	t	10	70	12	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd6d8ca8086faf4a10	Bengaluru	Bike	30	7	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd2ef59d0a228a7fce	Bengaluru	Auto	45	11	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd072258ab4d4cbbab	Bengaluru	Cab	90	14	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd62d2fd85c9f1fed6	Bengaluru	Cab EV	80	13	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd7fb23eb14e108e96	Bengaluru	Cab XL	130	18	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd2812a85c0ffaf0e9	Mumbai	Bike	40	9	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd517dff4d11c1d406	Mumbai	Auto	55	13	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd284ff83e929b476a	Mumbai	Cab	110	16	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd4c480d047a4ba824	Mumbai	Cab EV	100	15	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
c006aa4ebbd3fee26fc40ca733c	Mumbai	Cab XL	160	22	f	\N	\N	\N	t	2026-09-12 11:35:48.891	2026-09-12 11:35:48.891
\.


--
-- Data for Name: vehicles; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.vehicles (id, driver_id, vehicle_type, plate_number, model) FROM stdin;
1	1	cab	KA01AB1234	Maruti Swift Dzire
2	2	cab	KA02CD5678	Hyundai i10
3	3	auto	KA03EF9012	Bajaj RE Auto
4	4	auto	KA04GH3456	Piaggio Ape
5	5	bike	KA05IJ7890	Honda Activa
6	6	cab	KA06KL1122	Toyota Etios
\.


--
-- Name: customer_wallet_transactions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.customer_wallet_transactions_id_seq', 20, true);


--
-- Name: customer_wallets_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.customer_wallets_id_seq', 20, true);


--
-- Name: driver_documents_doc_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.driver_documents_doc_id_seq', 43, true);


--
-- Name: driver_wallets_wallet_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.driver_wallets_wallet_id_seq', 24, true);


--
-- Name: drivers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.drivers_id_seq', 28, true);


--
-- Name: emergency_contacts_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.emergency_contacts_id_seq', 16, true);


--
-- Name: fcm_tokens_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.fcm_tokens_id_seq', 1, false);


--
-- Name: rides_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.rides_id_seq', 48, true);


--
-- Name: sos_events_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.sos_events_id_seq', 8, true);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.users_id_seq', 20, true);


--
-- Name: vehicles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.vehicles_id_seq', 24, true);


--
-- Name: admin_activity_logs admin_activity_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_activity_logs
    ADD CONSTRAINT admin_activity_logs_pkey PRIMARY KEY (id);


--
-- Name: admin_notification_reads admin_notification_reads_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_notification_reads
    ADD CONSTRAINT admin_notification_reads_pkey PRIMARY KEY (id);


--
-- Name: admin_notifications admin_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_notifications
    ADD CONSTRAINT admin_notifications_pkey PRIMARY KEY (id);


--
-- Name: admins admins_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admins
    ADD CONSTRAINT admins_pkey PRIMARY KEY (id);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: auto_recharge_settings auto_recharge_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.auto_recharge_settings
    ADD CONSTRAINT auto_recharge_settings_pkey PRIMARY KEY (id);


--
-- Name: coupon_redemptions coupon_redemptions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_pkey PRIMARY KEY (id);


--
-- Name: coupons coupons_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_pkey PRIMARY KEY (id);


--
-- Name: customer_wallet_transactions customer_wallet_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_wallet_transactions
    ADD CONSTRAINT customer_wallet_transactions_pkey PRIMARY KEY (id);


--
-- Name: customer_wallets customer_wallets_customer_phone_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_wallets
    ADD CONSTRAINT customer_wallets_customer_phone_key UNIQUE (customer_phone);


--
-- Name: customer_wallets customer_wallets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_wallets
    ADD CONSTRAINT customer_wallets_pkey PRIMARY KEY (id);


--
-- Name: device_tokens device_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.device_tokens
    ADD CONSTRAINT device_tokens_pkey PRIMARY KEY (id);


--
-- Name: driver_documents driver_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_documents
    ADD CONSTRAINT driver_documents_pkey PRIMARY KEY (doc_id);


--
-- Name: driver_locations driver_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_locations
    ADD CONSTRAINT driver_locations_pkey PRIMARY KEY (driver_id);


--
-- Name: driver_ratings driver_ratings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_ratings
    ADD CONSTRAINT driver_ratings_pkey PRIMARY KEY (id);


--
-- Name: driver_subscriptions driver_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_subscriptions
    ADD CONSTRAINT driver_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: driver_telemetry driver_telemetry_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_telemetry
    ADD CONSTRAINT driver_telemetry_pkey PRIMARY KEY (id);


--
-- Name: driver_wallet_transactions driver_wallet_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_wallet_transactions
    ADD CONSTRAINT driver_wallet_transactions_pkey PRIMARY KEY (id);


--
-- Name: driver_wallets driver_wallets_driver_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_wallets
    ADD CONSTRAINT driver_wallets_driver_id_key UNIQUE (driver_id);


--
-- Name: driver_wallets driver_wallets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_wallets
    ADD CONSTRAINT driver_wallets_pkey PRIMARY KEY (wallet_id);


--
-- Name: drivers drivers_aadhaar_number_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_aadhaar_number_key UNIQUE (aadhaar_number);


--
-- Name: drivers drivers_driving_licence_number_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_driving_licence_number_key UNIQUE (driving_licence_number);


--
-- Name: drivers drivers_phone_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_phone_key UNIQUE (phone);


--
-- Name: drivers drivers_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_pkey PRIMARY KEY (id);


--
-- Name: drivers drivers_rc_number_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_rc_number_key UNIQUE (rc_number);


--
-- Name: emergency_contacts emergency_contacts_customer_phone_contact_phone_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.emergency_contacts
    ADD CONSTRAINT emergency_contacts_customer_phone_contact_phone_key UNIQUE (customer_phone, contact_phone);


--
-- Name: emergency_contacts emergency_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.emergency_contacts
    ADD CONSTRAINT emergency_contacts_pkey PRIMARY KEY (id);


--
-- Name: fcm_tokens fcm_tokens_phone_user_type_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fcm_tokens
    ADD CONSTRAINT fcm_tokens_phone_user_type_key UNIQUE (phone, user_type);


--
-- Name: fcm_tokens fcm_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.fcm_tokens
    ADD CONSTRAINT fcm_tokens_pkey PRIMARY KEY (id);


--
-- Name: notification_logs notification_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_logs
    ADD CONSTRAINT notification_logs_pkey PRIMARY KEY (id);


--
-- Name: notification_recipients notification_recipients_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_recipients
    ADD CONSTRAINT notification_recipients_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: otp_storage otp_storage_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.otp_storage
    ADD CONSTRAINT otp_storage_pkey PRIMARY KEY (phone);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);


--
-- Name: users phone_unique; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT phone_unique UNIQUE (phone);


--
-- Name: platform_settings platform_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.platform_settings
    ADD CONSTRAINT platform_settings_pkey PRIMARY KEY (id);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);


--
-- Name: region_fare_settings region_fare_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.region_fare_settings
    ADD CONSTRAINT region_fare_settings_pkey PRIMARY KEY (id);


--
-- Name: ride_events ride_events_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ride_events
    ADD CONSTRAINT ride_events_pkey PRIMARY KEY (id);


--
-- Name: ride_locations ride_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ride_locations
    ADD CONSTRAINT ride_locations_pkey PRIMARY KEY (id);


--
-- Name: rides rides_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rides
    ADD CONSTRAINT rides_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: sos_events sos_events_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sos_events
    ADD CONSTRAINT sos_events_pkey PRIMARY KEY (id);


--
-- Name: support_tickets support_tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_pkey PRIMARY KEY (id);


--
-- Name: surge_zones surge_zones_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.surge_zones
    ADD CONSTRAINT surge_zones_pkey PRIMARY KEY (id);


--
-- Name: ticket_responses ticket_responses_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ticket_responses
    ADD CONSTRAINT ticket_responses_pkey PRIMARY KEY (id);


--
-- Name: toll_routes toll_routes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.toll_routes
    ADD CONSTRAINT toll_routes_pkey PRIMARY KEY (id);


--
-- Name: users users_phone_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_phone_key UNIQUE (phone);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: vehicle_fares vehicle_fares_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.vehicle_fares
    ADD CONSTRAINT vehicle_fares_pkey PRIMARY KEY (id);


--
-- Name: vehicles vehicles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_pkey PRIMARY KEY (id);


--
-- Name: vehicles vehicles_plate_number_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_plate_number_key UNIQUE (plate_number);


--
-- Name: admin_activity_logs_action_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_activity_logs_action_idx ON public.admin_activity_logs USING btree (action);


--
-- Name: admin_activity_logs_admin_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_activity_logs_admin_id_idx ON public.admin_activity_logs USING btree (admin_id);


--
-- Name: admin_activity_logs_created_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_activity_logs_created_at_idx ON public.admin_activity_logs USING btree (created_at);


--
-- Name: admin_activity_logs_resource_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_activity_logs_resource_idx ON public.admin_activity_logs USING btree (resource);


--
-- Name: admin_notification_reads_admin_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_notification_reads_admin_id_idx ON public.admin_notification_reads USING btree (admin_id);


--
-- Name: admin_notification_reads_admin_id_notification_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX admin_notification_reads_admin_id_notification_id_key ON public.admin_notification_reads USING btree (admin_id, notification_id);


--
-- Name: admin_notification_reads_notification_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_notification_reads_notification_id_idx ON public.admin_notification_reads USING btree (notification_id);


--
-- Name: admin_notifications_admin_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_notifications_admin_id_idx ON public.admin_notifications USING btree (admin_id);


--
-- Name: admin_notifications_created_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_notifications_created_at_idx ON public.admin_notifications USING btree (created_at);


--
-- Name: admin_notifications_isRead_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX "admin_notifications_isRead_idx" ON public.admin_notifications USING btree ("isRead");


--
-- Name: admin_notifications_type_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX admin_notifications_type_idx ON public.admin_notifications USING btree (type);


--
-- Name: admins_email_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX admins_email_key ON public.admins USING btree (email);


--
-- Name: audit_logs_action_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX audit_logs_action_idx ON public.audit_logs USING btree (action);


--
-- Name: audit_logs_admin_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX audit_logs_admin_id_idx ON public.audit_logs USING btree (admin_id);


--
-- Name: audit_logs_created_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX audit_logs_created_at_idx ON public.audit_logs USING btree (created_at);


--
-- Name: audit_logs_resource_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX audit_logs_resource_idx ON public.audit_logs USING btree (resource);


--
-- Name: auto_recharge_settings_driver_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX auto_recharge_settings_driver_id_key ON public.auto_recharge_settings USING btree (driver_id);


--
-- Name: auto_recharge_settings_is_enabled_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX auto_recharge_settings_is_enabled_idx ON public.auto_recharge_settings USING btree (is_enabled);


--
-- Name: auto_recharge_settings_mandate_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX auto_recharge_settings_mandate_status_idx ON public.auto_recharge_settings USING btree (mandate_status);


--
-- Name: coupons_code_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX coupons_code_key ON public.coupons USING btree (code);


--
-- Name: device_tokens_is_active_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX device_tokens_is_active_idx ON public.device_tokens USING btree (is_active);


--
-- Name: device_tokens_token_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX device_tokens_token_key ON public.device_tokens USING btree (token);


--
-- Name: device_tokens_user_type_user_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX device_tokens_user_type_user_id_idx ON public.device_tokens USING btree (user_type, user_id);


--
-- Name: driver_ratings_customer_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX driver_ratings_customer_id_idx ON public.driver_ratings USING btree (customer_id);


--
-- Name: driver_ratings_driver_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX driver_ratings_driver_id_idx ON public.driver_ratings USING btree (driver_id);


--
-- Name: driver_ratings_ride_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX driver_ratings_ride_id_key ON public.driver_ratings USING btree (ride_id);


--
-- Name: driver_subscriptions_driver_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX driver_subscriptions_driver_id_idx ON public.driver_subscriptions USING btree (driver_id);


--
-- Name: driver_subscriptions_expiry_date_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX driver_subscriptions_expiry_date_idx ON public.driver_subscriptions USING btree (expiry_date);


--
-- Name: driver_subscriptions_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX driver_subscriptions_status_idx ON public.driver_subscriptions USING btree (status);


--
-- Name: driver_telemetry_created_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX driver_telemetry_created_at_idx ON public.driver_telemetry USING btree (created_at);


--
-- Name: driver_telemetry_driver_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX driver_telemetry_driver_id_idx ON public.driver_telemetry USING btree (driver_id);


--
-- Name: driver_telemetry_ride_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX driver_telemetry_ride_id_idx ON public.driver_telemetry USING btree (ride_id);


--
-- Name: idx_aal_action; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_aal_action ON public.admin_activity_logs USING btree (action);


--
-- Name: idx_aal_admin_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_aal_admin_id ON public.admin_activity_logs USING btree (admin_id);


--
-- Name: idx_aal_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_aal_created_at ON public.admin_activity_logs USING btree (created_at DESC);


--
-- Name: idx_aal_resource; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_aal_resource ON public.admin_activity_logs USING btree (resource);


--
-- Name: idx_admin_notif_admin_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_admin_notif_admin_id ON public.admin_notifications USING btree (admin_id);


--
-- Name: idx_admin_notif_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_admin_notif_created ON public.admin_notifications USING btree (created_at DESC);


--
-- Name: idx_admin_notif_is_read; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_admin_notif_is_read ON public.admin_notifications USING btree ("isRead");


--
-- Name: idx_admin_notif_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_admin_notif_type ON public.admin_notifications USING btree (type);


--
-- Name: idx_anr_admin_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_anr_admin_id ON public.admin_notification_reads USING btree (admin_id);


--
-- Name: idx_anr_notif_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_anr_notif_id ON public.admin_notification_reads USING btree (notification_id);


--
-- Name: idx_ar_settings_driver_int; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ar_settings_driver_int ON public.auto_recharge_settings USING btree (((driver_id)::integer));


--
-- Name: idx_ar_settings_is_enabled; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ar_settings_is_enabled ON public.auto_recharge_settings USING btree (is_enabled);


--
-- Name: idx_ar_settings_mandate_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ar_settings_mandate_status ON public.auto_recharge_settings USING btree (mandate_status);


--
-- Name: idx_audit_logs_admin; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_admin ON public.audit_logs USING btree (admin_id);


--
-- Name: idx_audit_logs_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_created ON public.audit_logs USING btree (created_at DESC);


--
-- Name: idx_audit_logs_resource; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_audit_logs_resource ON public.audit_logs USING btree (resource);


--
-- Name: idx_coupon_red_coupon_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_coupon_red_coupon_id ON public.coupon_redemptions USING btree (coupon_id);


--
-- Name: idx_coupon_red_cust_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_coupon_red_cust_id ON public.coupon_redemptions USING btree (customer_id);


--
-- Name: idx_coupons_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_coupons_status ON public.coupons USING btree (status);


--
-- Name: idx_coupons_valid_from; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_coupons_valid_from ON public.coupons USING btree (valid_from);


--
-- Name: idx_coupons_valid_until; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_coupons_valid_until ON public.coupons USING btree (valid_until);


--
-- Name: idx_cust_wallets_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_cust_wallets_phone ON public.customer_wallets USING btree (customer_phone);


--
-- Name: idx_customer_wallets_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customer_wallets_phone ON public.customer_wallets USING btree (customer_phone);


--
-- Name: idx_cwt_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_cwt_created_at ON public.customer_wallet_transactions USING btree (created_at DESC);


--
-- Name: idx_cwt_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_cwt_phone ON public.customer_wallet_transactions USING btree (customer_phone);


--
-- Name: idx_device_tokens_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_device_tokens_active ON public.device_tokens USING btree (is_active);


--
-- Name: idx_device_tokens_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_device_tokens_user ON public.device_tokens USING btree (user_type, user_id);


--
-- Name: idx_dr_ratings_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dr_ratings_created_at ON public.driver_ratings USING btree (created_at DESC);


--
-- Name: idx_dr_ratings_customer_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dr_ratings_customer_id ON public.driver_ratings USING btree (customer_id);


--
-- Name: idx_dr_ratings_driver_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dr_ratings_driver_id ON public.driver_ratings USING btree (driver_id);


--
-- Name: idx_dr_ratings_driver_int; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dr_ratings_driver_int ON public.driver_ratings USING btree (((driver_id)::integer));


--
-- Name: idx_driver_docs_driver; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_docs_driver ON public.driver_documents USING btree (driver_id);


--
-- Name: idx_driver_docs_driver_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_docs_driver_id ON public.driver_documents USING btree (driver_id);


--
-- Name: idx_driver_docs_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_docs_status ON public.driver_documents USING btree (verification_status);


--
-- Name: idx_driver_subs_driver_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_subs_driver_id ON public.driver_subscriptions USING btree (driver_id);


--
-- Name: idx_driver_subs_driver_int; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_subs_driver_int ON public.driver_subscriptions USING btree (((driver_id)::integer));


--
-- Name: idx_driver_subs_expiry; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_subs_expiry ON public.driver_subscriptions USING btree (expiry_date);


--
-- Name: idx_driver_subs_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_subs_status ON public.driver_subscriptions USING btree (status);


--
-- Name: idx_driver_wallets_driver; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_wallets_driver ON public.driver_wallets USING btree (driver_id);


--
-- Name: idx_driver_wallets_driver_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_driver_wallets_driver_id ON public.driver_wallets USING btree (driver_id);


--
-- Name: idx_drivers_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_drivers_active ON public.drivers USING btree (is_active);


--
-- Name: idx_drivers_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_drivers_created_at ON public.drivers USING btree (created_at DESC);


--
-- Name: idx_drivers_is_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_drivers_is_active ON public.drivers USING btree (is_active);


--
-- Name: idx_drivers_is_online; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_drivers_is_online ON public.drivers USING btree (is_online);


--
-- Name: idx_drivers_is_verified; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_drivers_is_verified ON public.drivers USING btree (is_verified);


--
-- Name: idx_drivers_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_drivers_phone ON public.drivers USING btree (phone);


--
-- Name: idx_drivers_verified; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_drivers_verified ON public.drivers USING btree (is_verified);


--
-- Name: idx_dwt_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dwt_created_at ON public.driver_wallet_transactions USING btree (created_at DESC);


--
-- Name: idx_dwt_driver_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dwt_driver_id ON public.driver_wallet_transactions USING btree (driver_id);


--
-- Name: idx_dwt_driver_int; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dwt_driver_int ON public.driver_wallet_transactions USING btree (((driver_id)::integer));


--
-- Name: idx_dwt_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dwt_type ON public.driver_wallet_transactions USING btree (type);


--
-- Name: idx_dwt_wallet_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_dwt_wallet_id ON public.driver_wallet_transactions USING btree (wallet_id);


--
-- Name: idx_emergency_contacts_customer; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_emergency_contacts_customer ON public.emergency_contacts USING btree (customer_phone);


--
-- Name: idx_emergency_contacts_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_emergency_contacts_phone ON public.emergency_contacts USING btree (customer_phone);


--
-- Name: idx_fcm_tokens_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_fcm_tokens_phone ON public.fcm_tokens USING btree (phone);


--
-- Name: idx_notif_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notif_created_at ON public.notifications USING btree (created_at DESC);


--
-- Name: idx_notif_created_by; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notif_created_by ON public.notifications USING btree (created_by_id);


--
-- Name: idx_notif_log_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notif_log_created ON public.notification_logs USING btree (created_at DESC);


--
-- Name: idx_notif_log_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notif_log_status ON public.notification_logs USING btree (status);


--
-- Name: idx_notif_log_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notif_log_type ON public.notification_logs USING btree (type);


--
-- Name: idx_notif_rec_notif_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notif_rec_notif_id ON public.notification_recipients USING btree (notification_id);


--
-- Name: idx_notif_rec_recip; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notif_rec_recip ON public.notification_recipients USING btree (recipient_type, recipient_id);


--
-- Name: idx_notif_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_notif_status ON public.notifications USING btree (status);


--
-- Name: idx_payments_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_created_at ON public.payments USING btree (created_at DESC);


--
-- Name: idx_payments_customer; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_customer ON public.payments USING btree (customer_id);


--
-- Name: idx_payments_customer_int; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_customer_int ON public.payments USING btree (((customer_id)::integer)) WHERE ((customer_id IS NOT NULL) AND (customer_id ~ '^\d+$'::text));


--
-- Name: idx_payments_driver; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_driver ON public.payments USING btree (driver_id);


--
-- Name: idx_payments_ride_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_ride_id ON public.payments USING btree (ride_id);


--
-- Name: idx_payments_ride_int; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_ride_int ON public.payments USING btree (((ride_id)::integer)) WHERE ((ride_id IS NOT NULL) AND (ride_id ~ '^\d+$'::text));


--
-- Name: idx_payments_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_status ON public.payments USING btree (status);


--
-- Name: idx_payments_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_payments_type ON public.payments USING btree (type);


--
-- Name: idx_platform_settings_category; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_platform_settings_category ON public.platform_settings USING btree (category);


--
-- Name: idx_region_fare_region; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_region_fare_region ON public.region_fare_settings USING btree (region);


--
-- Name: idx_ride_events_cancel; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ride_events_cancel ON public.ride_events USING btree (ride_id, created_at DESC) WHERE (to_status = 'cancelled'::text);


--
-- Name: idx_ride_events_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ride_events_created_at ON public.ride_events USING btree (created_at DESC);


--
-- Name: idx_ride_events_ride_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ride_events_ride_id ON public.ride_events USING btree (ride_id);


--
-- Name: idx_ride_events_to_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ride_events_to_status ON public.ride_events USING btree (to_status);


--
-- Name: idx_ride_locations_recorded; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ride_locations_recorded ON public.ride_locations USING btree (recorded_at DESC);


--
-- Name: idx_ride_locations_ride_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ride_locations_ride_id ON public.ride_locations USING btree (ride_id);


--
-- Name: idx_rides_active_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_active_status ON public.rides USING btree (status, created_at DESC) WHERE ((status)::text = ANY ((ARRAY['requested'::character varying, 'searching'::character varying, 'driver_assigned'::character varying, 'driver_arriving'::character varying, 'arrived_pickup'::character varying, 'waiting_for_otp'::character varying, 'accepted'::character varying, 'in_progress'::character varying])::text[]));


--
-- Name: idx_rides_completed_fare; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_completed_fare ON public.rides USING btree (status, estimated_fare, created_at DESC) WHERE ((status)::text = 'completed'::text);


--
-- Name: idx_rides_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_created ON public.rides USING btree (created_at);


--
-- Name: idx_rides_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_created_at ON public.rides USING btree (created_at DESC);


--
-- Name: idx_rides_customer; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_customer ON public.rides USING btree (customer_phone);


--
-- Name: idx_rides_customer_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_customer_phone ON public.rides USING btree (customer_phone);


--
-- Name: idx_rides_driver; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_driver ON public.rides USING btree (driver_id);


--
-- Name: idx_rides_driver_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_driver_id ON public.rides USING btree (driver_id);


--
-- Name: idx_rides_payment_method; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_payment_method ON public.rides USING btree (payment_method);


--
-- Name: idx_rides_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_status ON public.rides USING btree (status);


--
-- Name: idx_rides_updated_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_rides_updated_at ON public.rides USING btree (updated_at DESC);


--
-- Name: idx_sos_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sos_created_at ON public.sos_events USING btree (created_at DESC);


--
-- Name: idx_sos_customer; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sos_customer ON public.sos_events USING btree (customer_phone);


--
-- Name: idx_sos_ride; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sos_ride ON public.sos_events USING btree (ride_id);


--
-- Name: idx_sos_ride_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sos_ride_id ON public.sos_events USING btree (ride_id);


--
-- Name: idx_sos_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sos_status ON public.sos_events USING btree (status);


--
-- Name: idx_surge_zones_city; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_surge_zones_city ON public.surge_zones USING btree (city);


--
-- Name: idx_surge_zones_is_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_surge_zones_is_active ON public.surge_zones USING btree (is_active);


--
-- Name: idx_telemetry_created; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_telemetry_created ON public.driver_telemetry USING btree (created_at DESC);


--
-- Name: idx_telemetry_driver; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_telemetry_driver ON public.driver_telemetry USING btree (driver_id);


--
-- Name: idx_telemetry_driver_int; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_telemetry_driver_int ON public.driver_telemetry USING btree (((driver_id)::integer));


--
-- Name: idx_telemetry_ride; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_telemetry_ride ON public.driver_telemetry USING btree (ride_id);


--
-- Name: idx_ticket_resp_ticket; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_ticket_resp_ticket ON public.ticket_responses USING btree (ticket_id);


--
-- Name: idx_tickets_assigned_to; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tickets_assigned_to ON public.support_tickets USING btree (assigned_to_id);


--
-- Name: idx_tickets_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tickets_created_at ON public.support_tickets USING btree (created_at DESC);


--
-- Name: idx_tickets_priority; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tickets_priority ON public.support_tickets USING btree (priority);


--
-- Name: idx_tickets_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_tickets_status ON public.support_tickets USING btree (status);


--
-- Name: idx_toll_routes_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_toll_routes_active ON public.toll_routes USING btree (is_active);


--
-- Name: idx_toll_routes_region; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_toll_routes_region ON public.toll_routes USING btree (region);


--
-- Name: idx_users_created_at; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_users_created_at ON public.users USING btree (created_at DESC);


--
-- Name: idx_users_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_users_email ON public.users USING btree (email);


--
-- Name: idx_users_is_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_users_is_active ON public.users USING btree (is_active);


--
-- Name: idx_users_phone; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_users_phone ON public.users USING btree (phone);


--
-- Name: idx_vehicles_driver; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_vehicles_driver ON public.vehicles USING btree (driver_id);


--
-- Name: idx_vehicles_driver_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_vehicles_driver_id ON public.vehicles USING btree (driver_id);


--
-- Name: idx_vfares_active; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_vfares_active ON public.vehicle_fares USING btree (is_active);


--
-- Name: idx_vfares_region; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_vfares_region ON public.vehicle_fares USING btree (region);


--
-- Name: notification_logs_created_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX notification_logs_created_at_idx ON public.notification_logs USING btree (created_at);


--
-- Name: notification_logs_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX notification_logs_status_idx ON public.notification_logs USING btree (status);


--
-- Name: notification_logs_type_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX notification_logs_type_idx ON public.notification_logs USING btree (type);


--
-- Name: payments_transaction_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX payments_transaction_id_key ON public.payments USING btree (transaction_id);


--
-- Name: permissions_name_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX permissions_name_key ON public.permissions USING btree (name);


--
-- Name: platform_settings_category_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX platform_settings_category_idx ON public.platform_settings USING btree (category);


--
-- Name: platform_settings_key_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX platform_settings_key_key ON public.platform_settings USING btree (key);


--
-- Name: refresh_tokens_jti_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX refresh_tokens_jti_key ON public.refresh_tokens USING btree (jti);


--
-- Name: region_fare_settings_region_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX region_fare_settings_region_key ON public.region_fare_settings USING btree (region);


--
-- Name: ride_events_created_at_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ride_events_created_at_idx ON public.ride_events USING btree (created_at);


--
-- Name: ride_events_ride_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ride_events_ride_id_idx ON public.ride_events USING btree (ride_id);


--
-- Name: ride_events_to_status_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX ride_events_to_status_idx ON public.ride_events USING btree (to_status);


--
-- Name: role_permissions_role_id_permission_id_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX role_permissions_role_id_permission_id_key ON public.role_permissions USING btree (role_id, permission_id);


--
-- Name: roles_name_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX roles_name_key ON public.roles USING btree (name);


--
-- Name: support_tickets_ticket_number_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX support_tickets_ticket_number_key ON public.support_tickets USING btree (ticket_number);


--
-- Name: surge_zones_city_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX surge_zones_city_idx ON public.surge_zones USING btree (city);


--
-- Name: surge_zones_is_active_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX surge_zones_is_active_idx ON public.surge_zones USING btree (is_active);


--
-- Name: toll_routes_region_from_city_to_city_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX toll_routes_region_from_city_to_city_key ON public.toll_routes USING btree (region, from_city, to_city);


--
-- Name: toll_routes_region_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX toll_routes_region_idx ON public.toll_routes USING btree (region);


--
-- Name: vehicle_fares_region_vehicle_type_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX vehicle_fares_region_vehicle_type_key ON public.vehicle_fares USING btree (region, vehicle_type);


--
-- Name: customer_wallets trg_notify_customer_wallets; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_customer_wallets AFTER INSERT OR DELETE OR UPDATE ON public.customer_wallets FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: driver_documents trg_notify_driver_docs; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_driver_docs AFTER INSERT OR DELETE OR UPDATE ON public.driver_documents FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: driver_locations trg_notify_driver_locations; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_driver_locations AFTER INSERT OR DELETE OR UPDATE ON public.driver_locations FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: driver_wallets trg_notify_driver_wallets; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_driver_wallets AFTER INSERT OR DELETE OR UPDATE ON public.driver_wallets FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: drivers trg_notify_drivers; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_drivers AFTER INSERT OR DELETE OR UPDATE ON public.drivers FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: rides trg_notify_rides; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_rides AFTER INSERT OR DELETE OR UPDATE ON public.rides FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: sos_events trg_notify_sos_events; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_sos_events AFTER INSERT OR DELETE OR UPDATE ON public.sos_events FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: users trg_notify_users; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_users AFTER INSERT OR DELETE OR UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: vehicles trg_notify_vehicles; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_notify_vehicles AFTER INSERT OR DELETE OR UPDATE ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: customer_wallets trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.customer_wallets FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: driver_wallets trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.driver_wallets FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: drivers trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.drivers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: payments trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: rides trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.rides FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: driver_wallets trg_sync_driver_wallet_ledger; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_sync_driver_wallet_ledger AFTER UPDATE OF total_earnings ON public.driver_wallets FOR EACH ROW EXECUTE FUNCTION public.sync_torkk_driver_wallet_ledger();


--
-- Name: rides trg_sync_payment_ledger; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_sync_payment_ledger AFTER INSERT OR UPDATE OF status, transaction_id, upi_id, estimated_fare, driver_id ON public.rides FOR EACH ROW EXECUTE FUNCTION public.sync_torkk_payment_ledger();


--
-- Name: customer_wallets trg_torkk_admin_customer_wallets_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_customer_wallets_notify AFTER INSERT OR DELETE OR UPDATE ON public.customer_wallets FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: driver_documents trg_torkk_admin_driver_documents_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_driver_documents_notify AFTER INSERT OR DELETE OR UPDATE ON public.driver_documents FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: driver_locations trg_torkk_admin_driver_locations_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_driver_locations_notify AFTER INSERT OR DELETE OR UPDATE ON public.driver_locations FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: driver_wallets trg_torkk_admin_driver_wallets_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_driver_wallets_notify AFTER INSERT OR DELETE OR UPDATE ON public.driver_wallets FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: drivers trg_torkk_admin_drivers_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_drivers_notify AFTER INSERT OR DELETE OR UPDATE ON public.drivers FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: rides trg_torkk_admin_rides_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_rides_notify AFTER INSERT OR DELETE OR UPDATE ON public.rides FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: sos_events trg_torkk_admin_sos_events_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_sos_events_notify AFTER INSERT OR DELETE OR UPDATE ON public.sos_events FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: users trg_torkk_admin_users_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_users_notify AFTER INSERT OR DELETE OR UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: vehicles trg_torkk_admin_vehicles_notify; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_admin_vehicles_notify AFTER INSERT OR DELETE OR UPDATE ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.notify_torkk_admin_event();


--
-- Name: driver_wallets trg_torkk_driver_wallet_ledger; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_driver_wallet_ledger AFTER UPDATE OF total_earnings ON public.driver_wallets FOR EACH ROW EXECUTE FUNCTION public.sync_torkk_driver_wallet_ledger();


--
-- Name: rides trg_torkk_payment_ledger; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_torkk_payment_ledger AFTER INSERT OR UPDATE OF status, transaction_id, upi_id, estimated_fare, driver_id ON public.rides FOR EACH ROW EXECUTE FUNCTION public.sync_torkk_payment_ledger();


--
-- Name: admin_activity_logs admin_activity_logs_admin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_activity_logs
    ADD CONSTRAINT admin_activity_logs_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.admins(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: admin_notification_reads admin_notification_reads_admin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_notification_reads
    ADD CONSTRAINT admin_notification_reads_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.admins(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: admin_notification_reads admin_notification_reads_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admin_notification_reads
    ADD CONSTRAINT admin_notification_reads_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: admins admins_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.admins
    ADD CONSTRAINT admins_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: audit_logs audit_logs_admin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.admins(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: coupon_redemptions coupon_redemptions_coupon_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.coupon_redemptions
    ADD CONSTRAINT coupon_redemptions_coupon_id_fkey FOREIGN KEY (coupon_id) REFERENCES public.coupons(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: driver_documents driver_documents_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_documents
    ADD CONSTRAINT driver_documents_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.drivers(id) ON DELETE CASCADE;


--
-- Name: driver_locations driver_locations_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_locations
    ADD CONSTRAINT driver_locations_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.drivers(id);


--
-- Name: driver_wallets driver_wallets_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.driver_wallets
    ADD CONSTRAINT driver_wallets_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.drivers(id) ON DELETE CASCADE;


--
-- Name: emergency_contacts emergency_contacts_customer_phone_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.emergency_contacts
    ADD CONSTRAINT emergency_contacts_customer_phone_fkey FOREIGN KEY (customer_phone) REFERENCES public.users(phone) ON DELETE CASCADE;


--
-- Name: notification_recipients notification_recipients_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notification_recipients
    ADD CONSTRAINT notification_recipients_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: notifications notifications_created_by_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_created_by_id_fkey FOREIGN KEY (created_by_id) REFERENCES public.admins(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: refresh_tokens refresh_tokens_admin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.admins(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: rides rides_customer_phone_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rides
    ADD CONSTRAINT rides_customer_phone_fkey FOREIGN KEY (customer_phone) REFERENCES public.users(phone);


--
-- Name: rides rides_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rides
    ADD CONSTRAINT rides_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.drivers(id);


--
-- Name: role_permissions role_permissions_permission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_id_fkey FOREIGN KEY (permission_id) REFERENCES public.permissions(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: sos_events sos_events_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sos_events
    ADD CONSTRAINT sos_events_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id);


--
-- Name: support_tickets support_tickets_assigned_to_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_assigned_to_id_fkey FOREIGN KEY (assigned_to_id) REFERENCES public.admins(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ticket_responses ticket_responses_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.ticket_responses
    ADD CONSTRAINT ticket_responses_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.support_tickets(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: vehicles vehicles_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.drivers(id);


--
-- PostgreSQL database dump complete
--

\unrestrict mYmxAO7EcN83MMmIcXkq52C3ccQBA6pzDAPLehQ1FN8ybrgbEV3mebEPQP5vyCS

